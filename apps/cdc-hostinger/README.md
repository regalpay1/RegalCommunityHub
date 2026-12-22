# RegalCommunity Hub CDC

Standalone Next.js CDC workspace for Hostinger Node.js hosting and MySQL.

## Run locally

Use Node.js 22. Install dependencies with `npm ci`. Set `DATABASE_URL` to a MySQL connection URL, or set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD`. Set `DB_SSL=true` when the database requires verified TLS. Run `npm run build` and `npm start`.

The first request initializes the application tables. Visit `/login` and create the first administrator using the deployment's one-time setup code. The source contains only its SHA-256 hash. For a new installation generate a cryptographically random code and replace the hash in `lib/bootstrap-hash.js` before building. Keep the code and database connection private.

## Hostinger

Deploy the contents of this folder as a Node.js application. Set `DATABASE_URL` in the application's environment and redeploy. Point the desired subdomain's A record to the IP shown in Hostinger's website details. Enable SSL after DNS resolves. Keep unrelated domain records intact.

## Data and recovery

This application uses a new MySQL database. Existing Supabase records, files and accounts have not been imported. Obtain a verified Supabase database and storage export before planning a mapped import. Back up MySQL and uploaded documents and test restoration before retiring the old project. Avoid placing production exports or credentials in Git.

The workspace includes role-based access, CDA and executive directories, records and approvals, audit history, and private document attachments. Notifications are prepared for manual sending.
