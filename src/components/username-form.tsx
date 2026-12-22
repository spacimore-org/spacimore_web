"use client";

import { useActionState } from "react";
import {
  updateUsernameAction,
  type UsernameState,
} from "@/app/profile-actions";

const initialState: UsernameState = {};

export function UsernameForm({ username }: { username: string | null }) {
  const [state, action, pending] = useActionState(updateUsernameAction, initialState);

  return (
    <form action={action} className="username-form">
      <label htmlFor="account-username">Username</label>
      <p>Choose a username for your SpaciMore account. Use 3–24 letters, numbers, or underscores.</p>
      <div className="username-form-controls">
        <span aria-hidden="true">@</span>
        <input
          autoCapitalize="none"
          autoComplete="username"
          defaultValue={username ?? ""}
          id="account-username"
          maxLength={24}
          minLength={3}
          name="username"
          pattern="[a-zA-Z0-9_]{3,24}"
          required
          spellCheck={false}
          title="Use 3–24 letters, numbers, or underscores."
        />
        <button disabled={pending} type="submit">
          {pending ? "Saving…" : "Save username"}
        </button>
      </div>
      {state.error ? <p className="username-form-message is-error" role="alert">{state.error}</p> : null}
      {state.done ? <p className="username-form-message is-done" role="status">{state.done}</p> : null}
    </form>
  );
}
