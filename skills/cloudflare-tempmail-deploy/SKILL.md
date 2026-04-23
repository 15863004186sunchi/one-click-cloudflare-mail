---
name: cloudflare-tempmail-deploy
description: Use when deploying or rebuilding this Cloudflare temporary mailbox stack with Cloudflare Workers, Resend, Email Routing, and optional Cloudflare Access protection.
---

# Cloudflare Tempmail Deploy

## When to Use

- One-click deploy or rebuild of this repo
- New domain onboarding for the same temporary mailbox architecture
- Re-running `deploy.ps1` after changing DNS, Resend, or Access settings
- Setting up optional Cloudflare Access with `ACCESS_ALLOW_EMAILS`

## Required Inputs

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_ZONE_ID`
- `RESEND_API_KEY`
- Optional: `ACCESS_ALLOW_EMAILS` when using `-EnableAccess`

Read [../../docs/cloudflare-tempmail-deploy.md](../../docs/cloudflare-tempmail-deploy.md) before first deploy. It includes where to get each value, the required Cloudflare token permissions, and the verification checklist.

## Core Commands

Basic deploy:

```powershell
$env:CLOUDFLARE_API_TOKEN = "..."
$env:CLOUDFLARE_ACCOUNT_ID = "..."
$env:CLOUDFLARE_ZONE_ID = "..."
$env:RESEND_API_KEY = "..."

.\deploy.ps1 -Domain "example.com"
```

Deploy with Cloudflare Access:

```powershell
$env:ACCESS_ALLOW_EMAILS = "you@example.com,backup@example.com"

.\deploy.ps1 -Domain "example.com" -EnableAccess
```

Optional sender subdomain when the Resend plan allows more than one domain:

```powershell
.\deploy.ps1 -Domain "example.com" -SendSubdomain "send"
```

## What the Script Automates

1. Ensures `mail.<domain>` DNS exists and stays proxied
2. Creates or reuses KV
3. Rewrites `wrangler.toml`
4. Updates the Worker secret for `RESEND_API_KEY`
5. Deploys the Worker and route
6. Enables Cloudflare Email Routing and catch-all to the Worker
7. Ensures the Resend domain exists, syncs DNS, and verifies it
8. When `-EnableAccess` is set, ensures the Zero Trust organization, One-Time PIN IdP, Access app, and allow policy exist

## Validation

- `npm test`
- `https://mail.<domain>` should load or redirect to Access login
- `POST /api/generate` should return a mailbox after login
- Resend domain should be `verified`

## Important Notes

- Default sender domain is the root domain because free Resend plans often allow only one domain
- Access automation needs extra account-level Zero Trust permissions in the Cloudflare token
- Logging out of Access uses `/cdn-cgi/access/logout`
- If credentials were exposed during setup, rotate them after deployment
