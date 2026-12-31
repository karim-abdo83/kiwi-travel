#!/usr/bin/env bash
# Build a disposable copy with synthetic admin access. The application checkout
# and its production build always use Clerk. Never run this launcher on a host.
set -euo pipefail
if [[ -n "${VERCEL:-}${VERCEL_ENV:-}${CI:-}" ]]; then
  echo "Pricing preview requires a local operator and a loopback database." >&2
  exit 1
fi
project_dir="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$project_dir"
source scripts/pricing-preview/local-env.sh
preview_copy="$(mktemp -d /tmp/kt-pricing-preview.XXXXXX)"
git archive HEAD | tar -xf - -C "$preview_copy"
ln -s "$project_dir/node_modules" "$preview_copy/node_modules"
cd "$preview_copy"
cp scripts/pricing-preview/local-auth.ts.txt src/lib/local-pricing-preview.ts
python3 - <<'PY'
from pathlib import Path

def patch(filename, import_from, select, replace):
    file = Path(filename)
    content = file.read_text()
    if content.count(select) != 1:
        raise SystemExit(f"Preview auth hook no longer matches {filename}; update the launcher.")
    content = f'import {{ isLocalPricingPreview }} from "{import_from}";\n' + content.replace(select, replace)
    file.write_text(content)

patch("src/middleware.ts", "./lib/local-pricing-preview",
    "isAdminRoute(req) && !hasAdminAccess(sessionClaims)",
    "isAdminRoute(req) && !isLocalPricingPreview(req.headers) && !hasAdminAccess(sessionClaims)")
patch("src/server/api/trpc.ts", "@/lib/local-pricing-preview",
    "const adminMiddleware = t.middleware(async ({ next }) => {",
    "const adminMiddleware = t.middleware(async ({ ctx, next }) => {\n  if (isLocalPricingPreview(ctx.headers)) return next();")
PY
npm run build
printf 'Starting the isolated preview from %s\n' "$preview_copy"
exec ./node_modules/.bin/next start -H localhost -p 3091
