export type TourSearchFormat = "all" | "group" | "private-vip";
export type FilteredTourSearchFormat = Exclude<TourSearchFormat, "all">;

export function filteredTourSearchFormat(value: unknown): FilteredTourSearchFormat | undefined {
  return value === "group" || value === "private-vip" ? value : undefined;
}

export function tourSearchLocationHref(path: string, format?: FilteredTourSearchFormat) {
  return format ? `${path}?format=${format}` : path;
}

export function normalizeTourSearch(value: string) {
  return value.replaceAll("İ", "i").toLowerCase().replace(/[\s‐‑‒–—−-]+/gu, "");
}

export function parseTourSearch(query: string, selected: TourSearchFormat = "all") {
  const words = query.trim().split(/\s+/u);
  const privateWord = /^(private|individual|vip|privat|individuell|индивидуальн\p{L}*|частн\p{L}*|özel)$/iu;
  const remaining = words.filter((word) => !privateWord.test(word));
  const hasIntent = remaining.length > 0 && remaining.length < words.length;
  const text = hasIntent ? remaining.join(" ") : query;
  return {
    format: selected === "all" && hasIntent ? "private-vip" : selected,
    text: normalizeTourSearch(text.trim() === "شرم" ? "Sharm" : text),
  };
}

export function searchDisplayName(locale: string, names: Record<string, string | null | undefined>) {
  return [locale, "en", "ru", "de", "tr"].map((language) => names[language]?.trim()).find(Boolean) ?? "";
}
