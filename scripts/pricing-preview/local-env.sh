# Source from the repository root before building or starting the loopback preview.
# Both database values are local. The first is an intentionally unused fallback.
export DATABASE_URL=postgresql://127.0.0.1:55483/kt_pricing_unused
export KIWI_PREVIEW_DATABASE_URL=postgresql://127.0.0.1:55483/kt_pricing_v2
export KIWI_EXPECTED_PREVIEW_DB_HOST=127.0.0.1
export KIWI_PREVIEW=true
export KIWI_PRICING_LOCAL_PREVIEW=true
export KIWI_DISABLE_BOOKING_NOTIFICATIONS=true
export NEXT_PUBLIC_PRIVATE_TOURS_ENABLED=true
export NEXT_PUBLIC_APP_URL=http://localhost:3091
export NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_cHJpY2luZy1wcmV2aWV3LmV4YW1wbGUudGVzdCQ
export CLERK_SECRET_KEY=sk_live_disposable_local_pricing_preview
export UPLOADTHING_HOST=localhost
export EMAIL_SENDING_HOST=127.0.0.1
export EMAIL_SENDING_PORT=2525
export EMAIL_SENDING_ADDRESS=preview@example.test
export EMAIL_ADMIN_ADDRESS=preview-admin@example.test
export EMAIL_SENDING_PASSWORD=unused
export PORT=3091
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_TAWK_ENABLED=false
export KIWI_ENABLE_TRIP_SLUG_REDIRECTS=false
