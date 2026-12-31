"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "@/i18n/routing";
import { api } from "@/trpc/react";
import { localeAttributeFactory } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { TripCardBadge } from "@/components/trip-card-badge";
import { TripCardInfo } from "@/components/trip-card-info";
import { PublicTourCardFooter } from "@/components/public-tour-card-footer";
import { PublicTourCardLink } from "@/components/public-tour-card-link";

export default function FeaturedTrips() {
  const t = useTranslations("HomePage.featuredTrips");

  const locale = useLocale();
  const localeAttribute = localeAttributeFactory(locale);

  const { data: featuredTrips, isLoading } = api.trip.listFeatured.useQuery(
    undefined,
    {
      staleTime: 0,
    },
  );

  return (
    <section
      className="relative bg-cover bg-fixed bg-center px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
      style={{
        backgroundImage:
          "linear-gradient(rgba(0, 0, 0, 0.3), rgba(0, 0, 0, 0.3)), url(/feature-trip.jpg)",
      }}
    >
      <div className="absolute inset-0 -z-10"></div>
      <div className="relative z-10 mx-auto max-w-7xl">
        <h2 className="mb-8 text-center text-2xl font-bold text-white sm:text-3xl md:text-4xl">
          {t("sectionTitle")}
        </h2>
        <p className="mb-8 text-center text-white">{t("description")}</p>
        <div className="relative">
          <Carousel
            opts={{
              align: "start",
              loop: true,
              slidesToScroll: "auto",
            }}
            className="group relative w-full"
          >
            <CarouselContent className="public-tour-carousel -ml-2 sm:-ml-4">
              {isLoading &&
                [1, 2, 3].map((item) => (
                  <CarouselItem
                    key={item}
                    className="public-tour-slide flex basis-full pl-2 sm:basis-1/2 sm:pl-4 lg:basis-1/3 xl:basis-1/4"
                  >
                    <Card className="flex w-full flex-col overflow-hidden">
                      <CardHeader className="p-0">
                        <Skeleton className="h-48 w-full object-cover" />
                      </CardHeader>
                      <CardContent className="p-3">
                        <Skeleton
                          className="select-none font-semibold leading-none tracking-tight text-transparent"
                          aria-hidden="true"
                        >
                          Test Title
                        </Skeleton>
                        <div className="mt-2 flex items-center">
                          <Star className="h-5 w-5 fill-current text-muted" />
                          <Skeleton
                            className="ml-1 select-none text-sm text-transparent"
                            aria-hidden="true"
                          >
                            4.7
                          </Skeleton>
                        </div>
                      </CardContent>
                      <CardFooter className="mt-auto flex flex-wrap items-end justify-between gap-2 p-3 pt-0">
                        <Skeleton
                          className="select-none text-lg font-bold text-transparent"
                          aria-hidden="true"
                        >
                          $100
                        </Skeleton>
                        <Skeleton
                          className="h-8 select-none rounded-md px-3 text-xs text-transparent"
                          aria-hidden="true"
                        >
                          {t("buttonLabel")}
                        </Skeleton>
                      </CardFooter>
                    </Card>
                  </CarouselItem>
                ))}
              {featuredTrips?.map((trip) => (
                <CarouselItem
                  key={trip.id}
                  className="public-tour-slide flex basis-full pl-2 sm:basis-1/2 sm:pl-4 lg:basis-1/3 xl:basis-1/4"
                >
                  <div className="public-tour-item w-full min-w-0">
                    <Card
                      id={`book-trip-outside-id-${trip.id}`}
                      className="public-tour-card public-tour-card-clickable w-full overflow-hidden"
                    >
                      <CardHeader className="relative shrink-0 p-0">
                        <TripCardBadge badge={trip.badge} />
                        <Image
                          src={trip.image}
                          alt={localeAttribute(trip, "title")}
                          width={300}
                          height={200}
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          loading="lazy"
                          decoding="async"
                          className="h-48 w-full object-cover"
                          placeholder="blur"
                          blurDataURL="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k="
                        />
                      </CardHeader>
                      <CardContent className="public-tour-body">
                        <CardTitle className="public-tour-title">
                          {localeAttribute(trip, "title")}
                        </CardTitle>
                        <TripCardInfo trip={trip} />
                      </CardContent>
                      <PublicTourCardFooter trip={trip} locale={locale}
                        action={<Button asChild><Link href={`/trips/${trip.slug}`}>{t("buttonLabel")}</Link></Button>}
                      />
                      <PublicTourCardLink href={`/trips/${trip.slug}`} label={localeAttribute(trip, "title")} />
                    </Card>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <div className="pointer-events-none absolute left-0 right-0 top-1/2 flex -translate-y-1/2 justify-between px-2 sm:px-4">
              <CarouselPrevious className="pointer-events-auto relative left-0 h-8 w-8 -translate-x-2 bg-background/80 hover:bg-background sm:h-10 sm:w-10 sm:-translate-x-4" />
              <CarouselNext className="pointer-events-auto relative right-0 h-8 w-8 translate-x-2 bg-background/80 hover:bg-background sm:h-10 sm:w-10 sm:translate-x-4" />
            </div>
          </Carousel>
        </div>
      </div>
    </section>
  );
}
