import assert from "node:assert/strict";
import test from "node:test";
import policy from "./signup-password-helper.mjs";

test("signup password requirements agree with validation", () => {
  for (const [password, valid] of [
    ["Password1!", false],
    ["password123!", false],
    ["PASSWORD123!", false],
    ["Password!!!!", false],
    ["Password1234", false],
    ["Password123!", true],
  ]) {
    assert.equal(policy.meetsSignupPasswordRequirements(password), valid);
    assert.equal(policy.getSignupPasswordRequirements(password).every((item) => item.satisfied), valid);
  }
});
