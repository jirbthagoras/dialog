#!/bin/sh
# Bring up the dialog stack without Compose's ./.env auto-substitution
# warnings (an argon2 hash contains literal `$` segments that Compose would
# otherwise treat as unset variables).
#
# Usage:  ./scripts/up.sh [--build]
set -eu
cd "$(dirname "$0")/.."

if [ ! -f dialog.env ]; then
  echo "error: dialog.env not found. Copy .env.example to dialog.env and fill it in." >&2
  exit 1
fi

# Point Compose's substitution env at a file that has no `$` in it, so it
# never parses the hash. The container still reads dialog.env via its mount.
SUBST_ENV="$(mktemp)"
trap 'rm -f "$SUBST_ENV"' EXIT
printf '# intentional no-op substitution env; app reads dialog.env\n' > "$SUBST_ENV"

exec docker compose --env-file "$SUBST_ENV" up -d "$@"
