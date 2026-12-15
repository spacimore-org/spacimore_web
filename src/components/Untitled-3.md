Recommendation: use a verified-payment flow, and don’t redirect to the dashboard just because a plan card was clicked.

Clicking a card selects it. A separate Subscribe action confirms the plan, monthly price, and billing terms.
The server checks the signed-in merchant and gets the amount and billing interval from a trusted plan catalog—not the browser. It records a pending subscription/payment and starts checkout.
Send the merchant to Paystack-hosted checkout. On return, show a pending state while the server verifies the payment. Use a signed webhook as well; make activation idempotent so callback and webhook can’t activate or charge the same subscription twice.
Redirect to the merchant dashboard only after the subscription is confirmed active.



Implemented recurring Merchant Studio subscriptions at ₦8,500, ₦19,500, ₦58,000, and ₦124,000 per month. Merchants can select a plan, pay through hosted Paystack checkout, and return to Merchant Studio after server-side payment verification. Subscription updates are handled separately from marketplace order payments.

The flow and database changes are in the checkout action, the payment callback, the Paystack webhook, and the new migration. Prices on the four current plan cards are updated; README setup instructions explain the required configuration.

Before checkout can be used: apply the migration, and configure matching live Paystack plan codes and a live key for production. The test plan codes are in ignored local config at .env.development.local. No real charge was made.

Validation: all 6 subscription tests and the recurring-initialization test passed; targeted ESLint, SVG parsing, and git diff --check passed. Whole-project type-check is blocked by the pre-existing empty QoreID route; the existing Paystack test file also has a pre-existing out-of-scope confirmPayment reference. The protected dashboard redirected to login during browser validation, so I did not perform an authenticated end-to-end checkout. Existing unrelated changes were left intact.