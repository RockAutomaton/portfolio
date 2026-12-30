# Rock Automaton · Portfolio & Engineering Tools Hub

Portfolio, CV, interactive live demos, and free client-side DevOps utilities for **Rock Automaton · Ethan C**, hosted on **Azure Static Web Apps (Free)** with same-origin **Node 22 Managed Functions**, **Azure Table Storage** persistence and sliding-window rate limiting, **Azure Communication Services Email** delivery, and **Application Insights / Log Analytics** observability with **Azure Monitor** alerting.

## Architecture

```mermaid
flowchart LR
    Visitor["Visitor Browser"] -->|"GET / · /tools"| SWA["Azure Static Web App (Free · Global Edge)"]
    Visitor -->|"POST /api/contact"| Contact["Managed Function · /api/contact"]
    Visitor -->|"GET /api/health"| Health["Managed Function · /api/health"]
    Visitor -->|"POST /api/mcp-demo"| McpDemo["Managed Function · /api/mcp-demo"]
    Contact -->|"rate limit + backup"| Table["Azure Table Storage (uksouth)<br/>contactleads · ratelimits"]
    McpDemo -->|"rate caps"| Table
    Contact -->|"notify + auto-reply"| ACS["ACS Email (UK · AzureManagedDomain)"]
    ACS --> Inbox["Private Inbox"]
    Contact -.->|"telemetry"| AI["Log Analytics + Application Insights (uksouth)"]
    Health -.->|"probe"| Table
    AI -.->|"metric alerts + webtest"| Monitor["Azure Monitor + Action Group"]
```

## Highlights

- **Clean URL Routing**: `/tools` rewrites cleanly to `/tools.html` (and `/tools/` redirects `301` → `/tools`) with `/tools.html` kept intact for existing bookmarks.
- **Zero-CDN Assets & Strict CSP**: Compiled **Tailwind CSS v4** (`site/assets/styles.css`) stamped with 8-character SHA-256 `?v=` cache-busting hashes (`scripts/bust-cache.mjs`), **self-hosted IBM Plex Sans & Mono WOFF2** fonts (`site/assets/fonts/`), pure `'self'` CSP, zero inline scripts/styles, and zero `innerHTML`.
- **Interactive Demos & Engineering Toolbox (`/tools`)**:
  - **Entra MCP Pipeline (`#mcp`)**: Live rate-capped `POST /api/mcp-demo` (15/10m per IP, 120/10m global, 512-byte body cap, real `node:crypto` HS256 validation, returns HTTP `200` with `simulatedStatus` so `401`/`403` demos never trip failure alerts).
  - **Alerting Matrix (`#alerts`)**: Real rules and monthly Azure Monitor cost estimates from `azure-alerts-bicep-kit` with enquiry handoff (`/?offer=alerting&services=...#contact`).
  - **Client-Side Utilities**: Entra JWT Inspector (`#jwt`), Azure CAF Namer (`#caf`), Cron & NCRONTAB Explainer (`#cron`), LLM Token & Cost Estimator (`#tokens`, 12 latest frontier models synced from LiteLLM), and DevOps Pocket Knife (`#knife`).
- **Command Palette (`⌘K` / `Ctrl+K`) & Live Status**: Keyboard-navigable command palette and live footer `/api/health` status pill available across both `/` and `/tools`.
- **SEO, Social Cards & 1-Page PDF CV**: Dedicated 1200×630 Open Graph cards (`site/og-card.png`, `site/og-tools.png`, generated via `scripts/generate-og-cards.sh`), pre-built 1-page A4 PDF CV (`site/Rock-Automaton-Ethan-C-CV.pdf`, generated via `scripts/generate-cv-pdf.sh`), canonical URLs, `robots.txt`, and `sitemap.xml`.
- **Resilient Contact API (`api/`)**: 22 `node --test` unit tests covering `_gotcha` honeypot, Table Storage sliding-window rate limiting (with ephemeral `:port` normalisation), CRLF header stripping, HTML escaping, `contactleads` backup, ACS Email delivery, non-echoing confirmation auto-reply, health probes, and MCP demo guards.
- **Automated Weekly Sync (GitHub Actions)**: Deploys on push to `main`, manual dispatch, and a Monday 06:00 UTC schedule cron that refreshes `site/assets/repos.json` (GitHub API) and `site/assets/models.json` (LiteLLM pricing) before running tests, site/privacy invariants, and deployment.
- **Observability & Alerts (`infra/main.bicep`)**: `metricAlerts@2026-01-01` for Contact API failures (Sev 2), multi-region availability webtest across UK South + West Europe (Sev 1), and a Common Alert Schema Action Group.

## Related Repositories

### Starter Kits
- [azure-alerts-bicep-kit](https://github.com/RockAutomaton/azure-alerts-bicep-kit) — 17 modular Azure Monitor Bicep templates.
- [azure-entra-fastmcp-starter](https://github.com/RockAutomaton/azure-entra-fastmcp-starter) — Python FastMCP server template with Entra ID JWT middleware and ACA Bicep.
- [azure-entra-mcp-dotnet-starter](https://github.com/RockAutomaton/azure-entra-mcp-dotnet-starter) — C# / .NET 10 ASP.NET Core MCP server template with JwtBearer auth and ACA Bicep.

### Polyglot CLI Tools
- [entra-jwt-inspect](https://github.com/RockAutomaton/entra-jwt-inspect) — Zero-dependency Go 1.24+ Entra ID / JWT claim inspector.
- [azure-caf-namer](https://github.com/RockAutomaton/azure-caf-namer) — C# / .NET 10 Azure Cloud Adoption Framework resource namer.
- [ncrontab-explain](https://github.com/RockAutomaton/ncrontab-explain) — Zero-runtime-dependency Python cron & Azure Functions NCRONTAB explainer.
- [llm-token-cost](https://github.com/RockAutomaton/llm-token-cost) — TypeScript / Node 22+ token estimator & LiteLLM-synced cost calculator.

## Local Checks & Asset Generators

```bash
npm ci
cd api && npm ci && cd ..
./scripts/check.sh
```

Regenerate derived media assets when updating copy or CV content:

```bash
./scripts/generate-og-cards.sh   # 1200x630 site/og-card.png & site/og-tools.png
./scripts/generate-cv-pdf.sh     # 1-page A4 site/Rock-Automaton-Ethan-C-CV.pdf
```

Sync build-time JSON feeds:

```bash
node scripts/sync-github-meta.mjs
node scripts/sync-model-pricing.mjs
```

## Deploy Infrastructure (Bicep)

Pass your private recipient inbox email strictly at deploy time as a `@secure()` parameter so it is never stored in Git:

```bash
az group create --name rg-ethan-portfolio --location uksouth

az deployment group create \
  --resource-group rg-ethan-portfolio \
  --template-file infra/main.bicep \
  --parameters \
    location=eastus2 \
    siteName=swa-ethan-portfolio \
    acsName=acs-ethan-portfolio-uk \
    emailServiceName=acsemail-ethan-portfolio-uk \
    storageAccountName=stethanportfoliouk \
    contactRecipientEmail="you@yourdomain.example"
```

## Notes

- Static Web Apps does not support `uksouth` as a control-plane region, so `swa-ethan-portfolio` uses `eastus2` (served from global CDN edge nodes) while the resource group, Storage Account, Log Analytics, Application Insights, and availability webtest anchor live in `uksouth` and ACS Email uses `UK` data residency.
- License: MIT
