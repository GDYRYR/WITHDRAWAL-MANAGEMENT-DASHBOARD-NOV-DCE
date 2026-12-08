# Withdrawal Management Dashboard

## Vercel shared storage setup

The site uses Vercel Node functions under `api/` and Upstash Redis for shared persistence. The dashboard's read endpoint is public, so client details and wallet addresses in Redis are visible to anyone who can open the site. Admin writes require a password.

1. Create an Upstash Redis database and connect it to the Vercel project (or add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` as Vercel environment variables).
2. Set `ADMIN_PASSWORD` to a unique password of at least 16 characters.
3. Set `SESSION_SECRET` to a random secret of at least 32 characters. Generate one locally, for example with `openssl rand -base64 48`; do not commit it.
4. Deploy the project. Set the environment variables for the Vercel environments you use, then redeploy.
5. Open `/index.html#admin`, sign in, and use **Save to shared database** to publish the current backup. You can also use **Restore backup** while signed in; successful edits write through to Redis.

The session is held in an HttpOnly, SameSite=Strict cookie and expires after eight hours. Sign-in is limited to eight failed attempts per IP per 15 minutes. Do not put Redis credentials or the admin password in HTML or browser code. Backups are limited to 4 MB; profile images stored as base64 count toward this limit.

For private client or wallet information, this public-read setup is not appropriate. The dashboard and its API reads must also be protected before storing such data. If you also deploy `withdrawal-dashboard-backup.json` as a static seed file, anyone can download that file directly.
