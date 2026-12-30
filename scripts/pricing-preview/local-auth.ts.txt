/** Auth for the disposable loopback preview. Hosted environments always use Clerk. */
export function isLocalPricingPreview(headers: Headers) {
  if (
    process.env.KIWI_PRICING_LOCAL_PREVIEW !== "true" ||
    process.env.KIWI_PREVIEW !== "true" ||
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.KIWI_DISABLE_BOOKING_NOTIFICATIONS !== "true" ||
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY !==
      "pk_live_cHJpY2luZy1wcmV2aWV3LmV4YW1wbGUudGVzdCQ"
  )
    return false;
  try {
    const app = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "");
    const database = new URL(process.env.KIWI_PREVIEW_DATABASE_URL ?? "");
    const origin = headers.get("origin");
    return (
      app.protocol === "http:" &&
      app.hostname === "localhost" &&
      database.hostname === "127.0.0.1" &&
      database.pathname === "/kt_pricing_v2" &&
      headers.get("host") === app.host &&
      (!origin || origin === app.origin) &&
      headers.get("sec-fetch-site") !== "cross-site"
    );
  } catch {
    return false;
  }
}
