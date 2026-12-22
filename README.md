# Corvia Console

Enterprise web console for **Corvia** — an AI agent, Hybrid RAG, and Model Context Protocol (MCP) microservices platform.

## Stack
- **Angular 19** (standalone components, lazy-loaded feature routes)
- **Angular Material**

## Features
- **AI Agent Hub** — Multi-provider AI chat, streaming responses, MCP tool inspection, and Hybrid RAG knowledge base management.
- **MCP Tool Servers** — Register, test, and inspect connected enterprise MCP microservices.
- **Email Campaigns & Templates** — Bulk email campaigns, analytics, logs, and reusable templates.
- **Links** — Branded short URLs, bio pages, and click analytics.
- **Messages & Notifications** — Real-time team chat, in-app notifications, and preference management.
- **Multi-tenant Settings** — Profile, Security (MFA/SAML), Members, Roles & Permissions, Theme & Appearance, Email Providers, and Tenant Management.

## Local Development

```bash
npm install
npm start
```

Configure backend service URLs in `src/environments/environment.ts`.

## Production Build

```bash
npm run build
# Output -> dist/corvia-console/
```

## Docker

```bash
docker build -t corvia-console:latest .
docker run -p 8080:80 corvia-console:latest
```
