import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ProviderEnvelope<T> = {
  status: boolean;
  message?: string;
  data?: T;
};

type ProviderTransaction = {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  paid_at?: string | null;
  transaction_date?: string | null;
};

type ProviderRefund = {
  id: number | string;
  status: string;
};

const response = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function paystack<T>(path: string, method: "GET" | "POST", body?: unknown) {
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!secret) throw new Error("Paystack is not configured.");
  const result = await fetch(`https://api.paystack.co${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  let envelope: ProviderEnvelope<T>;
  try {
    envelope = await result.json() as ProviderEnvelope<T>;
  } catch {
    throw new Error(`Paystack returned an unreadable response (${result.status}).`);
  }
  if (!result.ok || !envelope.status || envelope.data === undefined) {
    const error = new Error(envelope.message ?? `Paystack request failed (${result.status}).`);
    Object.assign(error, { status: result.status });
    throw error;
  }
  return envelope.data;
}

function providerStatus(value: string) {
  if (value === "processed") return "processed";
  if (value === "pending" || value === "processing") return "processing";
  return "needs_attention";
}

async function recordRefund(
  supabase: ReturnType<typeof createClient>,
  refund: { reference: string },
  providerRefund: ProviderRefund,
) {
  const { error } = await supabase.rpc("record_merchant_subscription_refund", {
    p_reference: refund.reference,
    p_status: providerStatus(providerRefund.status),
    p_provider_refund_id: String(providerRefund.id),
    p_error: null,
  });
  if (error) throw error;
}

async function processRefund(
  supabase: ReturnType<typeof createClient>,
  refund: {
    reference: string;
    transaction_reference: string;
    amount_kobo: number;
    status: string;
    updated_at: string;
  },
) {
  const updatedAt = Date.parse(refund.updated_at);
  if (refund.status === "processing" && Date.now() - updatedAt < 10 * 60_000) return;

  if (refund.status === "pending") {
    const { data: claimed, error } = await supabase
      .from("merchant_subscription_refunds")
      .update({ status: "processing", attempt_count: 1, updated_at: new Date().toISOString() })
      .eq("reference", refund.reference)
      .eq("status", "pending")
      .select("reference")
      .maybeSingle();
    if (error) throw error;
    if (!claimed) return;
  }

  let providerRefund: ProviderRefund;
  try {
    if (refund.status === "processing") {
      providerRefund = await paystack<ProviderRefund>(
        `/refund/${encodeURIComponent(refund.reference)}`,
        "GET",
      );
    } else {
      providerRefund = await paystack<ProviderRefund>("/refund", "POST", {
        transaction: refund.transaction_reference,
        amount: refund.amount_kobo,
        reference: refund.reference,
        currency: "NGN",
        merchant_note: "Full refund for a Merchant Studio subscription request.",
      });
    }
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error
      ? Number(error.status) : null;
    if (status === 404 || (status !== null && status >= 400 && status < 500 && status !== 409)) {
      const { error: recordError } = await supabase.rpc("record_merchant_subscription_refund", {
        p_reference: refund.reference,
        p_status: "needs_attention",
        p_provider_refund_id: null,
        p_error: "Paystack could not confirm the refund. Operations must reconcile it before retrying.",
      });
      if (recordError) throw recordError;
      return;
    }
    throw error;
  }
  if (
    typeof providerRefund.id !== "number" && typeof providerRefund.id !== "string" ||
    typeof providerRefund.status !== "string"
  ) {
    throw new Error("Paystack returned invalid refund details.");
  }
  await recordRefund(supabase, refund, providerRefund);
}

async function processRenewal(
  supabase: ReturnType<typeof createClient>,
  attempt: {
    id: string;
    subscription_id: string;
    reference: string;
    amount_kobo: number;
    status: string;
    created_at: string;
  },
) {
  const createdAt = Date.parse(attempt.created_at);
  if (attempt.status === "processing" && Date.now() - createdAt < 5 * 60_000) return;

  const { data: method, error: methodError } = await supabase
    .from("merchant_subscription_payment_methods")
    .select("email, authorization_code")
    .eq("subscription_id", attempt.subscription_id)
    .maybeSingle();
  if (methodError) throw methodError;
  if (!method) {
    const { error: attemptError } = await supabase.from("merchant_subscription_renewal_attempts")
      .update({ status: "needs_attention" }).eq("id", attempt.id);
    if (attemptError) throw attemptError;
    const { error: subscriptionError } = await supabase.from("merchant_subscriptions")
      .update({ status: "past_due", updated_at: new Date().toISOString() })
      .eq("id", attempt.subscription_id);
    if (subscriptionError) throw subscriptionError;
    return;
  }

  let transaction: ProviderTransaction;
  if (attempt.status === "queued") {
    const { data: claimed, error: claimError } = await supabase
      .from("merchant_subscription_renewal_attempts")
      .update({ status: "processing" })
      .eq("id", attempt.id)
      .eq("status", "queued")
      .select("id")
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return;

    try {
      await paystack("/transaction/charge_authorization", "POST", {
        authorization_code: method.authorization_code,
        email: method.email,
        amount: attempt.amount_kobo,
        currency: "NGN",
        reference: attempt.reference,
      });
    } catch (error) {
      const status = typeof error === "object" && error !== null && "status" in error
        ? Number(error.status) : null;
      if (status !== null && status >= 400 && status < 500 && status !== 409) {
        const { error: attemptError } = await supabase
          .from("merchant_subscription_renewal_attempts")
          .update({ status: "failed" })
          .eq("id", attempt.id)
          .eq("status", "processing");
        if (attemptError) throw attemptError;
        const { error: subscriptionError } = await supabase
          .from("merchant_subscriptions")
          .update({ status: "past_due", updated_at: new Date().toISOString() })
          .eq("id", attempt.subscription_id);
        if (subscriptionError) throw subscriptionError;
        return;
      }
      throw error;
    }
  }
  try {
    transaction = await paystack<ProviderTransaction>(
      `/transaction/verify/${encodeURIComponent(attempt.reference)}`,
      "GET",
    );
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error
      ? Number(error.status) : null;
    if (attempt.status === "processing" && status === 404) {
      const { error: updateError } = await supabase
        .from("merchant_subscription_renewal_attempts")
        .update({ status: "needs_attention" })
        .eq("id", attempt.id)
        .eq("status", "processing");
      if (updateError) throw updateError;
      return;
    }
    throw error;
  }
  if (
    transaction.reference !== attempt.reference ||
    !Number.isSafeInteger(transaction.amount) ||
    typeof transaction.currency !== "string"
  ) {
    throw new Error("Paystack returned invalid renewal details.");
  }
  if (transaction.status === "success") {
    const { error } = await supabase.rpc("record_merchant_subscription_renewal_v2", {
      p_reference: attempt.reference,
      p_amount_kobo: transaction.amount,
      p_currency: transaction.currency,
      p_paid_at: transaction.paid_at ?? transaction.transaction_date ?? null,
    });
    if (error) throw error;
  } else if (transaction.status === "failed" || transaction.status === "abandoned") {
    const { error } = await supabase
      .from("merchant_subscription_renewal_attempts")
      .update({ status: "failed" })
      .eq("id", attempt.id)
      .eq("status", "processing");
    if (error) throw error;
    const { error: subscriptionError } = await supabase
      .from("merchant_subscriptions")
      .update({ status: "past_due", updated_at: new Date().toISOString() })
      .eq("id", attempt.subscription_id);
    if (subscriptionError) throw subscriptionError;
  } else {
    throw new Error("Renewal payment is not yet final.");
  }
}

Deno.serve(async (request) => {
  const cronSecret = Deno.env.get("MERCHANT_SUBSCRIPTION_CRON_SECRET");
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return response({ error: "Unauthorized." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return response({ error: "Subscription maintenance is not configured." }, 500);
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: scheduleError } = await supabase.rpc("prepare_merchant_subscription_schedules");
  if (scheduleError) {
    console.error("Could not prepare Merchant Studio subscription schedules.", scheduleError);
    return response({ error: "Subscription schedules could not be prepared." }, 500);
  }

  const [{ data: refunds, error: refundError }, { data: attempts, error: attemptError }] =
    await Promise.all([
      supabase.from("merchant_subscription_refunds")
        .select("reference, transaction_reference, amount_kobo, status, updated_at")
        .in("status", ["pending", "processing"])
        .limit(50),
      supabase.from("merchant_subscription_renewal_attempts")
        .select("id, subscription_id, reference, amount_kobo, status, created_at")
        .in("status", ["queued", "processing"])
        .limit(50),
    ]);
  if (refundError || attemptError) {
    console.error("Could not load Merchant Studio subscription jobs.", refundError ?? attemptError);
    return response({ error: "Subscription jobs could not be loaded." }, 500);
  }

  const results = await Promise.allSettled([
    ...(refunds ?? []).map((refund) => processRefund(supabase, refund)),
    ...(attempts ?? []).map((attempt) => processRenewal(supabase, attempt)),
  ]);
  const failed = results.filter((result) => result.status === "rejected");
  for (const result of failed) {
    if (result.status === "rejected") console.error("Merchant Studio subscription job failed.", result.reason);
  }
  return response({ processed: results.length, failed: failed.length }, failed.length ? 503 : 200);
});
