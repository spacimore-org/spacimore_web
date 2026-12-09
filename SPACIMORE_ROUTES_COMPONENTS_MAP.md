# SPACIMORE MVP - ROUTES & COMPONENTS REFERENCE

## VENDOR ROUTES

### Business Seller Workspace
- **Layout:** [src/app/vendor/layout.tsx](../src/app/vendor/layout.tsx)
- **Components:** `BusinessVendorWorkspace`, `BusinessVendorNavigation`
- **Purpose:** Provide business sellers with a consistent desktop and mobile workspace around existing vendor pages.
- **Scope:** Applies only to business vendor profiles; individual seller screens retain their existing layout.
- **Navigation:** Groups existing routes under the business dashboard, product catalogue, orders, store management, and support. Features without a working route are labeled “Coming soon.”

### Dashboard
- **Route:** `/vendor/dashboard`
- **Page:** [src/app/vendor/dashboard/page.tsx](../src/app/vendor/dashboard/page.tsx:1)
- **Components:** `IndividualVendorDashboard`, `BusinessVendorDashboard`
- **Purpose:** Main vendor dashboard showing metrics, recent orders
- **Requirements:** Seller account and verified email
- **Displays:**
  - Total products, live products, pending, rejected
  - Total stock (live products only)
  - Recent orders summary
  - Verification status badge

### Product Management
- **Route:** `/vendor/products`
- **Page:** [src/app/vendor/products/page.tsx](../src/app/vendor/products/page.tsx:1)
- **Components:** `ProductForm`, `ProductStockForm`, `ProductRowActions`, `LiveProductImageForm`
- **Purpose:** Create, view, edit products
- **Requirements:** Approved vendor only
- **Features:**
  - ProductForm: Add new product (name, description, price, stock, category, images)
  - Product list showing: name, price, stock, status, images
  - ProductStockForm: Quick update stock for live products
  - ProductRowActions: Edit/delete/archive buttons (status-dependent)
  - LiveProductImageForm: Add more images to live products (if < 3)

### Product Editor
- **Route:** `/vendor/products/[id]/edit`
- **Page:** [src/app/vendor/products/[id]/edit/page.tsx](../src/app/vendor/products/[id]/edit/page.tsx:1)
- **Purpose:** Edit draft or rejected products
- **Requirements:** Product ownership, draft/rejected status
- **Features:**
  - Edit all product fields (name, price, stock, description, category)
  - Remove existing images
  - Add new images (up to 3 total)
  - Resubmit for review
  - See rejection reason (if applicable)

### Profile & Settings
- **Route:** `/vendor/profile`
- **Page:** [src/app/vendor/profile/page.tsx](../src/app/vendor/profile/page.tsx:1)
- **Component:** `VendorProfileForm`
- **Purpose:** Edit vendor profile and store information
- **Requirements:** Verified seller account
- **Editable Fields:**
  - Contact: `contact_email`, `contact_phone`
  - Store: `store_name`, `store_description`, `store_category`, `store_address`, `store_opening_time`, `store_closing_time`, `store_social_media`
  - Business: `business_phone`, `business_alternative_phone`, `business_email`, `business_website`, `business_contact_name`, `business_contact_email`, `business_contact_phone`, `preferred_contact_method`, `business_description`
- **Protected Fields (read-only):**
  - `first_name`, `last_name`, `legal_full_name`, `business_name`, `registration_number`, `business_type`, `business_address`, `verification_status`

### Orders
- **Route:** `/vendor/orders`
- **Page:** [src/app/vendor/orders/page.tsx](../src/app/vendor/orders/page.tsx:1)
- **Purpose:** List vendor's incoming orders
- **Data Source:** `get_vendor_orders()` RPC
- **Displays:** Order ID, status, payment status, date, items, vendor subtotal

### Order Details
- **Route:** `/vendor/orders/[id]`
- **Page:** [src/app/vendor/orders/[id]/page.tsx](../src/app/vendor/orders/[id]/page.tsx:1)
- **Purpose:** View detailed order information
- **Displays:**
  - Customer delivery address
  - All items in order (product name, quantity, unit price, vendor subtotal)
  - Order status and payment status
  - Commission breakdown per item
  - Total vendor earning for this order

### Vendor Support
- **Route:** `/vendor/support`
- **Page:** [src/app/vendor/support/page.tsx](../src/app/vendor/support/page.tsx:1)
- **Component:** Existing help center page
- **Purpose:** Keep the existing support content inside the business seller workspace.

---

## CUSTOMER ROUTES

### Homepage
- **Route:** `/`
- **Page:** [src/app/page.tsx](../src/app/page.tsx:1)
- **Component:** `MarketplaceHome`
- **Purpose:** Browse live products
- **Data Source:** `getLiveProducts()` RPC
- **Features:**
  - Display 24 most recent live products
  - Show product image, name, price
  - Quick add-to-cart button
  - Sign-in prompt if not logged in
  - Link to customer dashboard if logged in

### Product Detail
- **Route:** `/products/[id]`
- **Page:** [src/app/products/[id]/page.tsx](../src/app/products/[id]/page.tsx:1)
- **Component:** `ProductDetail`
- **Purpose:** View full product information
- **Displays:**
  - Product images (1-3, carousel)
  - Product name, description, price
  - Category
  - Stock status
  - Vendor name (link to vendor profile? - TBD)
  - Add-to-cart with quantity selector
  - Out-of-stock message if unavailable

### Shopping Cart
- **Route:** `/cart`
- **Page:** [src/app/cart/page.tsx](../src/app/cart/page.tsx:1)
- **Features:**
  - List cart items with images, names, prices
  - Update quantity input
  - Remove item button
  - Cart total calculation
  - Checkout button disabled if:
    - Cart empty
    - Any item unavailable
    - Products loading
  - Checkout form:
    - Recipient name
    - Phone number
    - Address line 1 & 2
    - City & State
    - Country (hardcoded "Nigeria")

### Checkout Complete
- **Route:** `/checkout/complete?reference={paystack_reference}`
- **Page:** [src/app/checkout/complete/page.tsx](../src/app/checkout/complete/page.tsx:1)
- **Component:** `CheckoutResultView`
- **Purpose:** Display payment result
- **Possible States:**
  - `paid` - Payment confirmed, order placed
  - `stock-conflict` - Payment confirmed but inventory changed (admin review)
  - `failed` - Paystack rejected payment
  - `pending` - Status not yet received (refresh recommended)
  - `unavailable` - System error, retry later
- **Actions:**
  - Return to shopping (all states)
  - Retry payment (pending/unavailable)
  - View order history (paid)

### Customer Dashboard
- **Route:** `/dashboard`
- **Page:** [src/app/dashboard/page.tsx](../src/app/dashboard/page.tsx:1)
- **Purpose:** Customer account hub (not fully detailed in audit)

### Order History
- **Route:** `/dashboard/account/orders`
- **Page:** [src/app/dashboard/account/orders/page.tsx](../src/app/dashboard/account/orders/page.tsx:1)
- **Purpose:** View customer's purchase history
- **Displays:** Customer's orders with status, total, date

---

## AUTHENTICATION ROUTES

### Login
- **Route:** `/login`
- **Purpose:** Sign in with email & password
- **Post-Login:** Redirect to `/` (homepage) or previous page

### Signup
- **Route:** `/signup`
- **Sub-routes:**
  - `/signup` - Choose account type (Buyer or Vendor)
  - `/signup/individual-password` - Individual vendor password setup (if vendor selected)
  - `/signup/individual-success` - Individual vendor success page
  - `/signup/success` - Business vendor success page (after documents uploaded)
  - `/signup/vendor-success` - Vendor account created message

### Email Verification
- **Route:** `/verify-account`
- **Purpose:** Enter OTP from email to confirm address
- **Trigger:** After signup if email confirmation enabled

### Password Reset
- **Route:** `/forgot-password` (request form)
- **Route:** `/update-password` (reset form)
- **Purpose:** Password recovery flow

### Auth Callback
- **Route:** `/auth/callback`
- **Purpose:** Internal route for Supabase OAuth callback
- **Handler:** [src/app/auth/callback/route.ts](../src/app/auth/callback/route.ts:1)

---

## API ROUTES

### Paystack Webhook
- **Route:** `POST /api/paystack/webhook`
- **Handler:** [src/app/api/paystack/webhook/route.ts](../src/app/api/paystack/webhook/route.ts:1)
- **Security:**
  - Verifies x-paystack-signature header (HMAC-SHA512)
  - Only processes `charge.success` events
  - Validates reference format: `spm_[a-f0-9]{32}`
- **Action:** Calls `confirm_paystack_payment()` RPC to mark order paid and deduct stock
- **Idempotency:** Safe to retry; payment confirmed only once

---

## SERVER ACTIONS

### Product Creation
- **Function:** `createProductAction()` in [src/app/vendor/products/actions.ts](../src/app/vendor/products/actions.ts:1)
- **Triggered:** Form submission on `/vendor/products`
- **Process:**
  1. Parse and validate form data (name, price, stock, description, category, images)
  2. Validate images (JPEG/PNG/WebP, max 1.3 MB each, max 3)
  3. Check vendor approval status
  4. Create product record (status: 'draft' or 'pending')
  5. Upload images to `product-images` bucket
  6. Create product_images records
  7. Revalidate `/vendor/products` cache

### Product Update
- **Function:** `updateProductAction()` in [src/app/vendor/products/actions.ts](../src/app/vendor/products/actions.ts:1)
- **Triggered:** Edit form submission on `/vendor/products/[id]/edit`
- **Restrictions:**
  - Product must be draft or rejected
  - Vendor must own product
  - Cannot change status to 'live'
- **Process:** Similar to creation but updates existing product and manages images

### Stock Update
- **Function:** `updateProductStockAction()` in [src/app/vendor/products/actions.ts](../src/app/vendor/products/actions.ts:1)
- **Triggered:** Quick stock form on `/vendor/products`
- **Handler:** Calls `update_vendor_product_stock()` RPC
- **Requirements:**
  - Live product only
  - Vendor must own product
  - Quantity: 0-999999

### Checkout
- **Function:** `startCheckoutAction()` in [src/app/cart/actions.ts](../src/app/cart/actions.ts:1)
- **Triggered:** Checkout form submission on `/cart`
- **Process:**
  1. Validate user is verified buyer with confirmed email
  2. Parse and validate delivery address
  3. Validate cart items
  4. Call `create_checkout_order()` RPC
  5. Initialize Paystack transaction with `initializePaystackTransaction()`
  6. Return authorization_url for redirect to Paystack checkout

### Profile Update
- **Function:** `updateProfileAction()` in [src/app/vendor/profile/actions.ts](../src/app/vendor/profile/actions.ts:1)
- **Triggered:** Profile form submission on `/vendor/profile`
- **Restrictions:** Only whitelisted fields can be updated (enforced by RLS)

---

## KEY COMPONENTS (UI)

### Dashboard Components
- `IndividualVendorDashboard` - Individual seller dashboard
- `BusinessVendorDashboard` - Business seller dashboard
- `VendorProfileForm` - Edit vendor profile & store info

### Product Components
- `ProductForm` - Create new product form
- `ProductStockForm` - Quick stock update inline form
- `LiveProductImageForm` - Add images to live product
- `ProductRowActions` - Action buttons per product (edit/delete/archive)

### Marketplace Components
- `MarketplaceHome` - Homepage product grid
- `ProductDetail` - Full product view page

### Cart/Checkout Components
- Shopping cart display (in `/cart` page)
- Checkout form (in `/cart` page)
- `CheckoutResultView` - Payment result display

---

## DATA TYPES & INTERFACES

### Product Input (from form)
```typescript
type ProductInput = {
  name: string;              // 2-160 chars
  description: string | null; // max 5000 chars
  priceKobo: number;         // kobo (₦1 = 100 kobo)
  stockQuantity: number;     // 0-999999
  categoryId: string | null;  // UUID or null
  submitForReview: boolean;   // draft vs pending
};
```

### Order Input (from checkout)
```typescript
type OrderItem = {
  product_id: string; // UUID
  quantity: number;   // 1-100
};

type DeliveryAddress = {
  full_name: string;
  phone: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  state: string;
  country: string;
};
```

### RPC Parameters

**create_checkout_order:**
```sql
p_items jsonb,  -- [{product_id, quantity}, ...]
p_delivery_address jsonb, -- {full_name, phone, ...}
p_paystack_reference text -- spm_* format
```

**confirm_paystack_payment:**
```sql
p_reference text,       -- spm_* format
p_amount_kobo bigint,   -- total amount from Paystack
p_currency text         -- must be 'NGN'
```

**update_vendor_product_stock:**
```sql
p_product_id uuid,         -- product to update
p_stock_quantity integer   -- new quantity (0-999999)
```

---

## ERROR HANDLING & MESSAGES

### Product Creation Errors
- "Enter a product name between 2 and 160 characters."
- "Keep the description under 5,000 characters."
- "Enter a valid price in naira, for example 18500 or 18500.50."
- "Enter the stock quantity as a whole number."
- "Choose a valid category."
- "Add at most 3 images."
- "Each image must be 1.3 MB or smaller."
- "Images must be JPG, PNG or WebP files."
- "Your vendor account must be approved before you can list products."

### Checkout Errors
- "Sign in with a verified shopper account before checking out."
- "Enter a valid recipient name, phone number, street address, city and state."
- "Your cart is empty or contains too many products."
- "One or more products are no longer available in the requested quantity."
- "Your order total could not be verified. Please try again."
- "We could not confirm whether checkout started. Check payment status before retrying."

### Payment Errors
- "Payment is not yet verified as successful."
- "Paystack returned an unreadable response."
- "Paystack could not process the request."

---

## SESSION & AUTH

### User Metadata Stored in JWT
```typescript
user_metadata: {
  account_role: "buyer" | "seller",
  account_verified: boolean,
  first_name?: string,
  full_name?: string,
}
```

### RLS Role Checks
- `auth.uid()` - Current user's UUID
- `auth.role()` - User's role ("authenticated", "service_role", "anon")
- `auth.jwt()` - Full JWT token (for metadata access)

### Session Cookies
- Browser-session cookies by default
- Persistent with "Remember me" option
- Managed by Supabase SSR client
- Refreshed via `/proxy.ts` endpoint

---

