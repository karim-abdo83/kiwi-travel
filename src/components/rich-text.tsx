import { Link } from "@/i18n/routing";
import { useLocale } from "next-intl";
import { TrackedContactLink } from "@/components/tracked-contact-link";
import { whatsappHref } from "@/lib/contact";
import { parseRichText } from "@/lib/destination-seo/rich-text";

/** Renders config rich text (`[label](trip:<slug>)`, `[label](contact:whatsapp)`) with locale-prefixed links. */
export function RichText({ text, strongLinks = false }: { text: string; strongLinks?: boolean }) {
  const locale = useLocale();
  const className = strongLinks ? "font-semibold text-primary hover:underline" : "text-primary hover:underline";
  return (
    <>
      {parseRichText(text).map((segment, index) =>
        segment.contact ? (
          <TrackedContactLink
            key={index}
            channel="whatsapp"
            ctaLocation="destination-faq"
            href={whatsappHref(locale)}
            target="_blank"
            rel="noopener noreferrer"
            className={className}
          >
            {segment.text}
          </TrackedContactLink>
        ) : segment.href ? (
          <Link key={index} href={segment.href} className={className}>
            {segment.text}
          </Link>
        ) : (
          <span data-protected-copy key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

/** Multi-line FAQ answer: blank lines split paragraphs, lines starting with "- " become a list. */
export function RichTextBlocks({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-3">
      {blocks.map((block, i) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const intro = lines.filter((l) => !l.startsWith("- "));
        const items = lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
        return (
          <div key={i} className="space-y-2">
            {intro.length > 0 && (
              <p className="leading-relaxed text-gray-700">
                <RichText text={intro.join(" ")} />
              </p>
            )}
            {items.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 leading-relaxed text-gray-700">
                {items.map((item, j) => (
                  <li key={j}>
                    <RichText text={item} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
