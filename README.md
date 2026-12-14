# dialog

A minimalist, ultra-lightweight, self-hosted personal publishing platform merging:

- **Log Mode** — frictionless micro-posts (one click, no title/slug/frontmatter)
- **Blog Mode** — long-form MDX essays with custom components + Shiki highlighting

See [`personal-log-mdx-blog-platform-prd.md`](./personal-log-mdx-blog-platform-prd.md) for the full spec.

## Stack

| Layer | Tech |
| :--- | :--- |
| Framework | Astro (`output: 'server'`) + `@astrojs/node` (`standalone`) |
| UI islands | React (`@astrojs/react`) — public pages are zero-JS by default |
| DB | SQLite via `better-sqlite3` (WAL) + Drizzle ORM |
| MDX | `@mdx-js/mdx` compile-on-write / run-on-read |
| Highlighting | `rehype-pretty-code` (Shiki, `github-dark-dimmed`) |
| Media | `sharp` (`concurrency(1)`) → WebP under `data/uploads/` |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) + `@tailwindcss/typography` |

## Design system

Tokens extracted from the Stitch project *Minimalist Editorial Journal* ("The Daily Mind") and encoded in `src/styles/global.css` (`@theme`):

- **Colors:** crimson primary `#851122`, warm gray surfaces, full light+dark palettes (`.dark` on `<html>`)
- **Fonts:** Oswald (display/headline) · Geist (body) · Roboto Mono (mono/label)
- **Layout:** hairline rules (`rule`, `rule-thick` utilities), broadsheet masthead

## Getting started

```bash
cp .env.example .env      # fill in ADMIN_PASSWORD_HASH + SESSION_SECRET
pnpm install
pnpm db:generate          # regenerate drizzle/ migrations when schema changes
pnpm dev                  # boot — migrations auto-apply, data/ auto-created
pnpm build && pnpm start  # production (standalone node server)
```

Data lives in `data/` (gitignored): `app.db` + `uploads/`.

## Docker deployment

The app ships as a lightweight multi-stage Alpine image (~370 MB, 256 MB RAM cap):

```bash
# On the server: create the runtime env file (gitignored).
cp .env.example dialog.env    # ADMIN_PASSWORD_HASH, SESSION_SECRET

# Recommended: bring the stack up via the helper (avoids Compose warnings).
./scripts/up.sh --build

# ...or run Compose directly — the helper is just a thin wrapper around:
#   docker compose --env-file /dev/null up -d
```

- Listens on `127.0.0.1:6767` (bound to localhost only — put your tunnel in front)
- State (SQLite DB + uploads) lives in the named volume `dialog-data`, mounted at `/data`
- **Two env files, one purpose each:**
  - `.env` — local `pnpm dev` / `pnpm start` only
  - `dialog.env` — what the container reads (bind-mounted as `/app/.env`)
- **Why the `scripts/up.sh` helper?** An argon2 hash contains literal `$` segments (`$argon2id$v=19$...`). Compose auto-loads `./.env` for variable substitution and treats each `$segment` as an unset variable, printing a dozen `WARN[0000] The "argon2id" variable is not set` lines. `scripts/up.sh` passes `--env-file <empty>` to Compose, which suppresses the `.env` auto-load entirely; the container still gets the real hash from its `dialog.env` mount. On a Docker-only server you can also just not create `.env` — same result.
- Container paths (`DATA_DIR=/data`, `PORT`, `HOST`, `COOKIE_SECURE`) are fixed in `docker-compose.yml` so data always lands in the mounted volume — never the ephemeral image fs
- The entrypoint chowns `/data` to the unprivileged `node` user, then drops privileges
- Healthcheck: in-process `fetch('/')` via Node (no curl in the image)
- Migrations auto-apply on boot

### Behind Cloudflare Tunnel

Point `cloudflared` at `http://localhost:6767`. Two things matter:

1. **Set `COOKIE_SECURE=true`** in `.env` (or rely on the tunnel's `X-Forwarded-Proto: https`, which the app auto-detects). The session cookie then carries `Secure` even though the container itself sees plain HTTP.
2. Astro's built-in `checkOrigin` CSRF guard is disabled (`astro.config.mjs`) — behind a TLS-terminating proxy it rejects legitimate form POSTs because `Origin` (public HTTPS) ≠ `Host` (internal HTTP). CSRF is instead covered by the session cookie being `SameSite=Lax`: cross-site POSTs cannot carry the admin session, and every mutating `/api/*` route requires it.

### Generating the admin password hash

```bash
node -e "import('@node-rs/argon2').then(m=>m.hash('your-password')).then(console.log)"
```

### Backups

SQLite runs in WAL mode — don't just `cp` the DB file. Use the online backup:

```bash
docker exec dialog node -e "const s=require('better-sqlite3')('/data/dialog.db',{readonly:true}); s.backup('/data/backup.db').then(()=>console.log('done'))"
```

(Hot-backup API; safe while the server is running.) Or stop the container and copy `/data/` wholesale.

## Phase status

- [x] **Phase 1** — Foundation & database (Astro SSR, Tailwind v4, Drizzle schema + migrations, boot smoke test)
- [x] **Phase 2** — MDX engine, template, media pipeline (compile-on-write/run-on-read, Callout + ImageFigure, sharp→WebP uploads, traversal-safe serving)
- [x] **Phase 3** — Stealth single-admin auth + posts CRUD / `.mdx` import API (argon2/bcrypt, JWT cookie, rate limiting, middleware guards, cursor pagination)
- [x] **Phase 4** — Public reader UI (broadsheet masthead + theme toggle, unified stream, /logs, /blog, essay detail w/ TOC, log permalinks, RSS 2.0, 404, stealth-preserving admin affordances)
- [x] **Phase 5** — Admin composer UI (Editorial Desk dashboard, dual-mode Log/Blog composer with live compiled preview, .mdx upload/import, media library, stealth login restyle)
