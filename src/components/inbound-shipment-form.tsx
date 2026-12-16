"use client";

import { useActionState } from "react";
import {
  createInboundShipment,
  type CreateInboundState,
} from "@/app/(merchant-studio)/vendor/merchant-studio/actions";

const initialState: CreateInboundState = {};

export function InboundShipmentForm() {
  const [state, formAction, pending] = useActionState(createInboundShipment, initialState);
  return (
    <form action={formAction} className="warehouse-form">
      <label>
        Declared weight (kg)
        <input min="0" name="declaredWeight" step="0.001" type="number" required />
      </label>
      <label>
        Expected stock
        <textarea name="items" placeholder={"SKU-001 | 25\nSKU-002 | 10"} required rows={6} />
      </label>
      <label>
        Notes
        <textarea name="notes" maxLength={1000} rows={3} />
      </label>
      <button disabled={pending} type="submit">{pending ? "Submitting…" : "Submit inbound request"}</button>
      {state.error ? <p className="warehouse-feedback is-error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="warehouse-feedback" role="status">{state.message}</p> : null}
      {state.reference ? <p><strong>Reference:</strong> {state.reference}</p> : null}
    </form>
  );
}
