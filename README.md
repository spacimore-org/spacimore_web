# Spacimore

A Next.js App Router starter with Supabase email/password authentication, server-managed sessions, and a protected dashboard.

## Requirements

- Node.js 20.9 or later
- A Supabase project

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` and set the values from your Supabase project:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
   PAYSTACK_SECRET_KEY=sk_test_your-paystack-test-secret
   ```

   Find the project URL and publishable key in your Supabase project's API settings. The service-role key is required for server-side vendor registration and Paystack webhook confirmation. Keep it server-side in `.env.local` and Vercel's server environment variables. Never commit it, share it, or expose it through a `NEXT_PUBLIC_` variable. Use a Paystack test secret locally; production requires the live secret in the hosting provider's environment settings.

   Marketplace customer signup verifies email using a six-digit Supabase OTP; SMS verification is not required. In Supabase Authentication email templates, configure the confirmation and magic-link emails to include `{{ .Token }}` so users can enter the code. Configure SMTP for production delivery. Login uses email and password or the configured social providers.

3. In Supabase **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the allowed redirect URLs. When deployed, set `NEXT_PUBLIC_SITE_URL` to the deployed origin and add its `/auth/callback` URL as well.

4. Apply [`supabase/migrations/20261120140000_vendor_onboarding.sql`](./supabase/migrations/20261120140000_vendor_onboarding.sql), [`supabase/migrations/20261130000000_vendor_business_information.sql`](./supabase/migrations/20261130000000_vendor_business_information.sql), [`supabase/migrations/20261130010000_vendor_owner_information.sql`](./supabase/migrations/20261130010000_vendor_owner_information.sql), [`supabase/migrations/20261130020000_vendor_business_contact.sql`](./supabase/migrations/20261130020000_vendor_business_contact.sql), [`supabase/migrations/20261130030000_vendor_business_address.sql`](./supabase/migrations/20261130030000_vendor_business_address.sql), [`supabase/migrations/20261130040000_vendor_product_type.sql`](./supabase/migrations/20261130040000_vendor_product_type.sql), and [`supabase/migrations/20261130050000_vendor_additional_documents.sql`](./supabase/migrations/20261130050000_vendor_additional_documents.sql), in order, to your Supabase project using the SQL Editor or Supabase CLI. These set up the private vendor verification bucket, vendor profiles, business, owner, contact, address and product information, and owner-only read policies. Set the server-only `SUPABASE_SERVICE_ROLE_KEY` environment variable in local and deployed environments before enabling vendor signup. Uploads are limited to 4 MB combined to fit the deployed server's request-size limit; business logos are limited to 2 MB.

   Apply [`supabase/migrations/20261130060000_vendor_store_information.sql`](./supabase/migrations/20261130060000_vendor_store_information.sql), [`supabase/migrations/20261130070000_vendor_store_media.sql`](./supabase/migrations/20261130070000_vendor_store_media.sql), and [`supabase/migrations/20261130080000_vendor_store_category.sql`](./supabase/migrations/20261130080000_vendor_store_category.sql) afterward to save individual vendor store information, media, and category details. Store images are kept in the existing private vendor bucket. Bank details cannot be entered until payout setup is connected.

   For shopper checkout, apply [`supabase/migrations/20261201000000_orders_paystack_foundation.sql`](./supabase/migrations/20261201000000_orders_paystack_foundation.sql) followed by [`supabase/migrations/20261201101000_checkout_paystack_verification.sql`](./supabase/migrations/20261201101000_checkout_paystack_verification.sql). After the checkout tables exist, apply [`supabase/migrations/20261203030000_shipment_management.sql`](./supabase/migrations/20261203030000_shipment_management.sql), then [`supabase/migrations/20261208110000_checkout_delivery_and_customer_tracking.sql`](./supabase/migrations/20261208110000_checkout_delivery_and_customer_tracking.sql). The last migration creates the delivery-fee RPC and configures the default flat fee as 250,000 kobo (₦2,500); without it, cart checkout stays disabled because pricing cannot be confirmed. In Paystack's dashboard, configure the webhook URL as `https://your-site.example/api/paystack/webhook` (use your deployed origin). The app verifies each webhook and callback directly with Paystack before marking an order paid or reducing stock.

   Apply [`supabase/migrations/20261210000000_in_app_notifications.sql`](./supabase/migrations/20261210000000_in_app_notifications.sql) after the order, vendor, catalog, and shipment migrations. It creates the shared in-app notification feed, recipient-only read access, and notifications for verified payments, shipment milestones, and vendor/product review events. This migration is the canonical shared-project migration for both the marketplace and admin apps.

5. Start the application:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Included flows

- Email/password sign up, sign in, and sign out
- Email confirmation through the Supabase callback route
- Password reset email and authenticated password update
- Password resets require at least eight characters with a letter and a number; signup retains its stronger password policy. Supabase Authentication password settings must allow the reset policy.
- The [support page](./src/app/support/page.tsx) provides account and marketplace help and links to the support email.
- Marketplace buyer and vendor signup; vendors choose individual or registered-business category before entering account and profile details.
- Business vendors see a registration success page after their account and email verification are complete; business document review remains separate.
- Individual vendors see an account success page after email verification. Storefront activation and payout setup are not yet available.
- Private vendor verification uploads (PDF, PNG, or JPEG; max 4 MB combined; logos: PNG or JPEG, max 2 MB)
- Shopper checkout with server-calculated order totals, Paystack transaction verification, and stock deduction only after confirmed payment
- In-app shopper and vendor notifications for verified payments, shipment milestones, and seller/product review outcomes
- Cookie-based Supabase sessions, refreshed in the Next.js proxy
- Login sessions use browser-session cookies unless “Remember me” is selected; browsers that restore sessions may also restore session cookies.
- Protected `/dashboard` route with a server-side user check
- Business sellers have a responsive vendor dashboard; sales, orders, analytics, promotions, and product management are not connected yet. Individual sellers still use the customer marketplace dashboard.
- Responsive SpaciMore marketplace-style home page shows signed-in account controls when a session exists; the original workspace landing page is preserved at `/welcome`

Vendor identity and business documents are stored privately for verification and are not submitted to an external verification provider.
The optional vendor map location accepts latitude and longitude manually; an interactive map provider is not configured.

Email confirmation behavior is controlled in Supabase **Authentication → Providers → Email**. With confirmation enabled, a new user must follow the email link before signing in.

## Validation

```bash
npm run lint
node --test tests/notification-system.test.mjs tests/signup-email-otp.test.mjs tests/signup-phone-otp.test.mjs
npx tsc --noEmit
npm run build
```
