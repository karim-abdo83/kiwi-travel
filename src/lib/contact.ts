/** WhatsApp number by locale (same split as the footer and contacts sidebar). */
export function whatsappHref(locale: string) {
  return locale === "en" || locale === "de"
    ? "https://wa.me/905352699881"
    : "https://wa.me/79645056936";
}
