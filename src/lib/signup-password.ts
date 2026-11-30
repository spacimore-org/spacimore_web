export function getSignupPasswordRequirements(password: string) {
  return [
    { label: "Minimum 12 characters", satisfied: password.length >= 12 },
    { label: "Include uppercase letter", satisfied: /[A-Z]/.test(password) },
    { label: "Include lowercase letter", satisfied: /[a-z]/.test(password) },
    { label: "Include number", satisfied: /\d/.test(password) },
    { label: "Include special character (@, #, etc.)", satisfied: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function meetsSignupPasswordRequirements(password: string) {
  return getSignupPasswordRequirements(password).every(({ satisfied }) => satisfied);
}
