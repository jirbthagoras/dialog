# Product Requirements Document (PRD): Personal Log & MDX Blog Platform

> **Document Purpose:** Single source of truth for AI-assisted implementation. Defines architecture, data schema, runtime MDX pipeline, local media storage, authoring workflows, and API contracts for a lightweight, self-hosted personal Log + Blog web application.

---

## 1. Product Overview

### 1.1 Vision & Core Concept

A minimalist, ultra-lightweight, self-hosted personal publishing platform merging two distinct publishing modes into one unified chronological stream:

1. **Log Mode (Micro-posts):** A frictionless, zero-ceremony composer to post quick thoughts, random rants, status updates, code snippets, or screenshots with a single click—no title, slug, or frontmatter required.
2. **Blog Mode (Long-form Articles):** Structured, serious writing authored in **MDX** supporting custom interactive components, syntax-highlighted code blocks, and embedded media. Supports **two authoring paths**:
   * **In-App MDX Editor:** Write directly inside a split-pane editor with live preview.
   * **`.mdx` File Upload + Starter Template:** Write locally in your preferred editor (e.g., Neovim/VS Code) using a downloadable `.mdx` template with YAML frontmatter, then upload the file directly to publish or save as draft.

### 1.2 Core Constraints & Design Principles

* **Zero External Cloud Dependencies:** No S3, MinIO, Supabase, Cloudinary, or external databases. All state lives on local disk (`/data`).
* **Low Resource Footprint:** Must idle under **150 MB RAM** and operate safely within a **256 MB container memory limit**.
* **Instant Publishing (No Static Rebuilds):** Content is stored in SQLite and rendered via Astro SSR (`output: 'server'`). Creating, editing, or deleting a post reflects immediately without rebuilding the application.
* **Compile-on-Write, Execute-on-Read:** Expensive MDX compilation and Shiki syntax highlighting occur **only** during `POST`/`PUT` mutations. Compiled output is cached in SQLite for near-instant `GET` requests.
* **Stealth Single-Admin Access:** There is only one user (the admin). No "Login" button or link is ever rendered in the public UI; the login page is accessed solely by navigating directly to `/admin/login` (or any `/admin/*` URL).

---

## 2. Tech Stack Specification

| Layer | Technology | Strict Implementation Notes |
| :--- | :--- | :--- |
| **Framework** | **Astro** (`output: 'server'`) | Use `@astrojs/node` adapter (`mode: 'standalone'`). Do not use static site generation (`output: 'static'`). |
| **UI Islands** | **React** (`@astrojs/react`) | Used strictly for interactive client islands (Log/Blog composers, `.mdx` uploader, live preview, interactive MDX embeds). Keep public reader pages zero-JS by default. |
| **Database** | **SQLite** (`better-sqlite3`) | Enable `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;` on startup. |
| **ORM** | **Drizzle ORM** (`drizzle-orm` + `drizzle-kit`) | Do **not** use Prisma (avoids query-engine sidecar RAM overhead). |
| **MDX Compiler** | `@mdx-js/mdx` | Use `compile()` on write (`POST`/`PUT`) and `run()` on read (`GET`). |
| **Frontmatter Parser** | `gray-matter` | Parses YAML frontmatter (`title`, `slug`, `summary`, `tags`, `status`) from uploaded `.mdx` files. |
| **MDX Plugins** | `remark-gfm`, `rehype-pretty-code` (`shiki`), `rehype-slug` | Run during the write-time compilation step only. |
| **Media Processing** | `sharp` | Set `sharp.concurrency(1)` globally to prevent parallel image processing memory spikes. |
| **Styling** | **Tailwind CSS** + `@tailwindcss/typography` | Use `prose` classes for rendered MDX output. |
| **Auth** | Single-Admin Session Cookie | Password hash verified against `ADMIN_PASSWORD_HASH` env var; signed HTTP-only cookie (`jose` or `oslo`). |

---

## 3. Directory & File Architecture

```
/
├── data/                         # Persistent storage directory (gitignored)
│   ├── app.db                    # SQLite database file (+ -wal / -shm)
│   └── uploads/                  # Local media storage (YYYY/MM/<uuid>.webp)
├── drizzle/                      # Generated SQLite migration files
├── src/
│   ├── db/
│   │   ├── index.ts              # Singleton better-sqlite3 + Drizzle client
│   │   └── schema.ts             # Drizzle table definitions & TypeScript types
│   ├── lib/
│   │   ├── auth.ts               # Password verification, in-memory rate limiter & session cookie helpers
│   │   ├── mdx-compiler.ts       # Write-time MDX -> JS string compiler (with Shiki)
│   │   ├── mdx-runner.ts         # Read-time compiled JS -> Component evaluator
│   │   ├── mdx-template.ts       # Canonical starter `.mdx` template string + frontmatter validator
│   │   └── storage.ts            # Local filesystem save/delete helpers for uploads
│   ├── components/
│   │   ├── layout/
│   │   │   └── BaseLayout.astro  # Minimal semantic shell, theme toggle, RSS link (NO login button)
│   │   ├── feed/
│   │   │   ├── StreamItem.astro  # Polymorphic card rendering either a Log or Blog preview
│   │   │   └── TagFilter.astro   # Filter pills for All / Logs / Blogs / #tags
│   │   ├── editor/
│   │   │   ├── ComposerShell.tsx # Mode switcher: [Log Mode] vs [Blog Mode]
│   │   │   ├── LogComposer.tsx   # Frictionless quick-post textarea + instant image paste
│   │   │   ├── BlogEditor.tsx    # Dual-tab Blog composer: [Write in Editor] vs [Upload .mdx]
│   │   │   ├── MdxUploader.tsx   # .mdx drag-and-drop parser, frontmatter preview, template download
│   │   │   └── MediaPicker.tsx   # Drag-and-drop / clipboard paste uploader + gallery
│   │   └── mdx/                  # Whitelisted components available inside MDX posts
│   │       ├── index.ts          # Component map passed to MDX runtime
│   │       ├── Callout.tsx       # Info/Warning/Tip alert box
│   │       └── ImageFigure.tsx   # Responsive image wrapper with optional caption
│   ├── middleware.ts             # Protects `/admin/*` and mutating `/api/*` routes
│   └── pages/
│       ├── index.astro           # Unified chronological stream (Logs + Blogs)
│       ├── logs.astro            # Filtered stream: Logs only
│       ├── blog/
│       │   ├── index.astro       # Filtered stream: Blogs only
│       │   └── [slug].astro      # Full Blog post view
│       ├── log/
│       │   └── [id].astro        # Single Log permalink view
│       ├── admin/
│       │   ├── login.astro       # Minimalist single-password login page (no public links pointing here)
│       │   ├── index.astro       # Dashboard (drafts, published posts, media manager)
│       │   ├── new.astro         # Create new Log or Blog (`?mode=log` or `?mode=blog`)
│       │   └── edit/[id].astro   # Edit existing Log or Blog
│       ├── uploads/
│       │   └── [...path].ts      # GET handler streaming files from `/data/uploads`
│       ├── rss.xml.ts            # Combined RSS feed for Blogs and public Logs
│       └── api/
│           ├── auth/
│           │   ├── login.ts      # POST: validate password, set HTTP-only cookie
│           │   └── logout.ts     # POST: clear session cookie
│           ├── posts/
│           │   ├── index.ts      # GET (list), POST (create + compile MDX)
│           │   ├── import.ts     # POST: parse uploaded `.mdx` file + frontmatter -> create/update Blog
│           │   └── [id].ts       # GET, PUT (update + recompile MDX), DELETE
│           ├── template.ts       # GET: download starter `blog-template.mdx` file
│           ├── preview.ts        # POST: compile raw MDX snippet for live editor preview
│           └── upload.ts         # POST: process multipart image via sharp -> `/data/uploads`
├── astro.config.mjs
├── drizzle.config.ts
├── package.json
└── .env.example
```

---

## 4. Database Schema (`src/db/schema.ts`)

### 4.1 `posts` Table

Unified table storing both short Logs and full Blog posts.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `text` | PRIMARY KEY | Short URL-safe nanoid (e.g., 10 chars) used for Log permalinks and internal IDs. |
| `kind` | `text` | NOT NULL, `'log' \| 'blog'` | Distinguishes micro-logs from full blog articles. |
| `slug` | `text` | UNIQUE, NULLABLE | Required & unique for `'blog'`; nullable for `'log'`. |
| `title` | `text` | NULLABLE | Required for `'blog'`; optional for `'log'`. |
| `summary` | `text` | NULLABLE | Short excerpt for blog cards, meta tags, and RSS. |
| `rawMdx` | `text` | NOT NULL | Original authored MDX source string (body without frontmatter). |
| `compiledCode` | `text` | NOT NULL | Pre-compiled JavaScript function body produced by `@mdx-js/mdx`. |
| `status` | `text` | NOT NULL, `'draft' \| 'published'` | Controls public visibility. Default: `'published'` for logs, `'draft'` for blogs. |
| `tags` | `text` | NOT NULL, default `'[]'` | JSON-serialized array of lowercase tag strings (e.g., `["homelab","astro"]`). |
| `createdAt` | `integer` | NOT NULL | Unix timestamp (ms). |
| `updatedAt` | `integer` | NOT NULL | Unix timestamp (ms). |

**Indexes:**

* `idx_posts_status_created` on `(status, createdAt DESC)`
* `idx_posts_kind_status` on `(kind, status, createdAt DESC)`
* `idx_posts_slug` on `(slug)`

### 4.2 `media` Table

Tracks uploaded files for cleanup and media library browsing.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `text` | PRIMARY KEY | UUID / nanoid. |
| `filename` | `text` | NOT NULL | Stored filename (e.g., `a1b2c3d4.webp`). |
| `relativePath` | `text` | NOT NULL, UNIQUE | Relative path inside `/data/uploads` (e.g., `2026/12/a1b2c3d4.webp`). |
| `mimeType` | `text` | NOT NULL | Output MIME type (default `image/webp`). |
| `sizeBytes` | `integer` | NOT NULL | Final processed file size in bytes. |
| `width` | `integer` | NULLABLE | Final pixel width. |
| `height` | `integer` | NULLABLE | Final pixel height. |
| `altText` | `text` | NULLABLE | Default alt description. |
| `createdAt` | `integer` | NOT NULL | Unix timestamp (ms). |

---

## 5. Core Functional Specifications

### 5.1 Authoring Modes (`ComposerShell.tsx`)

The admin creation interface (`/admin/new`) exposes a top-level mode toggle between **Log Mode** and **Blog Mode** (also accessible directly via `/admin/new?mode=log` or `/admin/new?mode=blog`, and via a quick-post bar at the top of `/admin`).

#### A. Log Mode (`LogComposer.tsx`)

Designed for zero-friction micro-posting ("say some bs" and hit send):

* **Minimal UI:** Single auto-expanding Markdown/MDX textarea, optional compact tag chips input, and an optional collapsed "Add title" toggle.
* **Instant Publish:** Defaults to `status: 'published'` with a single **Post Log** button (`Ctrl+Enter` / `Cmd+Enter` shortcut). No slug or summary fields are shown.
* **Inline Media:** Paste (`Ctrl+V`) or drag-and-drop images directly into the box to upload and embed immediately.

#### B. Blog Mode (`BlogEditor.tsx`)

Designed for structured, long-form articles, featuring a **2-tab authoring switcher**:

1. **Sub-Mode 1: Write Manually (In-App Editor)**
   * Metadata header fields: `Title` (required), `Slug` (auto-slugified from title, editable), `Summary` (optional), `Tags`, and `Status` (`Draft` / `Published`).
   * Split-pane MDX editor with a live compiled preview pane (debounced calls to `POST /api/preview`), media picker button, and `localStorage` auto-save draft recovery.
2. **Sub-Mode 2: Upload `.mdx` File (`MdxUploader.tsx`)**
   * **Starter Template Download:** Prominent **"Download `.mdx` Template"** button (`GET /api/template`) that downloads a ready-to-edit `blog-template.mdx` file containing valid YAML frontmatter and example MDX component usage (`<Callout>`, `<ImageFigure>`, fenced code blocks).
   * **File Dropzone:** Accepts `.mdx` (or `.md`) files up to `2 MB`.
   * **Frontmatter Extraction & Validation:** Parses YAML frontmatter via `gray-matter`:
     * `title` (string, required — falls back to filename if omitted)
     * `slug` (string, optional — auto-generated from `title` if omitted)
     * `summary` (string, optional)
     * `tags` (string array, optional)
     * `status` (`'draft' | 'published'`, optional — defaults to `'draft'`)
   * **Pre-Publish Review:** Displays extracted metadata fields (editable before saving), runs MDX compilation check immediately, and lets the user either **Publish Now**, **Save as Draft**, or **Open in In-App Editor** to tweak further.

#### Canonical `.mdx` Starter Template (`src/lib/mdx-template.ts`)

```
---
title: "Your Blog Post Title"
slug: "your-blog-post-slug"
summary: "A concise one- or two-sentence summary for the feed card and RSS."
tags: ["homelab", "notes"]
status: "draft"
---

Write your introduction here using standard Markdown or MDX components.

## Section Heading

You can use built-in components like `<Callout>`:

<Callout title="Note" type="info">
  All custom components are pre-registered in the MDX runtime.
</Callout>

### Code Example

~~~ts
export function greet(name: string): string {
  return `Hello, ${name}!`;
}
~~~

### Images

Upload images via the Media Manager and paste their `/uploads/...` path:

<ImageFigure alt="Architecture diagram" caption="Homelab container layout" src="/uploads/2026/12/example.webp"/>
```

### 5.2 MDX Compilation & Execution Pipeline

1. **Write-Time Compilation (`src/lib/mdx-compiler.ts`):**
   * Triggered on `POST /api/posts`, `POST /api/posts/import`, `PUT /api/posts/[id]`, and `POST /api/preview`.
   * Strips YAML frontmatter first (via `gray-matter`) so frontmatter never leaks into rendered HTML.
   * Uses `@mdx-js/mdx` `compile(bodyMdx, { outputFormat: 'function-body', remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug, [rehypePrettyCode, { theme: 'github-dark-dimmed' }]] })`.
   * If MDX syntax is invalid, catch the compiler error and return HTTP `400` with the exact line/column error message so the editor or uploader displays inline feedback without crashing.
2. **Read-Time Evaluation (`src/lib/mdx-runner.ts`):**
   * Triggered on SSR page loads (`[slug].astro`, `[id].astro`, `index.astro`).
   * Executes `await run(compiledCode, { ...runtime, baseUrl: import.meta.url })` and renders the resulting `<MDXContent components={mdxComponents} />`.
   * **Zero Shiki or AST parsing occurs during `GET` requests.**

### 5.3 Media Upload & Serving Pipeline

1. **Upload Endpoint (`POST /api/upload`):**

   * Accepts `multipart/form-data` with field `file` (and optional `alt`).

   * Validates MIME type (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`) and enforces max upload size (`15 MB`).

   * Processes image via `sharp` (`sharp.concurrency(1)`):

     * Calls `.rotate()` to respect EXIF orientation.
     * Resizes if width > `1920px` (`{ width: 1920, withoutEnlargement: true }`).
     * Converts animated GIFs with `{ animated: true }` or static images to `.webp` (`quality: 82`).

   * Writes file to `/data/uploads/YYYY/MM/<nanoid>.webp`.

   * Inserts record into `media` table and returns HTTP `201` with JSON payload:

     ```
     {
       "id": "m_9x8y7z",
       "url": "/uploads/2026/12/m_9x8y7z.webp",
       "markdown": "![alt text](/uploads/2026/12/m_9x8y7z.webp)",
       "width": 1600,
       "height": 900
     }
     ```

2. **Static File Route (`GET /uploads/[...path].ts`):**

   * Resolves requested path safely against `/data/uploads` (must prevent directory traversal `..` attacks).
   * Streams file from disk with `Content-Type: image/webp` and `Cache-Control: public, max-age=31536000, immutable`.

### 5.4 Public Reader Views

* **Zero Admin Affordances for Visitors:** Public navigation headers and footers must **never** render "Login", "Sign In", or "Admin" links. Only when an active admin session cookie is already present may subtle contextual controls (e.g., an "Edit" link or floating "+ New" shortcut) render for the logged-in admin.
* **Unified Stream (`/`):** Displays a reverse-chronological feed mixing full Log entries (rendered inline in full) and Blog post cards (showing title, date, reading time, tags, and summary).
* **Tag & Kind Filtering:** Query param or route-based filtering (`/?kind=log`, `/?kind=blog`, `/?tag=homelab`, `/logs`, `/blog`).
* **Blog Detail (`/blog/[slug]`):** Full typography layout, table of contents (generated from headings), reading time estimate, and rendered MDX components.
* **Log Permalink (`/log/[id]`):** Focused single-card view for sharing individual micro-logs.
* **RSS Feed (`/rss.xml`):** Valid RSS 2.0 feed including published Blogs and Logs.

---

## 6. Security & Stealth Single-Admin Authentication

* **Single-Admin Model (No User Accounts):**
  * There is no `users` table, no username field, and no registration flow.
  * Login requires **only a single password input** verified against `ADMIN_PASSWORD_HASH`.
* **Hidden Entry Point (`/admin/login`):**
  * Zero public pages link to `/admin/login` or `/admin`.
  * Include `<meta name="robots" content="noindex, nofollow" />` on `/admin/login` and all `/admin/*` pages, and disallow `/admin` in `robots.txt`.
  * If an already-authenticated admin visits `/admin/login`, immediately redirect to `/admin`.
* **Simple Rate Limiting:**
  * Track failed `POST /api/auth/login` attempts in memory by client IP (e.g., max 5 failed attempts per 15 minutes -> return HTTP `429 Too Many Requests`) to block automated password guessing without extra dependencies.
* **Environment Variables (`.env`):**
  * `ADMIN_PASSWORD_HASH`: Argon2id or bcrypt hash of the sole admin password.
  * `SESSION_SECRET`: 32+ character random hex string used to sign session tokens.
  * `DATA_DIR`: Defaults to `./data`.
* **Middleware (`src/middleware.ts`):**
  * All `/admin/*` routes (except `/admin/login`) redirect unauthenticated visitors to `/admin/login`.
  * All `POST`, `PUT`, `DELETE` requests to `/api/*` (except `/api/auth/login`) return HTTP `401 Unauthorized` without a valid signed HTTP-only session cookie (`HttpOnly; SameSite=Lax; Path=/`).
  * All public `GET` routes remain completely open and cacheable.

---

## 7. API Contract Summary

| Method | Endpoint | Auth | Payload / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public (Rate-limited) | `{ password: string }` | `200 OK` + `Set-Cookie` / `401` / `429` |
| `POST` | `/api/auth/logout` | Admin | None | `200 OK` + clears cookie |
| `GET` | `/api/posts` | Public | `?kind=&tag=&limit=&cursor=` | `200 OK` `{ items: Post[], nextCursor }` |
| `POST` | `/api/posts` | Admin | `{ kind, title?, slug?, summary?, rawMdx, tags, status }` | `201 Created` `{ post: Post }` / `400` MDX error |
| `POST` | `/api/posts/import` | Admin | `multipart/form-data` (`file`: `.mdx`) or `{ rawFileContent, overrideStatus? }` | `201 Created` `{ post: Post }` / `400` Frontmatter or MDX error |
| `PUT` | `/api/posts/[id]` | Admin | Partial post fields + `rawMdx` | `200 OK` `{ post: Post }` / `400` MDX error |
| `DELETE` | `/api/posts/[id]` | Admin | None | `204 No Content` |
| `GET` | `/api/template` | Admin | None | `200 OK` (`Content-Disposition: attachment; filename="blog-template.mdx"`) |
| `POST` | `/api/preview` | Admin | `{ rawMdx: string }` | `200 OK` `{ compiledCode: string }` / `400` |
| `POST` | `/api/upload` | Admin | `multipart/form-data` (`file`, `alt?`) | `201 Created` `{ id, url, markdown, width, height }` |
| `GET` | `/uploads/[...path]` | Public | URL path | Binary image stream (`image/webp`) |

---

## 8. Implementation Milestones (For AI Execution)

1. **Phase 1 — Foundation & Database:** Initialize Astro (`output: 'server'`, Node adapter, React, Tailwind + Typography). Configure `better-sqlite3` with WAL mode, Drizzle schema (`posts`, `media`), and local `/data` directory initialization on boot.
2. **Phase 2 — MDX Engine, Template & Storage:** Implement `mdx-compiler.ts`, `mdx-runner.ts`, `mdx-template.ts` (`gray-matter` frontmatter parsing + `GET /api/template`), custom MDX components (`Callout`, `ImageFigure`), `POST /api/upload` with `sharp.concurrency(1)`, and `GET /uploads/[...path].ts` with path-traversal protection.
3. **Phase 3 — Stealth Single-Admin Auth & CRUD / Import API:** Implement password-only login with in-memory IP rate limiting, HTTP-only session cookie (`middleware.ts`, `/api/auth/*`), `/api/posts` CRUD endpoints, and `/api/posts/import` for `.mdx` file ingestion.
4. **Phase 4 — Public Reader UI:** Build `BaseLayout.astro` (strictly zero login buttons for visitors; conditional edit/new affordances only when admin cookie is active), unified stream (`/`), filtered views (`/logs`, `/blog`), detail pages (`/blog/[slug]`, `/log/[id]`), and `/rss.xml.ts`.
5. **Phase 5 — Dual-Mode Admin Composer UI:** Build `/admin/login` (single password box, `noindex`), `/admin` dashboard, `ComposerShell.tsx` (`LogComposer.tsx` for quick micro-posts + `BlogEditor.tsx` with both manual split-pane editor and `.mdx` file uploader + template download).