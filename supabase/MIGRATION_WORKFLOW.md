# Supabase migration workflow

The marketplace repository is the only source of new database migrations for
the shared Spacimore Supabase project. Admin features also use this directory:
`supabase/migrations/`.

## Create and review migrations

1. Create migrations from the marketplace repository:

   ```powershell
   npx supabase --workdir C:\Users\USER\spacimore migration new <description>
   ```

2. Keep timestamps unique and chronological across both applications. Admin
   migrations must follow the marketplace objects they depend on.
3. Review the SQL and its effects on existing data, permissions, and storage
   policies before applying it.
4. Do not create new migrations in the admin repository. Its existing migration
   files are retained as source copies; the canonical copies live here.

## Inspect and apply

Use the marketplace repository as the CLI workdir for every environment:

```powershell
npx supabase --workdir C:\Users\USER\spacimore migration list --remote
npx supabase --workdir C:\Users\USER\spacimore db push --remote --dry-run
npx supabase --workdir C:\Users\USER\spacimore db push --remote
```

Provide the database password only through the CLI prompt or a short-lived
`SUPABASE_DB_PASSWORD` environment variable. Never commit passwords, access
tokens, or service-role keys.

Before production changes, confirm a restorable backup, inspect the proposed
SQL, and verify that the dry run includes only intended migrations. Never use
`db reset` against production.

## Reconciling an existing database

An empty or missing migration ledger does not mean the database is empty.
Inspect schema definitions, function grants, RLS policies, storage settings,
and data-migration postconditions first. Use `migration repair --status applied`
only for migrations whose complete effects have been verified; do not mark
partial or missing migrations as applied. Prefer a new forward-only correction
migration over replaying older SQL when replay could rewrite existing data or
temporarily weaken permissions.

The shared project baseline and timestamp collision corrections were reconciled
on 2026-12-03. See the production ledger with `migration list --remote` before
future deploys.

## Merchant Studio subscription workflow

The approval, renewal, and refund workflow uses the
`merchant-subscription-approval` migration and the
`merchant-subscription-maintenance` Edge Function. The function must be
deployed and scheduled before new subscriptions can be renewed or queued
refunds can be processed.

1. Configure `PAYSTACK_SECRET_KEY` and a randomly generated
   `MERCHANT_SUBSCRIPTION_CRON_SECRET` as Edge Function secrets. Use Paystack
   test credentials in non-production environments.
2. Store the same cron secret in Supabase Vault under the name
   `merchant-subscription-cron-secret`.
3. Deploy the Edge Function from this repository:

   ```powershell
   npx supabase --workdir C:\Users\USER\spacimore_web functions deploy merchant-subscription-maintenance
   ```

4. After the migration and function are deployed, run
   `supabase/schedules/merchant_subscription_maintenance.sql` in the linked
   project's SQL editor. It invokes the maintenance function every 15 minutes.
5. Confirm the Edge Function logs show successful maintenance runs before
   enabling paid subscriptions. Provider timeouts leave durable attempts for
   verification; they are not retried as new charges or refunds automatically.
