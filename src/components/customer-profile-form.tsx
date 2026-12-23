"use client";

import { useActionState } from "react";
import {
  updateCustomerProfileAction,
  type CustomerProfileState,
} from "@/app/profile-actions";

const initialState: CustomerProfileState = {};

export function CustomerProfileForm({
  firstName,
  middleName,
  lastName,
}: {
  firstName: string;
  middleName: string;
  lastName: string;
}) {
  const [state, action, pending] = useActionState(updateCustomerProfileAction, initialState);

  return (
    <form action={action} className="customer-profile-form">
      <div className="customer-profile-fields">
        <div>
          <label htmlFor="account-first-name">First name</label>
          <input
            autoComplete="given-name"
            defaultValue={firstName}
            id="account-first-name"
            maxLength={80}
            name="firstName"
            required
          />
        </div>
        <div>
          <label htmlFor="account-middle-name">Middle name <span>(optional)</span></label>
          <input
            autoComplete="additional-name"
            defaultValue={middleName}
            id="account-middle-name"
            maxLength={80}
            name="middleName"
          />
        </div>
        <div>
          <label htmlFor="account-last-name">Last name</label>
          <input
            autoComplete="family-name"
            defaultValue={lastName}
            id="account-last-name"
            maxLength={80}
            name="lastName"
            required
          />
        </div>
      </div>
      <div className="customer-profile-actions">
        <button disabled={pending} type="submit">
          {pending ? "Saving…" : "Save personal information"}
        </button>
        {state.error ? <p className="is-error" role="alert">{state.error}</p> : null}
        {state.done ? <p className="is-done" role="status">{state.done}</p> : null}
      </div>
    </form>
  );
}
