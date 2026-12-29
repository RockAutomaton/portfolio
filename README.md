# portfolio

Personal portfolio and CV site for Ethan C, hosted on **Azure Static Web Apps (Free)** with a same-origin **Managed Function (`POST /api/contact`)** delivering enquiries via **Azure Communication Services Email** — keeping your private email address completely out of Git and HTML.

## Architecture

```mermaid
flowchart LR
    Visitor["Visitor Browser"] -->|"HTTPS /"| SWA["Azure Static Web App (Free)"]
    Visitor -->|"POST /api/contact"| API["Managed Function (Node 22)"]
    API -->|"ACS SDK (connection string in App Settings)"| ACS["Azure Communication Services Email (UK)"]
    ACS -->|"AzureManagedDomain"| Inbox["Private Inbox"]
```

## Project Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                  # PR validation (API tests + HTML check + Bicep)
│   └── deploy.yml              # Auto-deploy site + API on push to main
├── api/
│   ├── host.json               # Azure Functions v4 host config
│   ├── package.json            # @azure/functions + @azure/communication-email
│   ├── src/
│   │   ├── index.js            # Functions entry point
│   │   ├── contactHandler.js   # Validation, honeypot, HTML escaping, delivery
│   │   └── functions/contact.js
│   └── test/
│       └── contactHandler.test.js
├── infra/
│   ├── bicepconfig.json        # Strict Bicep linter rules
│   ├── main.bicep              # SWA (Free) + ACS Email (UK) + App Settings
│   └── main.bicepparam         # Example parameters (no real email committed)
├── scripts/check.sh            # Local validation script
└── site/
    ├── index.html              # Portfolio & CV (posts to /api/contact)
    └── staticwebapp.config.json
```

## Local Checks

```bash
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
  --parameters infra/main.bicepparam \
  --parameters contactRecipientEmail="you@yourdomain.example"
```

## Notes

- Contact form requests include client- and server-side `_gotcha` honeypot filtering, CRLF header stripping, and HTML escaping.
- `COMMUNICATION_SERVICES_CONNECTION_STRING`, `ACS_SENDER_ADDRESS`, and `CONTACT_RECIPIENT_EMAIL` live solely in Static Web Apps Application Settings.
- License: MIT
