"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/use-debounce";
import { Link } from "@/i18n/routing";
import { privateTourLabels, privateToursEnabled, tourSearchLabels } from "@/lib/private-tours";
import { normalizeTourSearch, parseTourSearch, searchDisplayName, type TourSearchFormat } from "@/lib/tour-search";
import { localeAttributeFactory } from "@/lib/utils";
import { api } from "@/trpc/react";
import { ChevronsUpDown, Search, Sliders, MapPin, Plane } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";

type Destination = {
  id: number;
  slug: string;
  locationEn: string;
  locationRu: string;
  locationTr: string;
  locationDe: string | null;

  image: string;
  tripsCount: number;
};

const getLocalizedValue = (locale: string, obj: any, key: string): string => {
  if (!obj) return "";

  const enKey = `${key}En`;
  const ruKey = `${key}Ru`;
  const trKey = `${key}Tr`; // Add Turkish key
  const deKey = `${key}De`;

  // Check for Turkish first
  if (locale === "tr" && obj[trKey]) {
    return obj[trKey] || "";
  }

  if (locale === "de" && obj[deKey]) {
    return obj[deKey] || "";
  }

  // Then check for Russian
  if (locale === "ru" && obj[ruKey]) {
    return obj[ruKey] || "";
  }

  // Fall back to English
  if (obj[enKey]) {
    return obj[enKey] || "";
  }

  // Last resort: try direct key
  return obj[key] || "";
};

export default function SearchCard() {
  return privateToursEnabled ? <CompactSearch /> : <LegacySearchCard />;
}

function CompactSearch() {
  const t = useTranslations("HomePage.hero");
  const locale = useLocale();
  const labels = tourSearchLabels(locale);
  const [format, setFormat] = useState<TourSearchFormat>("all");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query.trim(), 250);
  const { data: suggestions = [] } = api.trip.searchSuggestions.useQuery(
    { search: debouncedQuery, format },
    { enabled: debouncedQuery.length >= 2 && debouncedQuery === query.trim() },
  );
  const searchText = parseTourSearch(debouncedQuery, format).text;
  const locations = new Map<string, string>();
  if (searchText) {
    for (const trip of suggestions) {
      if (Object.values(trip.country).some((name) => name && normalizeTourSearch(name).includes(searchText))) {
        locations.set(`/destinations/country/${trip.countrySlug}`, searchDisplayName(locale, trip.country));
      }
      if ([...Object.values(trip.city), trip.citySlug].some((name) => name && normalizeTourSearch(name).includes(searchText))) {
        locations.set(`/destinations/${trip.citySlug}`, searchDisplayName(locale, trip.city));
      }
    }
  }
  const formats = [
    ["all", labels.all],
    ["group", labels.group],
    ["private-vip", privateTourLabels(locale).privateTours],
  ] as const;
  return (
    <form action={`/${locale}/trips`} className="mx-auto w-full max-w-xl space-y-3 rounded-xl bg-background p-3">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{labels.format}</legend>
        {formats.map(([value, label]) => (
          <label key={value} className="cursor-pointer">
            <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} className="peer sr-only" />
            <span className="flex min-h-10 items-center rounded-full border px-3 py-1.5 text-sm font-medium text-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
              {label}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex gap-2">
        <input name="search" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" aria-label={labels.placeholder} placeholder={labels.placeholder} className="min-w-0 flex-1 rounded-md border bg-background px-3 text-foreground" />
        <Button type="submit"><Search className="size-4" />{t("search")}</Button>
      </div>
      {debouncedQuery === query.trim() && suggestions.length > 0 && (
        <ul className="max-h-48 overflow-auto rounded-md border bg-background text-foreground">
          {[...locations].map(([href, name]) => (
            <li key={href}>
              <Link className="block px-3 py-2 font-medium hover:bg-muted" href={href}>{name}</Link>
            </li>
          ))}
          {suggestions.map((trip) => (
            <li key={trip.id}>
              <Link className="block px-3 py-2 hover:bg-muted" href={`/trips/${trip.slug}`}>
                <span className="block font-medium">{searchDisplayName(locale, trip.title)}</span>
                <span className="text-sm text-muted-foreground">
                  {searchDisplayName(locale, trip.country)}, {searchDisplayName(locale, trip.city)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function LegacySearchCard() {
  const t = useTranslations("HomePage.hero");

  const locale = useLocale();
  const localeAttribute = localeAttributeFactory(locale);

  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 1000);

  const { data: destinations, isLoading: isLoadingDestinations } =
    api.destination.tinyListSearch.useQuery(debouncedSearchTerm, {
      enabled: open,
    });

  const { data: trips, isLoading: isLoadingTrips } =
    api.search.searchExtended.useQuery(debouncedSearchTerm || "", {
      enabled: Boolean(
        debouncedSearchTerm && debouncedSearchTerm.trim().length > 0,
      ),
    });

  const isLoading = isLoadingDestinations || isLoadingTrips;
  const hasResults =
    (destinations?.length ?? 0) > 0 || (trips?.length ?? 0) > 0;

  return (
    <Card className="mx-auto w-full max-w-3xl sm:rounded-xl">
      <CardContent className="p-3 lg:p-6">
        <div className="flex flex-col space-y-4">
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <h2 className="text-xl font-semibold">{t("cardTitle")}</h2>
            <Link href="/trips">
              <Button variant="secondary" className="flex items-center gap-2">
                <Sliders className="h-4 w-4" />
                {t("advancedFilters")}
              </Button>
            </Link>
          </div>

          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={open}
                  className="h-10 w-full justify-between pl-10 font-normal text-muted-foreground hover:bg-background hover:text-muted-foreground"
                >
                  {t("searchPlaceholder")}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </div>
            </PopoverTrigger>
            <PopoverContent
              className="w-[var(--radix-popover-trigger-width)] p-0"
              align="start"
            >
              <Command shouldFilter={false}>
                <CommandInput
                  placeholder={t("search")}
                  value={searchTerm}
                  onValueChange={setSearchTerm}
                  className="h-9"
                />
                <CommandList className="max-h-[250px]">
                  {!isLoading &&
                    !hasResults &&
                    debouncedSearchTerm.length > 0 && (
                      <CommandEmpty>{t("notFound")}</CommandEmpty>
                    )}
                  <CommandGroup heading={t("suggestions")}>
                    {isLoading ? (
                      // Skeleton loading state
                      [1, 2, 3].map((item) => (
                        <div
                          key={item}
                          className="flex items-center gap-3 px-2 py-2"
                        >
                          <Skeleton className="hidden h-8 w-8 rounded-md sm:block" />
                          <div className="flex-1 space-y-1">
                            <Skeleton className="h-3 w-3/4 rounded" />
                            <Skeleton className="h-2 w-1/2 rounded" />
                          </div>
                        </div>
                      ))
                    ) : (
                      <>
                        {/* Show destinations */}
                        {!debouncedSearchTerm &&
                          destinations
                            ?.slice(0, 5)
                            .map((destination: Destination) => (
                              <CommandItem
                                key={`dest-${destination.id}`}
                                value={`dest-${destination.id}`}
                                onSelect={() => {
                                  router.push(
                                    `/${locale}/destinations/${destination.slug}`,
                                  );
                                  setOpen(false);
                                }}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                                    {destination.image ? (
                                      <Image
                                        src={destination.image}
                                        alt={`${getLocalizedValue(locale, { nameEn: destination.locationEn, nameRu: destination.locationRu }, "name")} image`}
                                        width={40}
                                        height={40}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <MapPin className="h-4 w-4 text-muted-foreground" />
                                    )}
                                  </div>
                                  <div className="flex-1">
                                    <div className="font-medium">
                                      {getLocalizedValue(
                                        locale,
                                        {
                                          nameEn: destination.locationEn,
                                          nameRu: destination.locationRu,
                                        },
                                        "name",
                                      )}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {destination.tripsCount}{" "}
                                      {t("trips", {
                                        count: destination.tripsCount,
                                      })}
                                    </div>
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    {t("destination")}
                                  </span>
                                </div>
                              </CommandItem>
                            ))}

                        {/* Show trips */}
                        {/* Only show trips when there's a search term */}
                        {debouncedSearchTerm &&
                          trips?.map((item) => (
                            <CommandItem
                              key={`${item.type}-${item.id}`}
                              value={`${item.type}-${item.id}`}
                              onSelect={() => {
                                if (item.type === "trip") {
                                  router.push(`/${locale}/trips/${item.slug}`);
                                } else if (item.type === "destination") {
                                  router.push(
                                    `/${locale}/destinations/${item.slug}`,
                                  );
                                }
                                setOpen(false);
                              }}
                            >
                              <div className="flex items-center gap-3">
                                {/* Icon */}
                                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                                  {item.type === "trip" ? (
                                    <Plane className="h-4 w-4" />
                                  ) : (
                                    <MapPin className="h-4 w-4" />
                                  )}
                                </div>

                                {/* Main content */}
                                <div className="flex-1">
                                  <div className="font-medium">
                                    {item.type === "trip"
                                      ? getLocalizedValue(
                                          locale,
                                          {
                                            nameEn: item.titleEn,
                                            nameRu: item.titleRu,
                                            nameTr: item.titleTr,
                                            nameDe: item.titleDe,
                                          },
                                          "name",
                                        )
                                      : getLocalizedValue(
                                          locale,
                                          {
                                            nameEn: item.nameEn,
                                            nameRu: item.nameRu,
                                            nameTr: item.nameTr,
                                            nameDe: item.nameDe,
                                          },
                                          "name",
                                        )}
                                  </div>

                                  {/* Secondary info */}
                                  <div className="text-xs text-muted-foreground">
                                    {item.type === "trip" ? (
                                      <>
                                        {getLocalizedValue(
                                          locale,
                                          {
                                            nameEn: item.destinationNameEn,
                                            nameRu: item.destinationNameRu,
                                            nameTr: item.destinationNameTr,
                                            nameDe: item.destinationNameDe,
                                          },
                                          "name",
                                        )}
                                        {item.countryNameEn && (
                                          <span className="font-medium text-orange-600">
                                            ,{" "}
                                            {getLocalizedValue(
                                              locale,
                                              {
                                                nameEn: item.countryNameEn,
                                                nameRu: item.countryNameRu,
                                                nameTr: item.countryNameTr,
                                                nameDe: item.countryNameDe,
                                              },
                                              "name",
                                            )}
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      <>
                                        {item.countryNameEn && (
                                          <span className="font-medium text-orange-600">
                                            {getLocalizedValue(
                                              locale,
                                              {
                                                nameEn: item.countryNameEn,
                                                nameRu: item.countryNameRu,
                                                nameTr: item.countryNameTr,
                                                nameDe: item.countryNameDe,
                                              },
                                              "name",
                                            )}
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Badge */}
                                <span className="text-xs capitalize text-muted-foreground">
                                  {t(item.type)}
                                </span>
                              </div>
                            </CommandItem>

                            // <CommandItem
                            //   key={`trip-${trip.id}`}
                            //   value={`trip-${trip.id}`}
                            //   onSelect={() => {
                            //     router.push(`/trips/${trip.slug}`);
                            //     setOpen(false);
                            //   }}
                            // >
                            //   <div className="flex items-center gap-3">
                            //     <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                            //       <Plane className="h-4 w-4" />
                            //     </div>
                            //     <div className="flex-1">
                            //       <div className="font-medium">
                            //         {getLocalizedValue(locale, trip, 'title')}
                            //       </div>
                            //       {trip.destination && (
                            //         <div className="text-xs text-muted-foreground">
                            //           {getLocalizedValue(locale, trip.destination, 'name')}
                            //           {trip.country && (
                            //             <span className="text-orange-600 font-medium">
                            //               , {getLocalizedValue(locale, trip.country, 'name')}
                            //             </span>
                            //           )}
                            //         </div>
                            //       )}
                            //     </div>
                            //     <span className="text-xs text-muted-foreground">
                            //       {t('trip')}
                            //     </span>
                            //   </div>
                            // </CommandItem>
                          ))}
                      </>
                    )}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
      </CardContent>
    </Card>
  );
}
