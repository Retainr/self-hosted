# Retainr Self-Hosted

Give a client a private place to see what their maintenance agreement covers, request extra work, and approve a price before you start. This standalone edition runs on your own machine. One Node process serves the portal and stores its records in SQLite. No Retainr account, AI key, cloud database, or package installation is required.

## Try a website handover

Use Node.js 24. From this directory run:

```sh
umask 077
node -e "console.log('RETAINR_OWNER_KEY='+require('node:crypto').randomBytes(32).toString('hex'))" > .env
node --env-file=.env server.js
```

Generate the key once. Open http://127.0.0.1:8182 and paste the key from your local .env into the access field. Import the sample blueprint to create a portal. Open its private client link in a second browser window. Request a change, refresh the owner window, and send a quote. Refresh the client window to approve it. Approval records agreement in the portal. Payment collection is separate.

Open docs/index.html directly to write a blueprint and preview it in your browser. Download the JSON, choose the file in the owner portal, review the text and import. Each import creates a separate client engagement. Supported currencies use two decimal places.

## Install with your coding agent

Give your agent this instruction:

> Install Retainr Self-Hosted from the official Retainr/self-hosted release on my server. Read the release README. Keep the owner key on that server. Configure a persistent data volume and HTTPS reverse proxy on my chosen domain. Run the tests and demonstrate a sample request, quote, and approval before inviting a client. Use my existing infrastructure. Ask before provisioning any paid services.

For Docker use the same local .env key and run `docker compose up --build -d`. The published port binds to loopback. Put an HTTPS reverse proxy in front before sharing client links remotely. Apply rate limits at the proxy. The owner key opens every engagement. Each private client link grants access to one engagement. Send it only to the intended client. Replace a compromised link from the owner view. To rotate the owner key update .env and restart.

Back up the data directory or named volume while the service is stopped. Restore into a separate instance and verify the engagements before replacing a live instance. Retain a secure copy of your environment configuration. Local development, self-hosted production, and the existing hosted Retainr product use separate databases.

## Verify

Run `node --test`. The integration test starts a temporary server, creates two portals, exercises quote approval and client isolation, and verifies persistence after a restart.

## Licence

MIT. This repository contains the standalone portal and blueprint builder. Existing hosted workspaces use a separate product.

## Optional reporting tools

An owner-operated tool can publish a client-visible report via `POST /api/report` with the owner Bearer token and JSON fields `id` (numeric engagement ID from `GET /api`), `title`, and `content` (plain text up to 8,000 characters). Reusing the same title updates that engagement's report. Review the text before sending. The portal works offline from any module store.
