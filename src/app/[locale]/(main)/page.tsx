import { germanStaticEligible } from "@/lib/seo/german-catalog";
import Hero from "./_components/hero";
import FeaturedTrips from "./_components/featured-trips";
import PopularDestinations from "./_components/popular-destinations";
import WhyChooseUs from "./_components/why-choose-us";
import Testimonials from "./_components/testimonials";
import WeProvide from "./_components/weprovide";
import IntroText from "./_components/intro-text";
import AboutUs from "./_components/aboutUs";
import FaqSection from "./_components/faqhome";
import type { Metadata } from "next";
import { localizedSeo } from "@/lib/seo/alternates";
import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { privateToursEnabled, privateTourLabels } from "@/lib/private-tours";
import { type AppLocale } from "@/lib/seo/alternates";
import { api } from "@/trpc/server";
import { PrivateTourCards } from "./_components/private-tour-cards";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    ...localizedSeo("", locale, ["en", "ru", "tr"], await germanStaticEligible("").catch(() => false)),
  };
}

export default function Page() {
  return (
    <main className="flex-grow">
      <Hero />
      <IntroText/>
      <WeProvide />
      <PopularDestinations />

      {privateToursEnabled ? <PrivateToursHomepage /> : <FeaturedTrips />}
      <WhyChooseUs />
      <Testimonials />
      <AboutUs />
      <FaqSection />
    </main>
  );
}

async function PrivateToursHomepage() {
  const locale = (await getLocale()) as AppLocale;
  const labels = privateTourLabels(locale);
  const tours = await api.trip.listPrivateTours({ locale, featured: true });
  return (
    <section className="container mx-auto space-y-5 px-4 py-12">
      <h2 className="text-3xl font-bold">{labels.privateTours}</h2>
      <PrivateTourCards tours={tours} locale={locale} />
      <Link className="inline-block font-semibold text-primary underline" href="/private-tours">{labels.viewAll}</Link>
    </section>
  );
}
