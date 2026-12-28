# Retainr Self-Hosted (original implementation)

**Choosing a repository?** Use [Retainr/retainr-self-hosted](https://github.com/Retainr/retainr-self-hosted) for a new pilot installation. If you already run this original implementation, use the installation, release and recovery instructions below. The independent alpha starts with a fresh database and has no full migration from this implementation.

Hand over a website with a clear scope. Give the client a private portal to request extra work, approve a quote and read maintenance reports. The MIT-licensed core runs on your machine using Node.js and SQLite. Every engagement, credential and report stays on infrastructure you choose. There is no Retainr account, licence check or runtime cloud dependency.

Follow the [release feed](https://github.com/Retainr/self-hosted/releases.atom) for version updates, or enable release notifications under **Watch → Custom → Releases** on GitHub.

## Local installation

With **Node.js 24** installed, open a terminal in the source folder and run:

    npm start

You can also run `node scripts/start.mjs` directly. Both commands start the same portal without installing packages.

1. Leave the terminal open. Follow the address it prints (normally http://127.0.0.1:8182).
2. Open the hidden `.env` file in the extracted folder with a local text editor. Copy only the value after `RETAINR_OWNER_KEY=` into **Access key** and choose **Open portal**. If you supplied your own key, use that instead.
3. Enter a portal name, what’s included and the quote currency. Choose **Create portal**, then **Copy private link**. Save the link privately. A loopback link works only on this computer.

Press Ctrl+C to stop. Start again in the same folder to keep your key and records. Set PORT, HOST and RETAINR_DATA to override the loopback address, port 8182 and ./data directory. The portal works without an internet connection after installation.

For a fresh **Docker** installation, generate a private key once. Skip this command if you already have a `.env` file:

    (umask 077; set -C; openssl rand -hex 32 | sed 's/^/RETAINR_OWNER_KEY=/' > .env)

Start Docker from the same directory:

    docker compose up --build -d

Docker publishes only on loopback and stores records in the portal-data volume. Put your HTTPS reverse proxy in front before inviting clients. Rate-limit requests at that proxy. Verify hostname and certificate before sharing private links. Docker image downloads, domain renewal, hosting, backups, and any chosen integrations are the owner's responsibility. No external email or AI provider is required.

## Hand over a website

1. Open **Create a client portal**. Describe the included work and which changes need a separate quote. To reuse a service, choose **Use a saved blueprint**, select a JSON file to fill the form, or choose **Paste a blueprint instead** and **Fill in the form**. Review the details. Each submission creates a separate portal.
2. Select **Create portal** and save the private client link. Share it privately from your verified HTTPS site. Use **Replace client link** if it is lost or exposed. If you lose the owner key, set a new random key and restart.
3. From a separate browser profile or private window, submit a change request. Refresh the owner view, quote the work, and have the client approve the exact price. Use **Start work**, then **Mark delivered** after delivery. Approval records agreement. Collect payment through the agency's chosen process.
4. Publish a reviewed report under **Write a client report**. Include delivered work, remaining allowance and the next agreed priority. Use **Export engagements** for a portable JSON copy without access keys. Guard exports as client data.

## Backup and recovery

For Node, run these commands from the release directory as the service owner. The first command produces a consistent SQLite snapshot while the service runs. Use a fresh filename per scheduled backup. Recovery requires a new directory.

    node scripts/storage.mjs backup /protected/backups/portal-2026-12-27.sqlite
    node scripts/storage.mjs restore /protected/backups/portal-2026-12-27.sqlite ./recovery-check
    RETAINR_DATA=./recovery-check PORT=8282 node scripts/start.mjs

For Docker use `docker compose exec -T portal node scripts/storage.mjs backup /app/data/check.sqlite` with a unique filename, then `docker compose cp portal:/app/data/check.sqlite ./check.sqlite`. Move snapshots to restricted, customer-owned backup storage. Periodically remove redundant volume copies after verifying the external copy. Keep the owner key separately. Test the restored portal and client access before switching traffic. For upgrades rehearse against a restored copy and retain the old release and snapshot.

## Extensions and agents

The [deployment skill](.agents/skills/retainr-self-hosted-deployment/SKILL.md) guides customer-side agents through installation and recovery. The [Care Plan example](extensions/care-plan/README.md) is free and works locally.

Extensions are separate owner-run programs. Declare compatible core versions, required permissions, data inputs, outputs, external destinations, installation and removal steps. Prefer exported JSON for read access. An owner credential grants broad access. Use it only in trusted tools and only against the explicitly configured local or HTTPS portal. There is no automatic plugin loading or licensing service. Use GET /api with a Bearer key for scoped reads and POST /api/report with the owner key and JSON fields id (engagement ID), title and content to publish reviewed plain text. Removing an extension preserves portal records. Test against a disposable instance before an upgrade.

Run `node --test` to verify the release.

[Source provenance and release checks](PROVENANCE.md)
