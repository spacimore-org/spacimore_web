MVP readiness audit
No files or migrations were changed. The Supabase checks performed were read-only. I preserved the existing uncommitted work.

Area	Existing pages/features	Status	Missing parts
Individual vendor	Shared vendor dashboard, product creation/list/edit, review status and rejection notes	PARTIALLY READY	No vendor profile editor; no usable stock editor for live products; vendor orders are blocked by missing live RLS policies; product image upload is blocked by missing live storage setup.
Business vendor	Shared dashboard, business registration details/documents, product creation/list/edit	PARTIALLY READY	Dashboard shows business name and verification status, but vendors have no profile/store editor or document viewer. Same stock, order-access and image-upload gaps as individual vendors.
Customer marketplace	Homepage listing, category filters, name/category search, product detail page; public product query requires live products, stock, and an approved vendor	PARTIALLY READY	Homepage only fetches up to 24 real products; when none are available it falls back to sample listings. Live product images are currently blocked by missing storage setup.


Shopping cart	Add, quantity update, removal, local-storage cart; mixed-vendor items are passed together to checkout	READY	Checkout still requires a verified shopper account. Server rechecks products, prices, vendor approval and stock.
Checkout/Paystack	Server-side order preparation, Paystack initialization, return-page verification, signed webhook handling	PARTIALLY READY	Local PAYSTACK_SECRET_KEY is absent, so local payment initialization cannot succeed. Production configuration and checkout RPC availability were not verified live.
Customer orders	Customer order-history list with date, status and total; checkout result page	PARTIALLY READY	History is a summary (up to 50 orders), without an order-detail view or line-item details.

Routes and implementation
Vendor registration and dashboards

Registration starts at /signup. Individual signup continues through /signup/individual-password and /signup/individual-success; business signup ends at /signup/vendor-success.
Both vendor types use /vendor/dashboard, rendered by the individual dashboard or business dashboard.
Products: /vendor/products and /vendor/products/[id]/edit, using the vendor product forms and server actions.
Orders: /vendor/orders. It is a summary list, not an order-detail or fulfillment-status management page.
Profile and store fields are collected during registration, but I found no vendor-facing profile editor. Submitted documents are reviewable in Super Admin, not in the vendor dashboard.
Approved vendors can submit products as drafts or for review; they cannot publish directly as live. Admin product approval is required before products appear publicly. Rejection notes are shown when present. The stock update action exists, but it is not connected to a form; additionally, the product RLS policy does not permit a vendor to update a product whose status is live.

Customer shopping and checkout

Homepage/listing/search/categories: /, rendered by MarketplaceHome.
Product details: /products/[id].
Cart and checkout start: /cart, with cart actions and cart storage.
Payment result: /checkout/complete; webhook: /api/paystack/webhook. Paystack helpers are in paystack.ts.
Customer order history: /dashboard/account/orders; /dashboard/orders redirects there.
The database checkout migration’s latest create_checkout_order definition does not deduct stock when creating the order. Stock is deducted in confirm_paystack_payment after successful payment verification. If stock is no longer sufficient at confirmation, the payment is recorded as paid with a stock-conflict flag; the page says the order needs manual review or refund. Concurrent checkouts can therefore create a fulfillment conflict.

Database and security findings
A read-only check on the shared Supabase project confirmed the admin vendor-read policy is present. It also found that the live project is missing:

The product-images storage bucket and vendor image-upload policy.
Both vendor order-read policies (orders and order_items).

The corresponding migrations exist locally at 20261130120000_product_images_storage.sql and 20261202130000_vendor_order_access.sql; the latter is currently an uncommitted file. These missing live policies/settings block image uploads and vendor order visibility. The product-table policies do restrict public product rows to live products from approved vendors, and restrict product creation to approved vendors.

The checkout RPC availability in the live database could not be established: the SQL editor retained concatenated query text and returned a syntax error. Its implementations are present in 20261201101000_checkout_paystack_verification.sql, but live availability remains unverified.

Five highest-priority gaps
Product images: provision the existing product-image bucket and upload policy in the shared project; live check found both absent.
Payments: configure PAYSTACK_SECRET_KEY locally and verify the production key, callback URL, webhook and checkout RPCs. The local key is currently absent.
Vendor orders: apply/verify the existing vendor order-access migration; the two required live policies are absent.
Stock management: add a stock control and allow safe stock-only updates for live products; currently there is no UI and RLS blocks live-product updates.
Order fulfillment: vendor order details and vendor status updates are not implemented. Profile/store editing is also absent.

Newly approved vendor selling blocker: vendor approval permits product submission, but the product still needs admin approval to become live. Uploading images is currently blocked by the missing live storage bucket/policy.

Customer payment blocker/risk: checkout cannot initialize locally without the Paystack secret. For the deployed environment, payment configuration and the checkout RPCs still need live verification. Even with payment configured, concurrent inventory changes can result in a successful charge but a stock-conflict order requiring manual handling.