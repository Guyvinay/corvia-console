# Corvia Console

Enterprise web console and **embeddable iframe chat UI** for **Corvia** — a multi-tenant AI agent, Hybrid RAG, MCP, and OpenAPI/REST tool platform.

Companion backend: **`corvia-platform`** (Java 21, Spring Boot 3.x, Spring AI)

---

## Stack
- **Angular 19.2** (standalone components, lazy-loaded routes, RxJS)
- **Angular Material** (`DM Sans` / `DM Mono` typography, `--ff-*` design tokens)
- **TipTap** rich text editor, **Marked / ngx-markdown**, **Firebase Cloud Messaging (FCM)**

---

## Features
- **AI Hub (`/ai`)** — General Chat (`/ai/chat`), Agentic Assistant with **Named Agent Picker** (`/ai/assistant`), Knowledge Q&A + Library (`/ai/knowledge`), and Semantic Search (`/ai/search`).
- **Unified AI Settings (`/settings/ai`)** — 3 tabbed admin views in one place:
  - **AI Agents** (`/settings/ai/agents`) — Create/edit named agents, system prompts, model/temperature, RAG collection scope, allowed tools (with `READ`/`WRITE`/`CRITICAL` & `PUBLIC` pills), **Embed & API Keys** tab (`pk_live_` / `sk_live_`, allowed origins, widget theme with live preview, copy-paste `<script>` + authenticated portal snippets), and **Logs** tab (`CONSOLE` / `WIDGET` / `EMBED` / `API`).
  - **Knowledge Library** (`/settings/ai/knowledge`) — Reuses `KnowledgeWorkspaceComponent` in `libraryOnly` mode to manage collections, document uploads, indexing progress, and the Chunk Explorer.
  - **Tools & APIs** (`/settings/ai/tools`) — Two sub-tabs:
    - **MCP Servers** (`/settings/ai/tools/mcp`) — Register, test, sync, toggle, and inspect MCP microservice servers.
    - **REST & OpenAPI APIs** (`/settings/ai/tools/apis`) — Import OpenAPI 3.x / Swagger 2.0 (URL, paste, or file upload), add manual Custom HTTP Tools, edit connection **Base URL** / auth mode / timeout, toggle kill switches, opt safe `READ` tools into public widgets, and run live **Test Tool** dry runs.
- **Hosted Embed Chat UI (`/embed/:slug`)** — Chromeless, public Angular route rendered inside a sandboxed `<iframe>` by `corvia-widget.js`. Reuses `MarkdownPipe` and `ToolIndicatorComponent` (tables, fenced code blocks, live Autonomous Workflow stepper, optional citations, origin-verified `postMessage` bridge for `setUser` / live `getToken()`).
- **Email Campaigns & Templates (`/email`)** — Bulk campaigns, analytics, delivery logs, and reusable TipTap templates.
- **URL Shortener & Bio Pages (`/links`, `/bio/:slug`)** — Short links, custom aliases, device/geo targeting, and click analytics.
- **Messages & Notifications (`/messages`, `/notifications`)** — Real-time WebSocket team chat, in-app inbox, FCM push, and notification preferences.
- **Multi-Tenant Settings (`/settings`)** — Profile, Security (MFA/SAML), Members, Roles & Permissions, Theme & Appearance, Email Providers/Templates, and Tenant Management.

---

## Local Development

```bash
npm install
npm start
# Runs on http://localhost:4200
```

Configure backend service URLs and Firebase config in `src/environments/environment.ts`:
```ts
export const environment = {
  production: false,
  authUrl: 'http://localhost:8000/dev-auth-server',
  emailUrl: 'http://localhost:8003/dev-email-server',
  aiUrl: 'http://localhost:8006/dev-ai-server',
  linksUrl: 'http://localhost:8007/dev-url-shortner',
};
```

### Embedded Widget Configuration (Dogfooding Inside Corvia)
1. In `src/index.html`, the launcher snippet loads `corvia-widget.js` with `data-agent`, `data-key` (`pk_live_...`), and `data-embed-base="http://localhost:4200"`.
2. `AuthService.syncWidgetUser()` hands the logged-in user's `id`, `label`, and live `getToken()` callback to `window.CorviaWidget.setUser(...)` after login/refresh and calls `clearUser()` on logout — the exact same integration pattern used by external client portals.
3. The launcher automatically skips mounting inside `/embed/*` routes so iframes never nest recursively.
4. For production, rotate any dev `pk_live_` keys before pushing publicly and set `Content-Security-Policy: frame-ancestors` in `nginx.conf` for `/embed/*` routes.

---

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

---

## Client Embedding Quick Reference
For embedding Corvia agents into **any** external site (HTML/JS, React, Next.js, Angular, Vue) — both anonymous RAG websites and authenticated portals with tools — see `corvia-platform/docs/CLIENT_ONBOARDING_GUIDE.md`.
