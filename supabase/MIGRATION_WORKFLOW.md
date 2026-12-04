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
