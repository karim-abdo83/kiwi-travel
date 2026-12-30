"use client";

import { AdvertisedTicketPrice } from "@/components/trip-card-price";
import { matchesDashboardTour } from "@/lib/dashboard-tour-search";
import { useState } from "react";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CheckCircle, CircleX, Edit, Eye, Trash, Copy } from "lucide-react";
import { api } from "@/trpc/react";
import { useToast } from "@/hooks/use-toast";
import { useTranslations } from "next-intl";
import { PLACEHOLDER_IMAGE } from "@/constants";
import Image from "next/image";


export function TripsList({ privateToursOnly = false }: { privateToursOnly?: boolean }) {
  const { toast } = useToast();

  const { data, refetch } = api.trip.adminList.useQuery();
  const { mutate: deleteTrip } = api.trip.adminDelete.useMutation({
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
    onSuccess: ({ message }) => {
      toast({
        title: "Success",
        description: message,
      });
      refetch();
    },
  });
  const { mutate: duplicateTrip } = api.trip.adminDuplicate.useMutation({
    onSuccess: ({ message }) => {
      toast({ title: "Success", description: message });
      refetch();
    },
    onError: (error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });
  type Trip = NonNullable<typeof data>[number];

  const [tripToDelete, setTripToDelete] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pricingFilter, setPricingFilter] = useState("all");

  const handleDelete = () => {
    if (tripToDelete) {
      deleteTrip(tripToDelete);
    }

    setTripToDelete(null);
    setDialogOpen(false);
  };

  // const {mutate: updateTripSlug, isPending: isUpdatingTripSlug} = api.trip.tripSlugMigration.useMutation();
  

  const columns: ColumnDef<Trip>[] = [
    {
      accessorKey: "slug",
      header: "Slug",
    },
    {
      accessorKey: "title",
      header: "Trip",
      cell: ({ row }) => {
        const trip = row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="overflow-hidden rounded-md">
              <Image
                src={trip.assetsUrls[0] || PLACEHOLDER_IMAGE}
                alt={trip.titleEn}
                width={40}
                height={40}
                className="size-10 object-cover"
              />
            </div>
            <span className="font-medium">{trip.titleEn}</span>
          </div>
        );
      },
    },
    // for search ability
    {
      accessorKey: "titleEn",
      filterFn: (row, _columnId, value: string) => matchesDashboardTour(row.original, value),
    },
    {
      id: "destination",
      header: "Destination",
      cell: ({ row }) => {
        const feature = row.original;

        return `${feature.destination.country.nameEn}, ${feature.destination.nameEn}`;
      },
    },
    {
      accessorKey: "price",
      header: "Price",
      cell: ({ row }) => {
        const current = row.original;
        if (current.pricingSystem === "legacy") return "$" + current.adultTripPriceInCents / 100;
        if (!current.pricingRevision) return "Draft";
        return current.dynamicAdvertised ? <div className="space-y-2">
          <AdvertisedTicketPrice price={current.dynamicAdvertised.ru} locale="ru" />
          <AdvertisedTicketPrice price={current.dynamicAdvertised.enDe} locale="en" />
        </div> : "Price on Request";
      },
    },
    {
      accessorKey: "pricingSystem",
      header: "Pricing",
      cell: ({ row }) => [
        row.original.pricingSystem === "legacy" ? "Legacy" : row.original.pricingRevision ? "Dynamic V2" : null,
        row.original.hasPricingDraft ? "Draft" : null,
      ].filter(Boolean).join(" · "),
    },
    {
      accessorKey: "isAvailable",
      header: "Available",
      cell: ({ row }) => (
        <div className="ml-5">
          {row.original.isAvailable ? (
            <CheckCircle className="text-green-500" />
          ) : (
            <CircleX className="text-destructive" />
          )}
        </div>
      ),
    },
    {
      accessorKey: "isFeatured",
      header: "Featured",
      cell: ({ row }) => (
        <div className="ml-5">
          {row.original.isFeatured ? (
            <CheckCircle className="text-green-500" />
          ) : (
            <CircleX className="text-destructive" />
          )}
        </div>
      ),
    },
    {
      accessorKey: "isConfirmationRequired",
      header: "Confirmation",
      cell: ({ row }) => (
        <div className="ml-5">
          {row.original.isConfirmationRequired ? (
            <CheckCircle className="text-green-500" />
          ) : (
            <CircleX className="text-destructive" />
          )}
        </div>
      ),
    },
    {
      id: "actions",
      cell: ({ row }) => {
        const trip = row.original;
        return (
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="icon" asChild>
              <Link href={`/dashboard/trips/${trip.id}`}>
                <Eye className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="icon" asChild>
              <Link href={`/dashboard/trips/edit/${trip.id}`}>
                <Edit className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => duplicateTrip(trip.id)}
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button
              variant="destructive"
              size="icon"
              onClick={() => {
                setTripToDelete(trip.id);
                setDialogOpen(true);
              }}
            >
              <Trash className="h-4 w-4" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      {/* <Button onClick={async() => {
        try {
          await updateTripSlug();
          toast({
            title: "Success",
            description: "Slugs updated successfully",
          });
        } catch (error) {
          console.log('\n\nTrips migration error ====>>> ', error);
          toast({
            title: "Error",
            description: error.toString(),
            variant: "destructive",
          });
        }
      }} disabled={isUpdatingTripSlug}>
        {isUpdatingTripSlug ? "Updating..." : 'Update Slugs'}
      </Button> */}
                
      <label className="mb-3 flex flex-wrap items-center gap-2 text-sm font-medium">
        Pricing status
        <select className="rounded-md border bg-background px-3 py-2" value={pricingFilter}
          onChange={(event) => setPricingFilter(event.target.value)}>
          <option value="all">All</option>
          <option value="legacy">Legacy</option>
          <option value="dynamic_v2">Dynamic V2</option>
          <option value="draft">Draft</option>
        </select>
      </label>
      <DataTable
        columns={columns}
        hiddenColumns={["titleEn"]}
        data={(data ?? []).filter(
          (trip) => (!privateToursOnly || trip.serviceFormat === "private" || trip.isVip) &&
            (pricingFilter === "all" || pricingFilter === "draft" && trip.hasPricingDraft ||
              pricingFilter === "legacy" && trip.pricingSystem === "legacy" ||
              pricingFilter === "dynamic_v2" && trip.pricingSystem === "dynamic_v2" && !!trip.pricingRevision),
        )}
        searchColumn="titleEn"
        searchPlaceholder="Search by title, slug or tour URL"
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this trip? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
