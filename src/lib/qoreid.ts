import "server-only";
import { createHash, randomUUID } from "node:crypto";

export type QoreIDNubanInput = {
  firstname: string;
  lastname: string;
  accountNumber: string;
  bankCode: string;
};

export type QoreIDNubanResult = {
  accountName: string;
  matched: boolean;
};

export type QoreIDCACResult = {
  companyName: string;
  verified: boolean;
};

export type QoreIDNinInput = {
  idNumber: string;
  firstname: string;
  lastname: string;
};

export type QoreIDNinResult = {
  matched: boolean;
};

type QoreIDErrorKind =
  | "configuration"
  | "authentication"
  | "timeout"
  | "provider"
  | "invalid_response"
  | "lookup_rejected";

type QoreIDOperationPhase =
  | "input_validation"
  | "token_request"
  | "cac_request"
  | "nin_request"
  | "nuban_request"
  | "response_validation";

type QoreIDDiagnostic = {
  correlationId: string;
  phase: QoreIDOperationPhase;
  providerStatus: number | null;
  outcome: QoreIDErrorKind;
};

export class QoreIDError extends Error {
  constructor(
    message: string,
    readonly kind: QoreIDErrorKind,
    readonly diagnostic?: Pick<QoreIDDiagnostic, "phase" | "providerStatus"> &
      Partial<Pick<QoreIDDiagnostic, "correlationId" | "outcome">>,
  ) {
    super(message);
    this.name = "QoreIDError";
  }
}

type CachedToken = {
  accessToken: string;
  credentialKey: string;
  refreshAt: number;
};

let cachedToken: CachedToken | undefined;
let tokenRequest: { credentialKey: string; promise: Promise<string> } | undefined;

const BASE_URL = "https://api.qoreid.com";
const REQUEST_TIMEOUT_MS = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateInput(input: QoreIDNubanInput): QoreIDNubanInput {
  const firstname = input.firstname.trim();
  const lastname = input.lastname.trim();
  if (
    !firstname ||
    firstname.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(firstname) ||
    !lastname ||
    lastname.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(lastname) ||
    !/^\d{10}$/.test(input.accountNumber) ||
    !/^[A-Za-z0-9_-]{1,10}$/.test(input.bankCode)
  ) {
    throw new QoreIDError("Invalid NUBAN verification input.", "lookup_rejected");
  }
  return { ...input, firstname, lastname, bankCode: input.bankCode.trim() };
}

function validateCACInput(regNumber: string): string {
  const normalized = regNumber.trim();
  if (
    !normalized ||
    normalized.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    throw new QoreIDError("Invalid CAC verification input.", "lookup_rejected");
  }
  return normalized;
}

function validateNinInput(input: QoreIDNinInput): QoreIDNinInput {
  const idNumber = input.idNumber.trim();
  const firstname = input.firstname.trim();
  const lastname = input.lastname.trim();
  if (
    !/^\d{11}$/.test(idNumber) ||
    !firstname ||
    firstname.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(firstname) ||
    !lastname ||
    lastname.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(lastname)
  ) {
    throw new QoreIDError("Invalid NIN verification input.", "lookup_rejected");
  }
  return { idNumber, firstname, lastname };
}

function getCredentials() {
  const clientId = process.env.QOREID_CLIENT_ID;
  const secret = process.env.QOREID_CLIENT_SECRET;
  if (!clientId || !secret) {
    throw new QoreIDError("QoreID credentials are not configured.", "configuration");
  }

  const credentialKey = createHash("sha256")
    .update(`${clientId}\0${secret}`)
    .digest("hex");
  return { clientId, secret, credentialKey };
}

function isTimeout(error: unknown) {
  return isRecord(error) && error.name === "TimeoutError";
}

async function requestAccessToken(
  credentials: ReturnType<typeof getCredentials>,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/token`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: credentials.clientId,
        secret: credentials.secret,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new QoreIDError(
      "QoreID authentication could not be reached.",
      isTimeout(error) ? "timeout" : "provider",
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new QoreIDError("QoreID authentication failed.", "authentication", {
      phase: "token_request",
      providerStatus: response.status,
    });
  }
  if (!response.ok) {
    throw new QoreIDError("QoreID authentication is unavailable.", "provider", {
      phase: "token_request",
      providerStatus: response.status,
    });
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    throw new QoreIDError(
      "QoreID returned an invalid token response.",
      isTimeout(error) ? "timeout" : "invalid_response",
      { phase: "response_validation", providerStatus: response.status },
    );
  }
  if (
    !isRecord(body) ||
    typeof body.accessToken !== "string" ||
    !body.accessToken ||
    body.accessToken.length > 8192 ||
    /[\s\u0000-\u001f\u007f]/.test(body.accessToken) ||
    typeof body.expiresIn !== "number" ||
    !Number.isFinite(body.expiresIn) ||
    body.expiresIn <= 0 ||
    typeof body.tokenType !== "string" ||
    body.tokenType.toLowerCase() !== "bearer"
  ) {
    throw new QoreIDError("QoreID returned an invalid token response.", "invalid_response", {
      phase: "response_validation",
      providerStatus: response.status,
    });
  }

  const lifetimeMs = body.expiresIn * 1000;
  if (!Number.isFinite(lifetimeMs)) {
    throw new QoreIDError("QoreID returned an invalid token response.", "invalid_response", {
      phase: "response_validation",
      providerStatus: response.status,
    });
  }
  cachedToken = {
    accessToken: body.accessToken,
    credentialKey: credentials.credentialKey,
    refreshAt: Date.now() + lifetimeMs - Math.min(30_000, lifetimeMs * 0.1),
  };
  return body.accessToken;
}

async function getAccessToken(): Promise<string> {
  const credentials = getCredentials();
  if (
    cachedToken?.credentialKey === credentials.credentialKey &&
    cachedToken.refreshAt > Date.now()
  ) {
    return cachedToken.accessToken;
  }

  if (tokenRequest?.credentialKey === credentials.credentialKey) {
    return tokenRequest.promise;
  }

  const promise = requestAccessToken(credentials);
  tokenRequest = { credentialKey: credentials.credentialKey, promise };
  try {
    return await promise;
  } finally {
    if (tokenRequest?.promise === promise) tokenRequest = undefined;
  }
}

export async function verifyQoreIDNuban(
  input: QoreIDNubanInput,
): Promise<QoreIDNubanResult> {
  const correlationId = randomUUID();
  let phase: QoreIDOperationPhase = "input_validation";
  let providerStatus: number | null = null;
  try {
    const validatedInput = validateInput(input);
    phase = "token_request";
    const accessToken = await getAccessToken();

    phase = "nuban_request";
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}/v1/ng/identities/nuban`, {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(validatedInput),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new QoreIDError(
        "QoreID NUBAN verification could not be reached.",
        isTimeout(error) ? "timeout" : "provider",
      );
    }

    providerStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new QoreIDError("QoreID rejected the access token.", "authentication", {
        phase: "nuban_request",
        providerStatus,
      });
    }
    if (response.status === 400 || response.status === 404 || response.status === 422) {
      throw new QoreIDError("QoreID could not verify this bank account.", "lookup_rejected", {
        phase: "nuban_request",
        providerStatus,
      });
    }
    if (!response.ok) {
      throw new QoreIDError("QoreID NUBAN verification is unavailable.", "provider", {
        phase: "nuban_request",
        providerStatus,
      });
    }

    phase = "response_validation";
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      throw new QoreIDError(
        "QoreID returned an invalid NUBAN response.",
        isTimeout(error) ? "timeout" : "invalid_response",
      );
    }

    const summary = isRecord(body) && isRecord(body.summary) ? body.summary : undefined;
    const nubanCheck =
      summary && isRecord(summary.nuban_check) ? summary.nuban_check : undefined;
    const fieldMatches =
      nubanCheck && isRecord(nubanCheck.fieldMatches) ? nubanCheck.fieldMatches : undefined;
    const providerResultStatus =
      isRecord(body) && isRecord(body.status) ? body.status : undefined;
    const nuban = isRecord(body) && isRecord(body.nuban) ? body.nuban : undefined;
    if (
      !nubanCheck ||
      typeof nubanCheck.status !== "string" ||
      !fieldMatches ||
      typeof fieldMatches.firstname !== "boolean" ||
      typeof fieldMatches.lastname !== "boolean" ||
      !providerResultStatus ||
      typeof providerResultStatus.state !== "string" ||
      typeof providerResultStatus.status !== "string" ||
      !nuban ||
      typeof nuban.accountName !== "string" ||
      nuban.accountName.trim().length < 2 ||
      nuban.accountName.trim().length > 120 ||
      /[\u0000-\u001f\u007f]/.test(nuban.accountName)
    ) {
      throw new QoreIDError("QoreID returned an invalid NUBAN response.", "invalid_response");
    }

    return {
      accountName: nuban.accountName.trim(),
      matched:
        providerResultStatus.state === "complete" &&
        providerResultStatus.status === "verified" &&
        nubanCheck.status === "EXACT_MATCH" &&
        fieldMatches.firstname === true &&
        fieldMatches.lastname === true,
    };
  } catch (error) {
    if (!(error instanceof QoreIDError)) throw error;

    const diagnostic: QoreIDDiagnostic = {
      correlationId,
      phase: error.diagnostic?.phase ?? phase,
      providerStatus: error.diagnostic?.providerStatus ?? providerStatus,
      outcome: error.kind,
    };
    throw new QoreIDError(error.message, error.kind, diagnostic);
  }
}

export async function verifyQoreIDCAC(regNumber: string): Promise<QoreIDCACResult> {
  const correlationId = randomUUID();
  let phase: QoreIDOperationPhase = "input_validation";
  let providerStatus: number | null = null;
  try {
    const validatedRegNumber = validateCACInput(regNumber);
    phase = "token_request";
    const accessToken = await getAccessToken();

    phase = "cac_request";
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}/v2/ng/identities/cac-basic`, {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ regNumber: validatedRegNumber }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new QoreIDError(
        "QoreID CAC verification could not be reached.",
        isTimeout(error) ? "timeout" : "provider",
      );
    }

    providerStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new QoreIDError("QoreID rejected the access token.", "authentication", {
        phase: "cac_request",
        providerStatus,
      });
    }
    if (response.status === 400 || response.status === 404 || response.status === 422) {
      throw new QoreIDError("QoreID could not verify this business.", "lookup_rejected", {
        phase: "cac_request",
        providerStatus,
      });
    }
    if (!response.ok) {
      throw new QoreIDError("QoreID CAC verification is unavailable.", "provider", {
        phase: "cac_request",
        providerStatus,
      });
    }

    phase = "response_validation";
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      throw new QoreIDError(
        "QoreID returned an invalid CAC response.",
        isTimeout(error) ? "timeout" : "invalid_response",
      );
    }

    const summary = isRecord(body) && isRecord(body.summary) ? body.summary : undefined;
    const cacCheck = summary?.cac_check;
    const providerResultStatus =
      isRecord(body) && isRecord(body.status) ? body.status : undefined;
    const cac = isRecord(body) && isRecord(body.cac) ? body.cac : undefined;
    if (
      typeof cacCheck !== "string" ||
      !providerResultStatus ||
      typeof providerResultStatus.state !== "string" ||
      typeof providerResultStatus.status !== "string" ||
      !cac ||
      typeof cac.companyName !== "string" ||
      cac.companyName.trim().length < 2 ||
      cac.companyName.trim().length > 200 ||
      /[\u0000-\u001f\u007f]/.test(cac.companyName)
    ) {
      throw new QoreIDError("QoreID returned an invalid CAC response.", "invalid_response");
    }

    return {
      companyName: cac.companyName.trim(),
      verified:
        providerResultStatus.state === "complete" &&
        providerResultStatus.status === "verified" &&
        cacCheck === "verified",
    };
  } catch (error) {
    if (!(error instanceof QoreIDError)) throw error;

    const diagnostic: QoreIDDiagnostic = {
      correlationId,
      phase: error.diagnostic?.phase ?? phase,
      providerStatus: error.diagnostic?.providerStatus ?? providerStatus,
      outcome: error.kind,
    };
    throw new QoreIDError(error.message, error.kind, diagnostic);
  }
}

export async function verifyQoreIDNin(input: QoreIDNinInput): Promise<QoreIDNinResult> {
  const correlationId = randomUUID();
  let phase: QoreIDOperationPhase = "input_validation";
  let providerStatus: number | null = null;
  try {
    const validatedInput = validateNinInput(input);
    phase = "token_request";
    const accessToken = await getAccessToken();

    phase = "nin_request";
    let response: Response;
    try {
      response = await fetch(
        `${BASE_URL}/v1/ng/identities/nin/${encodeURIComponent(validatedInput.idNumber)}`,
        {
          method: "POST",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            firstname: validatedInput.firstname,
            lastname: validatedInput.lastname,
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
      );
    } catch (error) {
      throw new QoreIDError(
        "QoreID NIN verification could not be reached.",
        isTimeout(error) ? "timeout" : "provider",
      );
    }

    providerStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new QoreIDError("QoreID rejected the access token.", "authentication", {
        phase: "nin_request",
        providerStatus,
      });
    }
    if (response.status === 400 || response.status === 404 || response.status === 422) {
      throw new QoreIDError("QoreID could not verify this identity.", "lookup_rejected", {
        phase: "nin_request",
        providerStatus,
      });
    }
    if (!response.ok) {
      throw new QoreIDError("QoreID NIN verification is unavailable.", "provider", {
        phase: "nin_request",
        providerStatus,
      });
    }

    phase = "response_validation";
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      throw new QoreIDError(
        "QoreID returned an invalid NIN response.",
        isTimeout(error) ? "timeout" : "invalid_response",
      );
    }

    const summary = isRecord(body) && isRecord(body.summary) ? body.summary : undefined;
    const ninCheck = isRecord(summary?.nin_check) ? summary.nin_check : undefined;
    const fieldMatches =
      isRecord(ninCheck?.fieldMatches) ? ninCheck.fieldMatches : undefined;
    const providerResultStatus =
      isRecord(body) && isRecord(body.status) ? body.status : undefined;
    const nin = isRecord(body) && isRecord(body.nin) ? body.nin : undefined;
    if (
      !ninCheck ||
      typeof ninCheck.status !== "string" ||
      !fieldMatches ||
      typeof fieldMatches.firstname !== "boolean" ||
      typeof fieldMatches.lastname !== "boolean" ||
      !providerResultStatus ||
      typeof providerResultStatus.state !== "string" ||
      typeof providerResultStatus.status !== "string" ||
      !nin ||
      typeof nin.nin !== "string"
    ) {
      throw new QoreIDError("QoreID returned an invalid NIN response.", "invalid_response");
    }

    return {
      matched:
        providerResultStatus.state === "complete" &&
        providerResultStatus.status === "verified" &&
        ninCheck.status === "EXACT_MATCH" &&
        fieldMatches.firstname === true &&
        fieldMatches.lastname === true &&
        nin.nin === validatedInput.idNumber,
    };
  } catch (error) {
    if (!(error instanceof QoreIDError)) throw error;

    const diagnostic: QoreIDDiagnostic = {
      correlationId,
      phase: error.diagnostic?.phase ?? phase,
      providerStatus: error.diagnostic?.providerStatus ?? providerStatus,
      outcome: error.kind,
    };
    throw new QoreIDError(error.message, error.kind, diagnostic);
  }
}
