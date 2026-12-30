"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCommonMutationResponse } from "@/hooks/use-common-mutation-response";
import { Link } from "@/i18n/routing";
import { api } from "@/trpc/react";
import { ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";
import { useState } from "react";

export const BookingsList = () => {
  const { data, refetch } = api.tripBooking.adminList.useQuery();

  const [selectedBooking, setSelectedBooking] = useState<number | null>(null);
  const [selectedOperation, setSelectedOperation] = useState<
    "confirm" | "cancel" | "delete"
  >("confirm");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<number[] | null>(null);

  const response = useCommonMutationResponse(undefined, refetch);

  const { mutate: confirm } =
    api.tripBooking.adminConfirmBooking.useMutation(response);
  const { mutate: cancel } =
    api.tripBooking.adminCancelBooking.useMutation(response);
  const { mutate: markAsDone } =
    api.tripBooking.adminMarkAsDoneBooking.useMutation(response);
  const { mutate: deleteBooking } =
    api.tripBooking.adminDelete.useMutation(response);
  const { mutate: deleteSelected, isPending: isDeleting } =
    api.tripBooking.adminDeleteSelected.useMutation({
      onSuccess: (result) => {
        setPendingDelete(null);
        setSelectedIds(new Set());
        response.onSuccess(result);
      },
      onError: (error) => {
        setPendingDelete(null);
        setSelectedIds(new Set());
        response.onError(error);
        void refetch();
      },
    });

  const eligible = (data ?? []).filter((booking) => booking.canDelete);
  const selection = eligible.filter(({ id }) => selectedIds.has(id)).map(({ id }) => id);

  const selectOldest = () => {
    const oldest = [...eligible]
      .sort((a, b) => a.bookingDate.localeCompare(b.bookingDate) ||
        a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id)
      .slice(0, 50);
    setSelectedIds(new Set(oldest.map(({ id }) => id)));
  };

  const handleOperation = () => {
    if (selectedBooking) {
      if (selectedOperation === "confirm") {
        confirm(selectedBooking);
      } else if (selectedOperation === "cancel") {
        cancel(selectedBooking);
      } else if (selectedOperation === "delete") {
        deleteBooking(selectedBooking);
      }

      setSelectedBooking(null);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "done":
        return "bg-green-100 text-green-800 hover:bg-green-100/80";
      case "accepted":
        return "bg-blue-100 text-blue-800 hover:bg-blue-100/80";
      case "pending":
        return "bg-yellow-100 text-yellow-800 hover:bg-yellow-100/80";
      case "cancelled":
        return "bg-red-100 text-red-800 hover:bg-red-100/80";
      case "missed":
        return "bg-gray-100 text-gray-800 hover:bg-gray-100/80";
      default:
        return "bg-gray-100 text-gray-800 hover:bg-gray-100/80";
    }
  };

  type Booking = NonNullable<typeof data>[number];

  const columns: ColumnDef<Booking>[] = [
    {
      id: "select",
      enableSorting: false,
      header: ({ table }) => {
        const visibleIds = table.getRowModel().rows
          .filter(({ original }) => original.canDelete).map(({ original }) => original.id);
        const checked = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
        return (
          <label className="flex items-center gap-2 whitespace-nowrap">
            <input
              type="checkbox"
              checked={checked}
              disabled={!visibleIds.length || isDeleting}
              onChange={(event) => {
                const select = event.currentTarget.checked;
                setSelectedIds((current) => {
                  const next = new Set(current);
                  for (const id of visibleIds) {
                    if (select) next.add(id);
                    else next.delete(id);
                  }
                  return next;
                });
              }}
            />
            Select All Visible
          </label>
        );
      },
      cell: ({ row: { original } }) => (
        <input
          type="checkbox"
          aria-label={`Select booking ${original.id}`}
          title={original.canDelete ? undefined : "Protected booking"}
          disabled={!original.canDelete || isDeleting}
          checked={original.canDelete && selectedIds.has(original.id)}
          onChange={(event) => {
            const select = event.currentTarget.checked;
            setSelectedIds((current) => {
              const next = new Set(current);
              if (select) next.add(original.id);
              else next.delete(original.id);
              return next;
            });
          }}
        />
      ),
    },
    {
      accessorKey: "userPhone",
      header: "User Phone",
    },
    {
      id: "trip",
      header: "Trip",
      cell: ({ row }) => (
        <Link href={`/trips/${row.original.tripId}`}>
          <Button className="p-0" variant="link">
            {row.original.trip.titleEn}
          </Button>
        </Link>
      ),
    },
    {
      id: "travelersCount",
      header: "Travelers Count",
      cell: ({ row }) => {
        const booking = row.original;
        const tickets = booking.ticketPriceSnapshot;
        if (!tickets || !("version" in tickets)) return <>
          {booking.adultsCount}
          {booking.childrenCount !== 0 && ` + ${booking.childrenCount} children`}
          {booking.infantsCount !== 0 && ` + ${booking.infantsCount} infants`}
        </>;
        return <div className="space-y-1">
          <div>{tickets.people} travelers · {tickets.seats} seats</div>
          <div className="font-medium">{((booking.totalPriceInCents ?? tickets.totalPriceInCents) / 100).toFixed(2)} {tickets.currency}</div>
          {tickets.items.map((item) => <div key={item.id} className="text-sm">
            {item.quantity} × {item.labels.en || item.label}{item.guests && ` · Travelers ${item.guests.join(", ")}`}
          </div>)}
        </div>;
      },
    },
    {
      id: "pickup",
      header: "Pickup area",
      cell: ({ row }) => {
        const pickup = row.original.pickupSnapshot;
        if (!pickup) return "—";
        return `${pickup.label} · ${(pickup.feeInCents / 100).toFixed(2)} ${pickup.currency}`;
      },
    },
    {
      accessorKey: "createdAt",
      header: "Created At",
      cell: ({ row }) => format(row.original.createdAt, "yyyy-MM-dd hh:mm a"),
    },
    {
      accessorKey: "bookingDate",
      header: "Booking Date",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge className={getStatusColor(row.original.status)}>
          {row.original.status.at(0)?.toUpperCase()}
          {row.original.status.slice(1)}
        </Badge>
      ),
    },
    {
      header: "Actions",
      cell: ({ row: { original: request } }) => (
        <div className="flex gap-2">
          {request.status === "pending" && (
            <>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  setSelectedBooking(request.id);
                  setSelectedOperation("cancel");
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setSelectedBooking(request.id);
                  setSelectedOperation("confirm");
                }}
              >
                Confirm
              </Button>
            </>
          )}
          {request.status === "accepted" && (
            <Button size="sm" onClick={() => markAsDone(request.id)}>
              Mark as Done
            </Button>
          )}
          <Button
            variant="destructive"
            size="icon"
            aria-label="Delete booking"
            disabled={!request.canDelete || isDeleting}
            onClick={() => {
              setSelectedBooking(request.id);
              setSelectedOperation("delete");
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <span className="text-sm text-muted-foreground">{selection.length} selected</span>
        <Button variant="outline" onClick={selectOldest} disabled={!eligible.length || isDeleting}>
          Select Oldest 50 Eligible
        </Button>
        <Button variant="destructive" onClick={() => setPendingDelete(selection)} disabled={!selection.length || isDeleting}>
          Delete Selected
        </Button>
      </div>
      <DataTable columns={columns} data={data ?? []} />
      <Dialog
        open={selectedBooking !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedBooking(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedOperation === "confirm"
                ? "Confirm request"
                : selectedOperation === "cancel"
                  ? "Cancel request"
                  : "Confirm Deletion"}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to {selectedOperation} this booking request
              ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedBooking(null)}>
              No
            </Button>
            <Button
              className="capitalize"
              variant={
                selectedOperation === "confirm" ? "default" : "destructive"
              }
              onClick={handleOperation}
            >
              {selectedOperation}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => {
        if (!open && !isDeleting) setPendingDelete(null);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {pendingDelete?.length} selected booking request(s)?</DialogTitle>
            <DialogDescription>
              This permanently removes the selected requests from booking history.
              Bookings scheduled for today or later and bookings with linked reviews or notification records are protected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={isDeleting} onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={isDeleting || !pendingDelete?.length} onClick={() => {
              if (pendingDelete?.length) deleteSelected(pendingDelete);
            }}>
              {isDeleting ? "Deleting…" : "Delete Selected"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
