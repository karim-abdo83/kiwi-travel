import { PageHeader } from "@/components/dashboard/page-header";
import { PageParams } from "@/types/page-params";
import { TripForm } from "../../_components/trip-form";
import { api } from "@/trpc/server";
import { notFound } from "next/navigation";

export default async function EditTripPage({
  params,
}: PageParams<{ id: string }>) {
  const { id } = await params;

  const trip = await api.trip.adminView(Number(id));

  if (!trip) notFound();

  // remove seconds from travelTime
  trip.travelTime = trip.travelTime.slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit Trip"
        description="Update trip information"
        backButtonLink="/dashboard/trips"
      />
      <TripForm
        key={trip.id}
        id={Number(id)}
        initialData={{
          ...trip,
          titleDe: trip.titleDe ?? "",
          descriptionDe: trip.descriptionDe ?? "",
          longDescriptionDe: trip.longDescriptionDe ?? "",
          assets: trip.assetsUrls,
          adultPrice: trip.adultTripPriceInCents / 100,
          englishAdultPrice:
            trip.englishAdultTripPriceInCents === null
              ? undefined
              : trip.englishAdultTripPriceInCents / 100,
          originalPrice:
            trip.originalAdultTripPriceInCents === null
              ? undefined
              : trip.originalAdultTripPriceInCents / 100,
          childPrice: trip.childTripPriceInCents / 100,
          features: trip.features.map((f) => f.featureId),
          tripTypes: trip.tripTypes.map((t) => t.tripTypeId),
          pickupPointEn: trip?.pickupPointEn || "",
          pickupPointRu: trip?.pickupPointRu || "",
          pickupPointTr: trip?.pickupPointTr || "",
          pickupPointDe: trip?.pickupPointDe || "",
          placeOfReturnEn: trip?.placeOfReturnEn || "",
          placeOfReturnRu: trip?.placeOfReturnRu || "",
          placeOfReturnTr: trip?.placeOfReturnTr || "",
          placeOfReturnDe: trip?.placeOfReturnDe || "",
        }}
      />
    </div>
  );
}
