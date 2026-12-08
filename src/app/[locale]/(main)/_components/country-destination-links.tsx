import { Link } from "@/i18n/routing";

export type CountryDestinationGroup = {
  id: number;
  name: string;
  href: string;
  destinations: { id: number; name: string; href: string }[];
};

export function CountryDestinationLinks({
  groups, onNavigate,
}: {
  groups: CountryDestinationGroup[];
  onNavigate?: () => void;
}) {
  return (
    <ul className="divide-y">
      {groups.map((country) => (
        <li key={country.id} className="py-1">
          <Link href={country.href} onClick={onNavigate} prefetch={false}
            className="block rounded-md px-3 py-1.5 text-sm font-semibold hover:bg-muted hover:text-primary">
            {country.name}
          </Link>
          {country.destinations.length > 0 && (
            <ul className="pl-3">
              {country.destinations.map((destination) => (
                <li key={destination.id}>
                  <Link href={destination.href} onClick={onNavigate} prefetch={false}
                    className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted hover:text-primary">
                    {destination.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

export function countryMenuLabel(locale: string) {
  return ({ ru: "Страны", tr: "Ülkeler", de: "Länder" } as Record<string, string>)[locale] ?? "Countries";
}
