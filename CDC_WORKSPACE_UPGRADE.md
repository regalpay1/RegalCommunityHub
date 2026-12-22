# CDC workspace upgrade

The new /workspace route is linked from the existing CDC dashboard. It adds role-aware navigation, CDA and executive directories, financial requests and independent review, printable receipts, project tracking, complaints, meeting schedules, circulars, documents, forum discussions, notifications, compliance reports, CSV exports and audit history.

## Deployment

1. Back up the database and test in a staging Supabase project. The CDC project listed in the connected account was inactive during development. Reactivate or restore it through Supabase when ready.
2. Verify the existing schema uses UUID IDs and the CDC tables and columns used by the original app. Apply `supabase/migrations/20261222_cdc_workspace.sql` in staging with the Supabase SQL editor or migration tooling. It creates new workspace tables and a private storage bucket. It does not copy or delete existing CDC/CDA records.
3. Create or invite each officer in Supabase Auth. Bootstrap the first administrator with SQL using the actual CDC and Auth user UUIDs:

   ```sql
   insert into public.cdc_workspace_members(cdc_id,user_id,role)
   values ('<CDC UUID>', '<AUTH USER UUID>', 'admin');
   ```

   The administrator can assign other existing Auth users through Access management. Each CDC requires its own membership. Keep at least two authorized officers for independent approvals.
4. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the CDC deployment. Never put a service role key in browser code. Build and deploy the CDC app only.
5. Test each role with separate accounts, including cross-CDC access, approvals, receipt printing, document uploads and downloads. Verify existing RLS and storage policies before production. Existing CDC/CDA policies remain in place.
6. After staging verification, back up and apply the migration to production and deploy the reviewed CDC build. The separate CDA app is unchanged.

## Operational notes

- New workspace financial totals include approved workspace entries only. Original records remain accessible in Existing records and the original dashboard. Reconcile or import historical balances separately before using the new totals as opening balances.
- The original dashboard remains available for compatibility and retains its original write paths. New approval controls apply to workspace records. Review legacy write permissions and plan retirement of legacy financial editing before using approvals as the sole financial control.
- WhatsApp and email notifications prepare a message in the user's app. Delivery is manual. Mark sent only after sending. Automated delivery needs a configured provider and server-side integration.
- Document files are private, limited to 10 MB and accessed through short-lived signed links. Uploaded files remain in storage if linking fails; review orphaned uploads administratively.
- Audit history shows the latest 100 workspace changes. Directory changes and membership changes are also logged.
- The SQL is a one-time migration. Review it against the actual database before applying. Existing policies and schema were not verified against the inactive project.

## Validation

Run the Next.js production build from the repository root with the CDC environment variables configured. The permission test uses an isolated in-memory PostgreSQL instance with a minimal Supabase schema:

```sh
npm install --no-save @electric-sql/pglite
node tests/cdc-workspace.mjs
```

The test covers independent approval, overpayment prevention, tenant access, direct write denial, directory management and membership restrictions. It does not replace a staging test against Supabase Auth and Storage.
