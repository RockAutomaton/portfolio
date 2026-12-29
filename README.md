# portfolio

Personal portfolio and CV site for Ethan C, hosted on **Azure Static Web Apps (Free)** with a same-origin **Managed Function (`POST /api/contact`)** providing rate-limited submissions, **Azure Table Storage** lead backup, **Azure Communication Services Email** delivery, and **Application Insights / Log Analytics** observability.

## Architecture

```mermaid
flowchart LR
    Visitor["Visitor Browser"] -->|"HTTPS /"| SWA["Azure Static Web App (Free · Global Edge)"]
    Visitor -->|"POST /api/contact"| API["Managed Function (Node 22)"]
    API -->|"backup lead"| Table["Azure Table Storage (uksouth)"]
    API -->|"send email"| ACS["ACS Email (UK · AzureManagedDomain)"]
    ACS --> Inbox["Private Inbox"]
    API -.->|"telemetry"| AI["Application Insights + Log Analytics (uksouth)"]
```

## Highlights

- **Zero runtime CSS CDN**: Compiled **Tailwind CSS v4** (`site/assets/styles.css`, ~22 KB minified) built via `npm run build:css`.
- **Strict Content Security Policy**: Zero inline `<script>` or `<style>` blocks; dark/light theme init lives in `site/assets/theme-init.js` and interactions in `site/assets/app.js`.
- **SEO & Social Preview**: SVG favicon (`site/favicon.svg`), 1200×630 Open Graph card (`site/og-card.png`), canonical URL, `robots.txt`, and `sitemap.xml`.
- **Resilient Contact API**: Server- and client-side `_gotcha` honeypot, in-memory IP rate limiting (5 req / 10 min), CRLF header stripping, HTML escaping, Azure Table Storage lead backup (`contactleads`), and ACS Email delivery.
- **Direct Reference Repo Links**: Links directly to [azure-alerts-bicep-kit](https://github.com/RockAutomaton/azure-alerts-bicep-kit), [azure-entra-fastmcp-starter](https://github.com/RockAutomaton/azure-entra-fastmcp-starter), and [azure-entra-mcp-dotnet-starter](https://github.com/RockAutomaton/azure-entra-mcp-dotnet-starter).

## Local Checks

```bash
npm ci
cd api && npm ci && cd ..
./scripts/check.sh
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

- Static Web Apps does not support `uksouth` as a control-plane region, so `swa-ethan-portfolio` uses `eastus2` (served from global CDN edge nodes) while the resource group, Storage Account, Log Analytics, and Application Insights all live in `uksouth` and ACS Email uses `UK` data residency.
- License: MIT
