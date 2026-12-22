# Formix UI

> A dynamic form platform frontend built with Angular 19. Create reusable field definitions, compose forms from those fields, publish them to a backend schema engine, and collect records — all from a clean, minimal interface.

![Angular](https://img.shields.io/badge/Angular-19.2-red?logo=angular)
![Material](https://img.shields.io/badge/Angular_Material-19.2-blue?logo=angular)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?logo=typescript)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Feature Modules](#feature-modules)
  - [Shell](#shell)
  - [Spaces](#spaces)
  - [Space Detail](#space-detail)
  - [Fields Tab](#fields-tab)
  - [Forms Tab & Form Builder](#forms-tab--form-builder)
  - [Records Tab](#records-tab)
- [Core Layer](#core-layer)
  - [Models](#models)
  - [Services](#services)
  - [Interceptors](#interceptors)
  - [Guards](#guards)
- [Design System](#design-system)
- [Backend Integration](#backend-integration)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [Roadmap](#roadmap)

---

## Overview

Formix is a multi-tenant form management platform. Administrators can:

1. **Create Spaces** — logical groupings of related forms (e.g. "HR Management", "Employee Surveys")
2. **Define Fields** — reusable field definitions with types, validation rules, and DB flags
3. **Build Forms** — compose forms from space fields, override per-form properties (label, placeholder, required)
4. **Publish Forms** — trigger a `FormPublishedEvent` that causes the backend to dynamically create or evolve a PostgreSQL table
5. **Collect Records** — submit and query records against the dynamically created tables via a separate record server

The UI communicates with two independent backend microservices:

| Service          | Purpose                                       | Default URL                               |
| ---------------- | --------------------------------------------- | ----------------------------------------- |
| `forms-registry` | Spaces, field definitions, forms, form fields | `http://localhost:8003/dev-form-registry` |
| `record-server`  | Record CRUD against published form tables     | `http://localhost:8084/dev-record-server` |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────────────┐
          ┌─────────────────────────────────────────────────────────────────┐
          │                         Formix UI (Angular 19)                  │
          │                                                                 │
          │  ┌──────────┐   ┌─────────────────────────────────────────┐     │
          │  │  Shell   │   │              Feature Layer              │     │
          │  │          │   │                                         │     │
          │  │ Sidebar  │   │  ┌─────────┐  ┌──────────┐  ┌────────┐  │     │
          │  │ Topbar   │   │  │ Spaces  │  │  Space   │  │ Auth   │  │     │
          │  │          │   │  │  List   │  │  Detail  │  │ Login  │  │     │
          │  └──────────┘   │  └─────────┘  └────┬─────┘  └────────┘  │     │
          │                 │               ┌────┴──────────────┐     │     │
          │                 │               │   Tabs             │    │     │
          │                 │               │ Fields│Forms│Records│   │     │
          │                 │               └───────────────────┘     │     │
          │                 └─────────────────────────────────────────┘     │
          │                                                                 │
          │  ┌───────────────────────────────────────────────────────────┐  │
          │  │                       Core Layer                          │  │
          │  │  Models · Services · Interceptors · Guards                │  │
          │  └───────────────────────────────────────────────────────────┘  │
          └─────────────────────────────────────────────────────────────────┘
                  │ HTTP + Bearer JWT                │ HTTP + Bearer JWT
                  ▼                                  ▼
            forms-registry (8003)           record-server (8084)
```

### Key Design Decisions

- **Angular 19 Standalone Components** — no NgModules anywhere. Every component declares its own imports.
- **Lazy loading** — all feature routes use `loadComponent` / `loadChildren` for code splitting.
- **Functional HTTP interceptor** — registered via `withInterceptors([authInterceptor])` in `app.config.ts`.
- **Reactive forms throughout** — all forms use `FormBuilder` + `FormGroup`. Dynamic record forms build their controls programmatically from the published form schema.
- **SCSS design tokens** — all colors, spacing, and radius values are CSS custom properties on `:root`, making theming straightforward.
- **API response envelope** — the forms-registry wraps responses in `ApiResponse<T> { data, success, error }`. The record-server returns unwrapped `PagedResponse<T>`.

---

## Project Structure

```
src/
├── app/
│   ├── app.component.ts          # Root component — renders <app-shell>
│   ├── app.config.ts             # ApplicationConfig — router, HTTP, animations
│   ├── app.routes.ts             # Root routes with auth guards
│   │
│   ├── core/
│   │   ├── models/
│   │   │   ├── models.ts         # All domain interfaces (Space, Field, Form, etc.)
│   │   │   └── record.models.ts  # FormRecord, RecordPage, RecordColumn
│   │   ├── services/
│   │   │   └── auth.service.ts   # Login, OAuth, token management, currentUser$
│   │   ├── interceptors/
│   │   │   └── auth.interceptor.ts  # Attaches Bearer token; handles 401
│   │   └── guards/
│   │       └── auth.guard.ts     # authGuard + guestGuard
│   │
│   ├── shell/
│   │   ├── shell.component.ts    # Layout wrapper — sidebar + topbar + router-outlet
│   │   ├── sidebar/              # Navigation, user info, logout
│   │   └── topbar/               # Breadcrumb from route data
│   │
│   └── features/
│       ├── auth/
│       │   ├── auth.routes.ts
│       │   ├── login/            # Split-panel login (email/pass + OAuth)
│       │   └── oauth-callback/   # Handles provider redirect + code exchange
│       │
│       └── spaces/
│           ├── spaces.routes.ts
│           ├── services/
│           │   ├── space.service.ts
│           │   ├── field-definition.service.ts
│           │   ├── form.service.ts
│           │   └── record.service.ts
│           │
│           ├── spaces-list/           # Dashboard — card/list view, stats, filters
│           ├── space-card/            # Individual space card component
│           ├── space-list-row/        # List-view row component
│           ├── create-space-dialog/   # MatDialog — icon + colour picker, form
│           │
│           ├── space-detail/          # Tabbed detail page
│           │   ├── space-detail.component.*
│           │   ├── fields-tab/        # Field definitions grid
│           │   ├── field-card/        # Individual field card
│           │   ├── create-field-dialog/  # Type picker + DB flag toggles
│           │   ├── forms-tab/         # Forms list + builder split view
│           │   └── form-builder/
│           │       ├── form-builder.component.*  # Canvas + field library
│           │       └── form-field-row/           # Expandable override panel
│           │
│           ├── records-tab/       # Published-form selector + records area
│           ├── record-list/       # Sortable, paginated dynamic table
│           └── record-form/       # Dynamic form renderer (create / edit)
│
├── environments/
│   └── environment.ts            # apiUrl + recordsUrl
│
├── index.html                    # Google Fonts + Material Icons CDN
├── main.ts                       # bootstrapApplication entry
└── styles.scss                   # Material theme + global design tokens
```

---

## Feature Modules

### Shell

**Path:** `src/app/shell/`

The persistent application frame rendered by `AppComponent`. It is not lazy-loaded — it wraps every authenticated route.

| Component          | Responsibility                                                                     |
| ------------------ | ---------------------------------------------------------------------------------- |
| `ShellComponent`   | Flex container: sidebar (fixed) + body (topbar + `<router-outlet>`)                |
| `SidebarComponent` | Logo, nav links, bottom settings/help links, user avatar with logout menu          |
| `TopbarComponent`  | Auto-builds breadcrumbs from `route.snapshot.data['breadcrumb']` up the route tree |

The sidebar currently shows a hardcoded user row (`AK / Arjun K.`). Once auth is integrated, this reads from `AuthService.currentUser$`.

---

### Spaces

**Route:** `/spaces`  
**Path:** `src/app/features/spaces/spaces-list/`

The landing page after login. Shows all spaces belonging to the tenant.

**Features:**

- **Stats row** — total spaces, active forms, total records, field definitions (derived from the spaces list response)
- **Grid / List view toggle** — persisted in component state; grid is 3-column responsive
- **Filter chips** — All / Active / Draft / Archived; client-side filter on the loaded data
- **Search** — debounced 250ms, client-side substring match on name and description
- **New Space dialog** — icon emoji picker (12 options), 8 accent colour swatches, name + description with validation

**Key component:** `SpacesListComponent`

```typescript
// Loads all spaces on init, filters client-side
loadSpaces() → SpaceService.getSpaces() → ApiResponse<PagedResponse<Space>>
```

**Sub-components:**

| Component                    | Input          | Output                             |
| ---------------------------- | -------------- | ---------------------------------- |
| `SpaceCardComponent`         | `space: Space` | `open: EventEmitter<Space>`        |
| `SpaceListRowComponent`      | `space: Space` | `open: EventEmitter<Space>`        |
| `CreateSpaceDialogComponent` | —              | `MatDialogRef` closes with `Space` |

---

### Space Detail

**Route:** `/spaces/:spaceId`  
**Path:** `src/app/features/spaces/space-detail/`

Loaded lazily via `loadComponent`. Fetches the space by `spaceId` from the route params, then renders a three-tab layout.

**Tabs:**

1. Fields
2. Forms
3. Records

**Topbar actions:**

- Back arrow → `/spaces`
- Activity button (stub)
- Settings button (stub — planned)

---

### Fields Tab

**Path:** `src/app/features/spaces/space-detail/fields-tab/`

Manages reusable field definitions scoped to the space.

**Features:**

- 3-column card grid (responsive to 2 and 1 column)
- Type filter chips (All, Text, Number, Date, Select, Email, Checkbox, File)
- Search with 250ms debounce
- **New Field dialog** — 8-type grid picker, column key (snake_case validated), display label, description, placeholder, and 4 boolean DB/validation flags

**Field Types & DB Mapping:**

| UI Type    | PostgreSQL Column | Notes                                |
| ---------- | ----------------- | ------------------------------------ |
| `TEXT`     | `VARCHAR(255)`    |                                      |
| `EMAIL`    | `VARCHAR(255)`    | Format validation                    |
| `NUMBER`   | `BIGINT`          | min/max validators                   |
| `DATE`     | `TIMESTAMPTZ`     |                                      |
| `SELECT`   | `VARCHAR(255)`    | Options stored in `uiConfig.options` |
| `CHECKBOX` | `BOOLEAN`         |                                      |
| `TEXTAREA` | `TEXT`            |                                      |
| `FILE`     | `VARCHAR(500)`    | Stores path/URL                      |

**Field card shows:**

- Type badge (colour-coded)
- Field name (display label) + column key (`DM Mono` font)
- Description (2-line clamp)
- Required / Unique / Indexed flags
- "Used in N forms" count

**Service:** `FieldDefinitionService`

```
GET  /api/v1/spaces/:spaceId/fields
POST /api/v1/spaces/:spaceId/fields
DEL  /api/v1/spaces/:spaceId/fields/:fieldId
```

---

### Forms Tab & Form Builder

**Path:** `src/app/features/spaces/space-detail/forms-tab/`  
**Path:** `src/app/features/spaces/space-detail/form-builder/`

Split-panel layout: forms list on the left, builder canvas on the right.

#### Forms List Panel

- Lists all forms for the space
- Inline "New Form" input (press Enter to create, Escape to cancel)
- Status badges: Draft / Published
- Clicking a form loads it into the builder canvas

#### Form Builder Canvas

- **Canvas topbar** — form name, status badge, Preview (stub) and Publish buttons
- **Field rows** — one row per field added to the form, sorted by `sortOrder`
- **Field Library panel** (right side) — lists all space field definitions; used fields show a green ✓ and are disabled

#### Form Field Row — Override Panel

Clicking any field row in the canvas expands an override panel:

| Override              | Type         | Behaviour                                    |
| --------------------- | ------------ | -------------------------------------------- |
| Label override        | Text input   | Replaces base field label for this form only |
| Placeholder override  | Text input   | Replaces base `uiConfig.placeholder`         |
| Required in this form | Slide toggle | Overrides `validationConfig.required`        |
| Read-only             | Slide toggle | Field renders as disabled in record form     |

Overrides auto-save with a 600ms debounce via `FormService.updateFormField()`.

#### Publishing

Clicking **Publish** calls `FormService.publishForm()` which triggers the backend to emit a `FormPublishedEvent`. The record-server consumes this event and creates or evolves the corresponding PostgreSQL table.

**Services:**

```
# FormService
GET    /api/v1/spaces/:spaceId/forms
POST   /api/v1/spaces/:spaceId/forms
POST   /api/v1/spaces/:spaceId/forms/:formId/publish
POST   /api/v1/spaces/:spaceId/forms/:formId/fields
PATCH  /api/v1/spaces/:spaceId/forms/:formId/fields/:formFieldId
DELETE /api/v1/spaces/:spaceId/forms/:formId/fields/:formFieldId
PUT    /api/v1/spaces/:spaceId/forms/:formId/fields/reorder
```

---

### Records Tab

**Path:** `src/app/features/spaces/records-tab/`  
**Path:** `src/app/features/spaces/record-list/`  
**Path:** `src/app/features/spaces/record-form/`

Only **published** forms appear here — draft forms have no backing table yet.

#### Record List

A fully dynamic sortable + paginated table whose columns are built at runtime from the form's field schema.

**Columns always present:** `id`, `createdAt`  
**Dynamic columns:** one per `FormFieldDefinition`, labelled with `labelOverride ?? fieldDefinition.label`

**Features:**

- Search with 300ms debounce (server-side)
- Column sort — clicking a sortable column header (indexed fields only) toggles asc/desc
- Page size: 20 rows; previous/next pagination
- Row hover reveals a ⋯ menu with Edit and Delete actions
- Export CSV button (stub — planned)
- Cell rendering by type: checkboxes show ✓/✗ icons; dates format to locale string; numbers use `DM Mono` font

**Service:** `RecordService` → `record-server`

```
GET    /spaces/:spaceId/forms/:formId/records   (paginated)
GET    /spaces/:spaceId/forms/:formId/records/:id
POST   /spaces/:spaceId/forms/:formId/records
PATCH  /spaces/:spaceId/forms/:formId/records/:id
DELETE /spaces/:spaceId/forms/:formId/records/:id
```

#### Dynamic Record Form

Builds an Angular `FormGroup` at runtime from `form.fields`. Each field's control type, validators, and disabled state are derived from the field definition and per-form overrides.

**Input rendering by type:**

| Field Type | HTML Element              | Validators Applied  |
| ---------- | ------------------------- | ------------------- |
| `TEXT`     | `<input type="text">`     | required, maxLength |
| `EMAIL`    | `<input type="email">`    | required, email     |
| `NUMBER`   | `<input type="number">`   | required, min, max  |
| `DATE`     | `<input type="date">`     | required            |
| `TEXTAREA` | `<textarea>`              | required, maxLength |
| `SELECT`   | `<select>`                | required            |
| `CHECKBOX` | `<input type="checkbox">` | required            |
| `FILE`     | Custom drop zone          | —                   |

- `requiredOverride` on `FormFieldDefinition` takes precedence over the base field's `validationConfig.required`
- `readOnly: true` disables the control but still includes it in `getRawValue()` for submission
- Validation errors display inline below each control
- Works for both **create** (new blank form) and **edit** (loads existing record data via `getRecord()` and patches the form)

---

## Core Layer

### Models

**File:** `src/app/core/models/models.ts`

```typescript
// Key interfaces
Space; // id, name, description, icon, accentColor, status, counts
CreateSpaceRequest; // name, description, icon, accentColor
FieldDefinition; // id, spaceId, name, label, type, nullable, unique, indexed, uiConfig, validationConfig
FieldUiConfig; // placeholder, helpText, width, options[]
FieldValidationConfig; // required, minLength, maxLength, min, max, pattern
SpaceForm; // id, spaceId, name, status, version, tableName, fields[]
FormFieldDefinition; // id, fieldDefinitionId, sortOrder, labelOverride, requiredOverride, readOnly, ...
PagedResponse<T>; // content[], totalElements, totalPages, page, size
ApiResponse<T>; // data, success, error, timestamp  ← forms-registry envelope
ApiError; // code, message
```

**File:** `src/app/core/models/record.models.ts`

```typescript
FormRecord; // id, tenantId, spaceId, formId, createdAt, updatedAt, data{}
CreateRecordRequest; // data{}
RecordPage; // content[], totalElements, totalPages, page, size
RecordColumn; // key, label, type, sortable  ← built at runtime from form.fields
```

---

### Services

All services are `providedIn: 'root'` (tree-shakeable singletons).

| Service                  | Communicates with      | Responsibility                                         |
| ------------------------ | ---------------------- | ------------------------------------------------------ |
| `SpaceService`           | `forms-registry`       | CRUD for spaces                                        |
| `FieldDefinitionService` | `forms-registry`       | CRUD for field definitions within a space              |
| `FormService`            | `forms-registry`       | CRUD for forms, form fields, publish                   |
| `RecordService`          | `record-server`        | CRUD for records (paginated, sortable)                 |
| `AuthService`            | `forms-registry /auth` | Login, OAuth initiation, token storage, `currentUser$` |

#### AuthService Detail

```typescript
// Public API
login(payload: LoginRequest): Observable<AuthResponse>
initiateOAuth(provider: 'google' | 'github'): void    // redirects browser
handleOAuthCallback(provider, code): Observable<AuthResponse>
logout(): void                                          // clears storage, navigates to /auth/login
getToken(): string | null
currentUser$: Observable<AuthUser | null>
userInitials: string                                    // e.g. "AK" from "Arjun Kumar"
isLoggedIn: boolean
```

Tokens are persisted to `localStorage` under keys `ff_access_token`, `ff_refresh_token`, `ff_user`.

---

### Interceptors

**File:** `src/app/core/interceptors/auth.interceptor.ts`

A **functional interceptor** registered via `withInterceptors([authInterceptor])` in `app.config.ts`.

- Reads the access token from `localStorage`
- Clones every outgoing request and sets `Authorization: Bearer <token>`
- On `401` response, calls `AuthService.logout()` and redirects to `/auth/login`

> **Current state:** The project uses a hardcoded JWT in `app.config.ts` for development. Replace this with the `AuthService`-driven interceptor once the auth backend endpoints are ready.

---

### Guards

**File:** `src/app/core/guards/auth.guard.ts`

| Guard        | Applied to   | Behaviour                                       |
| ------------ | ------------ | ----------------------------------------------- |
| `authGuard`  | `/spaces/**` | Redirects to `/auth/login` if not authenticated |
| `guestGuard` | `/auth/**`   | Redirects to `/spaces` if already authenticated |

---

## Design System

All global styles live in `src/styles.scss`.

### CSS Custom Properties (Design Tokens)

```scss
// Backgrounds
--ff-bg           // Page background   #fafaf9
--ff-surface      // Cards, panels     #ffffff
--ff-border       // Default border    #e5e4e0
--ff-border-hover // Hover border      #c7c6c2

// Text
--ff-text-primary    // #111110
--ff-text-secondary  // #6b6a66
--ff-text-tertiary   // #a3a29e

// Accent (Indigo)
--ff-accent        // #4338ca
--ff-accent-light  // #ede9fe
--ff-accent-ring   // #a5b4fc  (focus rings)

// Field type colours (per type: -bg and -fg)
--ft-text-bg / --ft-text-fg
--ft-email-bg / --ft-email-fg
// ... etc for NUMBER, DATE, SELECT, CHECKBOX, TEXTAREA, FILE

// Status badge colours
--badge-active-bg / --badge-active-fg
--badge-draft-bg  / --badge-draft-fg
--badge-published-bg / --badge-published-fg

// Layout
--sidebar-width    // 220px
--topbar-height    // 52px

// Border radius
--r-sm  // 6px
--r-md  // 8px
--r-lg  // 10px
--r-xl  // 12px
```

### Global Utility Classes

```scss
.ff-badge            // Status badge — add .active / .draft / .archived / .published
.ff-type-badge       // Field type badge — add .TEXT / .EMAIL / .NUMBER etc.
.ff-btn              // Button base — add .primary / .outline / .ghost / .sm
.ff-input            // Text input
.ff-label            // Form label (uppercase, small)
.ff-divider          // Horizontal rule
```

### Typography

| Font                      | Usage                           |
| ------------------------- | ------------------------------- |
| `DM Sans` (400, 500, 600) | All UI text                     |
| `DM Mono` (400, 500)      | Column keys, IDs, numeric cells |

Loaded via Google Fonts CDN in `index.html`.

### Angular Material Theme

Custom indigo-based `m2` theme defined directly in `styles.scss` using `mat.m2-define-palette` / `mat.m2-define-light-theme`. Density set to `-1` for a more compact feel. All Material component tokens are overridden via CSS variables where needed (dialog border-radius, menu shadows, tab label font).

---

## Backend Integration

### forms-registry API

Base URL: `http://localhost:8003/dev-form-registry/api/v1`

All responses follow the envelope: `{ data: T, success: boolean, error: { code, message }, timestamp }`.

```
# Spaces
GET    /spaces
POST   /spaces
GET    /spaces/:id
PATCH  /spaces/:id
DELETE /spaces/:id

# Field Definitions
GET    /spaces/:spaceId/fields
POST   /spaces/:spaceId/fields
PATCH  /spaces/:spaceId/fields/:fieldId
DELETE /spaces/:spaceId/fields/:fieldId

# Forms
GET    /spaces/:spaceId/forms
POST   /spaces/:spaceId/forms
GET    /spaces/:spaceId/forms/:formId
PATCH  /spaces/:spaceId/forms/:formId
POST   /spaces/:spaceId/forms/:formId/publish

# Form Fields (field → form mapping)
POST   /spaces/:spaceId/forms/:formId/fields
PATCH  /spaces/:spaceId/forms/:formId/fields/:formFieldId
DELETE /spaces/:spaceId/forms/:formId/fields/:formFieldId
PUT    /spaces/:spaceId/forms/:formId/fields/reorder

# Auth
POST   /auth/login
GET    /auth/oauth/google?redirect_uri=
GET    /auth/oauth/github?redirect_uri=
POST   /auth/oauth/google/callback
POST   /auth/oauth/github/callback
```

### record-server API

Base URL: `http://localhost:8084/dev-record-server`

Responses are **not** wrapped in an envelope — returns `RecordPage` / `FormRecord` directly.

```
GET    /spaces/:spaceId/forms/:formId/records   ?page&size&sort&direction&search
GET    /spaces/:spaceId/forms/:formId/records/:id
POST   /spaces/:spaceId/forms/:formId/records
PATCH  /spaces/:spaceId/forms/:formId/records/:id
DELETE /spaces/:spaceId/forms/:formId/records/:id
```

### Publishing Flow

```
User clicks "Publish" in Form Builder
         │
         ▼
FormService.publishForm(spaceId, formId)
  POST /spaces/:spaceId/forms/:formId/publish
         │
         ▼
forms-registry gathers all FormFieldDefinitions
  → merges base FieldDefinition + overrides
  → builds schema snapshot { tableName, fields[] }
  → emits FormPublishedEvent (RabbitMQ / Kafka)
         │
         ▼
record-server consumes FormPublishedEvent
  → SchemaComparator compares target vs DB metadata
  → SchemaPlan determines required DDL operations
  → SchemaExecutor runs DDL via jOOQ
  → Table is created/evolved (idempotent)
         │
         ▼
Records tab becomes active for this form
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm 10+
- Angular CLI 19: `npm install -g @angular/cli`

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/formix-ui.git
cd formix-ui

# Install dependencies
npm install

# Start the dev server
npm start
# → http://localhost:4200
```

### Build

```bash
# Development build with watch
npm run watch

# Production build
npm run build
# Output → dist/formix-ui/
```

---

## Environment Configuration

**File:** `src/environments/environment.ts`

```typescript
export const environment = {
  production: false,
  apiUrl: "http://localhost:8003/dev-form-registry", // forms-registry service
  recordsUrl: "http://localhost:8084/dev-record-server", // record-server service
};
```

> **Auth token:** During development, a hardcoded JWT is injected in `app.config.ts`. Replace the inline interceptor with the `AuthService`-driven `auth.interceptor.ts` once the auth backend is ready.

---

## Roadmap

### In Progress

- [ ] Auth integration — login page (email/password + Google/GitHub OAuth)
- [ ] Auth guard enforcement on all protected routes
- [ ] Sidebar user info from `AuthService.currentUser$`

### Planned

- [ ] **Settings page**
  - Profile — update name, email, password
  - Tenant — view tenant details, manage users
  - Roles & Permissions — create roles, assign privileges
  - OAuth connections
- [ ] Record list CSV export
- [ ] Record list column visibility toggle
- [ ] Form preview mode (renders the form as end-users would see it)
- [ ] Activity log per space
- [ ] Dark mode (tokens already structured for it)
- [ ] Space-level access control

---

## Contributing

1. Branch from `main` — `git checkout -b feature/your-feature`
2. Follow the existing component pattern — standalone, `@Input()`/`@Output()`, service injected in constructor
3. Use existing design tokens — do not hardcode colours or spacing
4. Run `ng build` before submitting a PR to catch type errors

---

## License

MIT
