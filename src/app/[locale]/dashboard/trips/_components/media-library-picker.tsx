"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, type RouterOutputs } from "@/trpc/react";
import Image from "next/image";
import { useDeferredValue, useState } from "react";

type LibraryImage = RouterOutputs["media"]["list"]["images"][number];

function imageIdentity(url: string) {
  const key = /^https:\/\/(?:utfs\.io|[a-z0-9-]+\.ufs\.sh)\/f\/([A-Za-z0-9_.~-]+)(?:\?type=image)?$/.exec(url)?.[1];
  return key ? `uploadthing:${key}` : `url:${url}`;
}

export function MediaLibraryPicker({
  attachedUrls,
  onSelect,
}: {
  attachedUrls: string[];
  onSelect: (urls: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [destinationId, setDestinationId] = useState<number>();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(new Map<string, LibraryImage>());
  const query = useDeferredValue(search);
  const media = api.media.list.useQuery({ search: query, destinationId, page }, { enabled: open });
  const destinations = api.media.destinations.useQuery(undefined, { enabled: open });
  const attached = new Set(attachedUrls.map(imageIdentity));

  function toggle(item: LibraryImage) {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(item.identity)) next.delete(item.identity);
      else next.set(item.identity, item);
      return next;
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next);
      if (!next) setSelected(new Map());
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">Select from Media Library</Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl flex-col">
        <DialogHeader>
          <DialogTitle>Media Library</DialogTitle>
          <DialogDescription>Select images to add to this tour’s gallery.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            aria-label="Search by filename or tour"
            placeholder="Search by filename or tour"
            maxLength={120}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
          <select
            aria-label="Filter by destination"
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={destinationId ?? ""}
            onChange={(e) => { setDestinationId(Number(e.target.value) || undefined); setPage(0); }}
          >
            <option value="">All destinations</option>
            {destinations.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div className="min-h-28 overflow-y-auto" aria-busy={media.isFetching}>
          {media.isError ? (
            <p role="alert">Could not load images. <Button type="button" variant="link" onClick={() => media.refetch()}>Retry</Button></p>
          ) : media.isPending ? <p role="status">Loading images…</p>
            : !media.data?.images.length ? <p role="status">No matching images.</p>
            : (
              <div className="grid grid-cols-2 gap-2 p-1 sm:grid-cols-4">
                {media.data.images.map((item) => (
                  <label key={item.identity} className="relative block overflow-hidden rounded-md border focus-within:ring-2 focus-within:ring-ring">
                    <Image src={item.url} alt="" width={180} height={126} sizes="180px" className="aspect-[10/7] w-full bg-muted object-cover" />
                    <span className="absolute left-1 top-1 rounded bg-background p-1">
                      <input type="checkbox" aria-label={item.filename}
                        checked={attached.has(item.identity) || selected.has(item.identity)}
                        disabled={attached.has(item.identity)}
                        onChange={() => toggle(item)}
                      />
                    </span>
                    <span className="block truncate px-2 py-1 text-xs" title={item.filename}>
                      {attached.has(item.identity) ? `Added · ${item.filename}` : item.filename}
                    </span>
                  </label>
                ))}
              </div>
            )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page + 1}</span>
          <Button type="button" variant="outline" size="sm" disabled={!media.data?.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
        <DialogFooter>
          <Button type="button" disabled={!selected.size} onClick={() => {
            onSelect([...selected.values()].filter((item) => !attached.has(item.identity)).map((item) => item.url));
            setSelected(new Map());
            setOpen(false);
          }}>Add selected images ({selected.size})</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
