"use client";

import type { DynamicPricingState } from "@/lib/dynamic-pricing";
import { DynamicPricingEditor, emptyDynamicPricing, validateEditorPricing } from "./dynamic-pricing-editor";
import { MultiSelect } from "@/components/multi-select";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCommonMutationResponse } from "@/hooks/use-common-mutation-response";
import { useToast } from "@/hooks/use-toast";
import { useUploadThing } from "@/hooks/use-upload-thing";
import { api } from "@/trpc/react";
import {
  getNoTripBadgeLabel,
  getTripBadgeLabel,
} from "@/lib/trip-badge-labels";
import {
  days,
  tripBadges,
  tripFormSchema,
  validateTripPrices,
  maxPartyPriceTiers,
} from "@/validators/trip-schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { type FormEvent, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useLocale } from "next-intl";
import { RichTextEditor } from "./rich-text-editor";
import UploadFilesField, { AssetFile } from "./upload-files-field";
import { usePricingEdits } from "./use-pricing-edits";
import { TicketPricingEditor } from "./ticket-pricing-editor";
import {
  UploadProgressDialog,
  type FileWithProgress,
} from "./upload-progress-dialog";

const clientFormSchema = tripFormSchema.omit({ assets: true });

type TripFormValues = z.infer<typeof clientFormSchema>;

function describeSaveIssue({ path, message }: z.ZodIssue) {
  const [field, indexOrPlan, section, categoryIndex, detail, rateField, tier] = path;
  if (field === "partyPricesInCents") {
    const size = typeof indexOrPlan === "number" ? `, group size ${indexOrPlan + 1}` : "";
    return `USD party pricing${size} — ${message}`;
  }
  if (field === "ticketPricing" && indexOrPlan === "package") return `Package Pricing — ${message}`;
  if (field === "ticketPricing") {
    const language = indexOrPlan === "ru" ? "Русский" : "English / Deutsch";
    const category = typeof categoryIndex === "number" ? `, category ${categoryIndex + 1}` : "";
    const name = detail === "labels" && typeof rateField === "string" ? `, ${rateField.toUpperCase()} name` : "";
    const size = typeof tier === "number" ? `, group size ${tier + 1}` : "";
    const capacity = section === "capacity" ? ", maximum counted travelers" : "";
    return `Ticket pricing (${language}${category}${name}${size}${capacity}) — ${message}`;
  }
  const label = String(field ?? "Trip").replace(/([a-z])([A-Z])/g, "$1 $2");
  return `${label[0]!.toUpperCase()}${label.slice(1)} — ${message}`;
}

interface TripFormProps {
  id?: number;
  initialData?: Partial<TripFormValues & DynamicPricingState & { assets: string[]; updatedAt: Date | null; legacyPricingSaved: boolean }>;
}

export function TripForm({ initialData, id }: TripFormProps) {
  const locale = useLocale();
  const { data: destinations, isLoading: isDestinationsLoading } =
    api.destination.adminList.useQuery();
  const { data: tripFeatures, isLoading: isTripFeaturesLoading } =
    api.tripFeature.adminList.useQuery();
  const { data: tripTypes, isLoading: isTripTypesLoading } =
    api.tripType.list.useQuery();

  const { invalidate } = api.useUtils().trip.adminList;

  const mutationResponse = useCommonMutationResponse(
    "/dashboard/trips",
    invalidate,
  );
  const { mutate: update } = api.trip.adminUpdate.useMutation(mutationResponse);
  const [pricingSystem, setPricingSystem] = useState(initialData?.pricingSystem ?? "dynamic_v2");
  const [pricingTab, setPricingTab] = useState(pricingSystem);
  const [pricingUpdatedAt, setPricingUpdatedAt] = useState(initialData?.updatedAt ?? null);
  const pricingEdits = usePricingEdits(id, initialData?.dynamicPricingDraft ?? initialData?.dynamicPricing ??
    emptyDynamicPricing(initialData?.manualQuote));
  const { pricing } = pricingEdits;
  const { mutate: create, isPending: creating } = api.trip.adminCreate.useMutation({
    ...mutationResponse,
    onSuccess: (result) => {
      pricingEdits.commit();
      mutationResponse.onSuccess(result);
    },
  });
  const [pricingStatus, setPricingStatus] = useState(initialData?.dynamicPricingDraft ? "Draft saved" :
    initialData?.pricingRevision ? "Dynamic Tickets V2 active" : id && pricingSystem === "legacy" ? "Legacy Pricing active" : "Draft");
  const { mutate: savePricing, isPending: savingPricing } = api.trip.adminSavePricing.useMutation({
    onSuccess: (result, variables) => {
      pricingEdits.commit(result.dynamicPricingDraft ?? result.dynamicPricing ?? pricing);
      setPricingSystem(result.pricingSystem);
      setPricingUpdatedAt(result.updatedAt);
      setPricingStatus(variables.change.action === "draft" ? "Draft saved" :
        result.pricingSystem === "legacy" ? "Legacy Pricing restored" : "Dynamic Tickets V2 active");
      if (variables.change.action === "restore") setPricingTab("legacy");
      void invalidate();
    },
    onError: (error) => setSaveIssues(error.message.split("\n")),
  });

  function applyPricing(action: "draft" | "activate" | "restore") {
    if (!id) return;
    if (action === "restore" && pricingEdits.dirty) {
      setSaveIssues(["Save Draft or discard your pricing edits before restoring Legacy Pricing."]);
      return;
    }
    const issues = action === "restore" ? [] : validateEditorPricing(pricing, action === "activate");
    setSaveIssues(issues);
    if (issues.length) return;
    savePricing({ id, updatedAt: pricingUpdatedAt, change: action === "restore" ? { action } : { action, pricing } });
  }

  const [saveIssues, setSaveIssues] = useState<string[]>([]);
  const [currentUploadingFileIndex, setCurrentUploadingFileIndex] = useState(0);
  const [filesWithProgress, setFilesWithProgress] = useState<
    FileWithProgress[]
  >([]);
  const [progressDialogOpen, setProgressDialogOpen] = useState(false);
  const [assets, setAssets] = useState<AssetFile[]>(
    initialData?.assets?.map((asset) => ({
      preview: asset,
      // as we mentioned in the `trip` table schema
      // each asset url has a query param at the end
      // refers to the type
      isVideo: asset.endsWith("?type=video"),
      isInitialData: true,
    })) ?? [],
  );
  const { toast } = useToast();

  const { startUpload, isUploading } = useUploadThing("fileUploader", {
    onClientUploadComplete: () => {
      toast({
        title: "Upload complete",
        description: "All files have been uploaded successfully.",
      });

      // Mark all files as complete
      setFilesWithProgress((current) =>
        current.map((file) => ({
          ...file,
          progress: 100,
          complete: true,
        })),
      );

      // Only close dialog on success after a short delay
      setTimeout(() => {
        setProgressDialogOpen(false);
        setFilesWithProgress([]);
        setCurrentUploadingFileIndex(0);
      }, 1000);
    },
    onUploadError: (error) => {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: error.message || "Something went wrong with the upload.",
      });

      // Mark current file as having an error
      setFilesWithProgress((current) =>
        current.map((file, index) =>
          index === currentUploadingFileIndex
            ? { ...file, error: error.message || "Upload failed" }
            : file,
        ),
      );
    },
    onUploadProgress: (progress) => {
      setFilesWithProgress((current) =>
        current.map((file, index) => {
          if (index === currentUploadingFileIndex) {
            const isComplete = progress === 100;

            // If this file is complete, increment the current file index
            if (isComplete && index === currentUploadingFileIndex) {
              setCurrentUploadingFileIndex((prev) => prev + 1);
            }

            return {
              ...file,
              progress,
              complete: isComplete,
            };
          }
          return file;
        }),
      );
    },
  });

  // Calculate overall progress based on all files
  const overallProgress = filesWithProgress.length
    ? filesWithProgress.reduce((acc, file) => acc + file.progress, 0) /
      filesWithProgress.length
    : 0;

  useEffect(() => {
    return () => {
      assets.forEach((f) => {
        if (!f.isInitialData) {
          URL.revokeObjectURL(f.preview);
        }
      });
    };
  }, []);

  // Define form with default values
  const form = useForm<TripFormValues>({
    resolver: zodResolver(clientFormSchema.superRefine((values, ctx) => validateTripPrices(values, ctx, pricingSystem === "dynamic_v2"))),
    defaultValues: {
      slug: initialData?.slug || "",
      titleEn: initialData?.titleEn || "",
      titleRu: initialData?.titleRu || "",
      titleTr: initialData?.titleTr || "",
      titleDe: initialData?.titleDe || "",
      descriptionEn: initialData?.descriptionEn || "",
      descriptionRu: initialData?.descriptionRu || "",
      descriptionTr: initialData?.descriptionTr || "",
      descriptionDe: initialData?.descriptionDe || "",
      longDescriptionEn: initialData?.longDescriptionEn || "",
      longDescriptionRu: initialData?.longDescriptionRu || "",
      longDescriptionTr: initialData?.longDescriptionTr || "",
      longDescriptionDe: initialData?.longDescriptionDe || "",
      features: initialData?.features || [],
      travelTime: initialData?.travelTime || "00:00",
      destinationId: initialData?.destinationId || ("" as any),
      adultPrice: initialData?.adultPrice || 0,
      englishAdultPrice: initialData?.englishAdultPrice,
      originalPrice: initialData?.originalPrice,
      childPrice: initialData?.childPrice || 0,
      childAge: initialData?.childAge || "",
      infantAge: initialData?.infantAge || "",
      availableDays: initialData?.availableDays || [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ],
      duration: initialData?.duration || "",
      isAvailable: initialData?.isAvailable ?? false,
      isFeatured: initialData?.isFeatured || false,
      serviceFormat: initialData?.serviceFormat ?? null,
      isVip: initialData?.isVip ?? false,
      featuredOnHomepage: initialData?.featuredOnHomepage ?? false,
      isRecommended: initialData?.isRecommended ?? false,
      manualQuote: initialData?.manualQuote ?? false,
      ticketPricing: initialData?.ticketPricing ?? null,
      pickupAreas: initialData?.pickupAreas ?? [],
      partyPricesInCents: initialData?.partyPricesInCents ?? [],
      badge: initialData?.badge ?? null,
      isConfirmationRequired: initialData?.isConfirmationRequired || false,
      tripTypes: initialData?.tripTypes || [],
      // pickup and place of return
      pickupPointEn: initialData?.pickupPointEn || "",
      pickupPointRu: initialData?.pickupPointRu || "",
      pickupPointTr: initialData?.pickupPointTr || "",
      pickupPointDe: initialData?.pickupPointDe || "",
      placeOfReturnEn: initialData?.placeOfReturnEn || "",
      placeOfReturnRu: initialData?.placeOfReturnRu || "",
      placeOfReturnTr: initialData?.placeOfReturnTr || "",
      placeOfReturnDe: initialData?.placeOfReturnDe || "",
      // size of trip
      sizeOfTrip: initialData?.sizeOfTrip || "",
    },
  });

  const getAssets = async () => {
    const files = assets
      .filter((asset) => !asset.isInitialData)
      // here we wrote `as unknown as File` because when the file is not in the initial data
      // it will be a File object also
      .map((asset) => asset as unknown as File);

    if (files.length === 0) return assets.map((asset) => asset.preview);

    const selectedFiles = files.map((file) => ({
      file,
      progress: 0,
    }));

    setFilesWithProgress(selectedFiles);
    setCurrentUploadingFileIndex(0);
    setProgressDialogOpen(true);

    const uploaded = await startUpload(files);
    if (!uploaded || uploaded.length !== files.length) {
      throw new Error("Some files could not be uploaded.");
    }

    const uploadedAssets = new Map<AssetFile, AssetFile>();
    files.forEach((file, index) => {
      const original = file as unknown as AssetFile;
      uploadedAssets.set(original, {
        preview: `${uploaded[index]!.url}?type=${original.isVideo ? "video" : "image"}`,
        isVideo: original.isVideo,
        isInitialData: true,
      });
    });
    setAssets((current) => current.map((asset) => uploadedAssets.get(asset) ?? asset));
    return assets.map((asset) => (uploadedAssets.get(asset) ?? asset).preview);
  };

  const handleSubmit = async (value: TripFormValues, activate = false) => {
    const issues = id || pricingSystem === "legacy" ? [] : validateEditorPricing(pricing, activate);
    setSaveIssues(issues);
    if (issues.length) return;
    try {
      // Ensure slug is properly formatted
      const formattedValue = {
        ...value,
        // Ensure slug is trimmed and in lowercase with hyphens
        slug: value.slug.trim().toLowerCase().replace(/\s+/g, "-"),
      };
      const submitValue = {
        ...formattedValue,
      };

      const assets = await getAssets();

      if (assets.length === 0) {
        toast({
          variant: "destructive",
          title: "Invalid Assets",
          description: "You must provide at least one asset for your trip",
        });
        return;
      }

      if (initialData && id) {
        await update({
          ...submitValue,
          id,
          pricingSystem,
          assets,
        });
      } else {
        await create({
          ...submitValue,
          assets,
          pricing,
          pricingSystem,
          activate,
        });
      }
    } catch (error) {
      console.error("Error submitting form:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description:
          "An error occurred while saving the trip. Please try again.",
      });
    }
  };

  const showFormIssues = () => {
    const schema = clientFormSchema.superRefine((values, ctx) => validateTripPrices(values, ctx, pricingSystem === "dynamic_v2"));
    const result = schema.safeParse(form.getValues());
    setSaveIssues(result.success ? [] : result.error.issues.map(describeSaveIssue));
  };

  function submitTrip(event: FormEvent<HTMLFormElement>) {
    if ((id || pricingSystem === "legacy") && pricingEdits.dirty) {
      event.preventDefault();
      setSaveIssues(["Save or discard your pricing edits before using Save Trip."]);
      return;
    }
    void form.handleSubmit((values) => handleSubmit(values), showFormIssues)(event);
  }

  return (
    <Form {...form}>
      <form onSubmit={submitTrip} className="space-y-8" noValidate>
        {/* Slug */}
        <FormField
          control={form.control}
          name="slug"
          rules={{
            required: "Slug is required",
            pattern: {
              value: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
              message:
                "Slug must be a valid URL slug (lowercase letters, numbers, and hyphens only)",
            },
            minLength: {
              value: 3,
              message: "Slug must be at least 3 characters long",
            },
            maxLength: {
              value: 50,
              message: "Slug must be less than 50 characters",
            },
          }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Slug</FormLabel>
              <FormControl>
                <div className="relative">
                  <Input
                    placeholder="my-awesome-trip"
                    {...field}
                    onChange={(e) => {
                      // Automatically format the slug as user types
                      const value = e.target.value
                        .toLowerCase()
                        .replace(/\s+/g, "-")
                        .replace(/[^a-z0-9-]/g, "");
                      field.onChange(value);
                    }}
                  />
                </div>
              </FormControl>
              <FormDescription>
                A URL-friendly version of the title. Only lowercase letters,
                numbers, and hyphens are allowed.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* English Title */}
          <FormField
            control={form.control}
            name="titleEn"
            render={({ field }) => (
              <FormItem>
                <FormLabel>English Title</FormLabel>
                <FormControl>
                  <Input placeholder="Enter English title" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Russian Title */}
          <FormField
            control={form.control}
            name="titleRu"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Russian Title</FormLabel>
                <FormControl>
                  <Input placeholder="Enter Russian title" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* turkish Title */}
          <FormField
            control={form.control}
            name="titleTr"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Turkish Title</FormLabel>
                <FormControl>
                  <Input placeholder="Enter Turkish title" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="titleDe"
            render={({ field }) => (
              <FormItem>
                <FormLabel>German Title (optional)</FormLabel>
                <FormControl>
                  <Input placeholder="Enter German title" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* English Description */}
          <FormField
            control={form.control}
            name="descriptionEn"
            render={({ field }) => (
              <FormItem>
                <FormLabel>English Description</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Enter English description"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Russian Description */}
          <FormField
            control={form.control}
            name="descriptionRu"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Russian Description</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Enter Russian description"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Turkish Description */}
          <FormField
            control={form.control}
            name="descriptionTr"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Turkish Description</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Enter Turkish description"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="descriptionDe"
            render={({ field }) => (
              <FormItem>
                <FormLabel>German Description (optional)</FormLabel>
                <FormControl>
                  <Textarea placeholder="Enter German description" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* English Long Description */}
          <FormField
            control={form.control}
            name="longDescriptionEn"
            render={({ field }) => (
              <FormItem className="col-span-1 md:col-span-2">
                <FormLabel>English Long Description</FormLabel>
                <FormControl>
                  <RichTextEditor
                    placeholder="Enter detailed English description"
                    content={field.value}
                    setContent={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Russian Long Description */}
          <FormField
            control={form.control}
            name="longDescriptionRu"
            render={({ field }) => (
              <FormItem className="col-span-1 md:col-span-2">
                <FormLabel>Russian Long Description</FormLabel>
                <FormControl>
                  <RichTextEditor
                    placeholder="Enter detailed Russian description"
                    content={field.value}
                    setContent={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Turkish Long Description */}
          <FormField
            control={form.control}
            name="longDescriptionTr"
            render={({ field }) => (
              <FormItem className="col-span-1 md:col-span-2">
                <FormLabel>Turkish Long Description</FormLabel>
                <FormControl>
                  <RichTextEditor
                    placeholder="Enter detailed Turkish description"
                    content={field.value}
                    setContent={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="longDescriptionDe"
            render={({ field }) => (
              <FormItem className="col-span-1 md:col-span-2">
                <FormLabel>German Long Description (optional)</FormLabel>
                <FormControl>
                  <RichTextEditor
                    placeholder="Enter detailed German description"
                    content={field.value || ""}
                    setContent={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Features */}
          <FormField
            control={form.control}
            name="features"
            render={({ field }) => (
              <FormItem className="col-span-1 md:col-span-2">
                <FormLabel>Features</FormLabel>
                <FormControl>
                  <MultiSelect
                    disabled={isTripFeaturesLoading}
                    options={
                      tripFeatures?.map((f) => ({
                        label: f.contentEn,
                        value: f.id.toString(),
                      })) ?? []
                    }
                    defaultValue={field.value?.map((v) => v.toString())}
                    onValueChange={(value) => field.onChange(value.map(Number))}
                    placeholder="Select features"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Asset URLs */}
          <UploadFilesField assets={assets} setAssets={setAssets} />
          <UploadProgressDialog
            open={progressDialogOpen}
            setOpen={setProgressDialogOpen}
            files={filesWithProgress}
            isUploading={isUploading}
            overallProgress={overallProgress}
          />

          {/* Available Days */}
          <FormField
            control={form.control}
            name="availableDays"
            render={({ field }) => (
              <FormItem className="col-span-1 md:col-span-2">
                <FormLabel>Available Days</FormLabel>
                <FormControl>
                  <ToggleGroup
                    variant="outline"
                    className="justify-start"
                    defaultValue={field.value}
                    onValueChange={field.onChange}
                    type="multiple"
                  >
                    {days.map((day) => (
                      <ToggleGroupItem value={day} key={day}>
                        {day}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Travel Time */}
          <FormField
            control={form.control}
            name="travelTime"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Travel Time</FormLabel>
                <FormControl>
                  <Input type="time" placeholder="HH:MM" {...field} />
                </FormControl>
                <FormDescription>Format: HH:MM</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Duration */}
          <FormField
            control={form.control}
            name="duration"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Duration</FormLabel>
                <FormControl>
                  <Input placeholder="Enter Duration" {...field} />
                </FormControl>
                <FormDescription>
                  Use <span className="text-foreground">day</span>,{" "}
                  <span className="text-foreground">days</span>,{" "}
                  <span className="text-foreground">hour</span> and{" "}
                  <span className="text-foreground">hours</span> for
                  translation, (e.g. 1 day, 3 hours)
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Size of trip */}
          <FormField
            control={form.control}
            name="sizeOfTrip"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Size of Trip</FormLabel>
                <FormControl>
                  <Input placeholder="Enter Size of Trip" {...field} />
                </FormControl>
                <FormDescription>
                  Use <span className="text-foreground">person</span>,{" "}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Destination ID */}
          <FormField
            control={form.control}
            name="destinationId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Destination</FormLabel>
                <Select
                  onValueChange={(value) =>
                    field.onChange(Number.parseInt(value))
                  }
                  defaultValue={field.value.toString()}
                  disabled={isDestinationsLoading}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select destination" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {destinations?.map((destination) => (
                      <SelectItem
                        key={destination.id}
                        value={destination.id.toString()}
                      >
                        {`${destination.country.nameEn}, ${destination.nameEn}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Trip Type */}
          <FormField
            control={form.control}
            name="tripTypes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Trip Types</FormLabel>
                <FormControl>
                  <MultiSelect
                    disabled={isTripTypesLoading}
                    options={
                      tripTypes?.map((f) => ({
                        label: f.nameEn,
                        value: f.id.toString(),
                      })) ?? []
                    }
                    defaultValue={field.value?.map((v) => v.toString())}
                    onValueChange={(value) => field.onChange(value.map(Number))}
                    placeholder="Select trip types"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* English Pickup Point */}
          <FormField
            control={form.control}
            name="pickupPointEn"
            render={({ field }) => (
              <FormItem>
                <FormLabel>English Pickup Point</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    placeholder="Enter English pickup point"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Russian Pickup Point */}
          <FormField
            control={form.control}
            name="pickupPointRu"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Russian Pickup Point</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    placeholder="Enter Russian pickup point"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Turkish Pickup Point */}
          <FormField
            control={form.control}
            name="pickupPointTr"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Turkish Pickup Point</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    placeholder="Enter Turkish pickup point"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="pickupPointDe"
            render={({ field }) => (
              <FormItem>
                <FormLabel>German Pickup Point (optional)</FormLabel>
                <FormControl>
                  <Input placeholder="Enter German pickup point" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* English Place of Return */}
          <FormField
            control={form.control}
            name="placeOfReturnEn"
            render={({ field }) => (
              <FormItem>
                <FormLabel>English Place of Return</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    placeholder="Enter English place of return"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Russian Place of Return */}
          <FormField
            control={form.control}
            name="placeOfReturnRu"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Russian Place of Return</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    placeholder="Enter Russian place of return"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Turkish Place of Return */}
          <FormField
            control={form.control}
            name="placeOfReturnTr"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Turkish Place of Return</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    placeholder="Enter Turkish place of return"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="placeOfReturnDe"
            render={({ field }) => (
              <FormItem>
                <FormLabel>German Place of Return (optional)</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Enter German place of return"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Is it available */}
          <FormField
            control={form.control}
            name="isAvailable"
            render={({ field }) => (
              <FormItem className="-mt-2 flex items-center gap-2">
                <FormControl>
                  <Switch
                    className="mt-2"
                    name={field.name}
                    ref={field.ref}
                    disabled={field.disabled}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel>Available</FormLabel>
              </FormItem>
            )}
          />

          {/* Is it featured */}
          <FormField
            control={form.control}
            name="isFeatured"
            render={({ field }) => (
              <FormItem className="-mt-2 flex items-center gap-2">
                <FormControl>
                  <Switch
                    className="mt-2"
                    name={field.name}
                    ref={field.ref}
                    disabled={field.disabled}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel>Featured</FormLabel>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="serviceFormat"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tour format</FormLabel>
                <Select
                  value={field.value ?? "unclassified"}
                  onValueChange={(value) =>
                    field.onChange(value === "unclassified" ? null : value)
                  }
                >
                  <FormControl>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="unclassified">Unclassified</SelectItem>
                    <SelectItem value="group">Group</SelectItem>
                    <SelectItem value="private">Private</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          {([
            ["isVip", "VIP"],
            ["featuredOnHomepage", "Featured on homepage"],
            ["isRecommended", "Recommended Tour"],
          ] as const).map(([name, label]) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Switch
                      checked={field.value ?? false}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel>{label}</FormLabel>
                </FormItem>
              )}
            />
          ))}

          <FormField control={form.control} name="pickupAreas" render={({ field }) => {
            const areas = field.value ?? [];
            const primary = form.watch("destinationId");
            if (!areas.length && form.watch("serviceFormat") !== "private" && !form.watch("isVip")) return <></>;
            return (
              <FormItem className="space-y-3 rounded-lg border p-4">
                <FormLabel>Additional pickup areas</FormLabel>
                <FormDescription>The primary destination is included. Additional fees apply once per group. Zero means free.</FormDescription>
                <select className="w-full rounded-md border bg-background p-2" value=""
                  onChange={(event) => {
                    const destinationId = Number(event.target.value);
                    if (destinationId && areas.length < 100) field.onChange([...areas, { destinationId, usdCents: 0, eurCents: 0 }]);
                  }}>
                  <option value="">Add an existing destination</option>
                  {destinations?.filter(({ id }) => id !== primary && !areas.some((area) => area.destinationId === id))
                    .map((item) => <option key={item.id} value={item.id}>{item.country.nameEn} · {item.nameEn}</option>)}
                </select>
                {areas.map((area, index) => (
                  <div key={area.destinationId} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
                    <span className="font-medium sm:col-span-2">
                      {destinations?.find(({ id }) => id === area.destinationId)?.nameEn ?? area.destinationId}
                    </span>
                    {([["usdCents", "USD"], ["eurCents", "EUR"]] as const).map(([key, currency]) => (
                      <label key={key} className="grid gap-1">Fee ({currency})
                        <Input type="number" min={0} max={10000} step={0.01} value={area[key] / 100}
                          onChange={(event) => field.onChange(areas.map((item, i) =>
                            i === index ? { ...item, [key]: Math.round(Number(event.target.value) * 100) } : item))} />
                      </label>
                    ))}
                    <Button type="button" variant="outline" onClick={() => field.onChange(areas.filter((_, i) => i !== index))}>Remove</Button>
                  </div>
                ))}
                <FormMessage />
              </FormItem>
            );
          }} />

          {/* Promotional badge */}
          <FormField
            control={form.control}
            name="badge"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Trip Badge</FormLabel>
                <Select
                  value={field.value ?? "none"}
                  onValueChange={(value) =>
                    field.onChange(value === "none" ? null : value)
                  }
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a badge" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="none">
                      {getNoTripBadgeLabel(locale)}
                    </SelectItem>
                    {tripBadges.map((badge) => (
                      <SelectItem key={badge} value={badge}>
                        {getTripBadgeLabel(badge, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Is confirmation action required */}
          <FormField
            control={form.control}
            name="isConfirmationRequired"
            render={({ field }) => (
              <FormItem className="-mt-2 flex items-center gap-2">
                <FormControl>
                  <Switch
                    className="mt-2"
                    name={field.name}
                    ref={field.ref}
                    disabled={field.disabled}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel>Required Confirmation</FormLabel>
              </FormItem>
            )}
          />
        </div>

        <section id="pricing" className="space-y-4 rounded-xl border p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Pricing &amp; Tickets</h3>
            <span role="status" className="text-sm text-muted-foreground">{pricingStatus}</span>
          </div>
          {(!id || pricingSystem === "legacy") && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Pricing system">
              <Button type="button" variant={pricingTab === "legacy" ? "default" : "outline"}
                aria-pressed={pricingTab === "legacy"} onClick={() => { if (!id) setPricingSystem("legacy"); setPricingTab("legacy"); }}>Legacy Pricing</Button>
              <Button type="button" variant={pricingTab === "dynamic_v2" ? "default" : "outline"}
                aria-pressed={pricingTab === "dynamic_v2"} onClick={() => { if (!id) setPricingSystem("dynamic_v2"); setPricingTab("dynamic_v2"); }}>Dynamic Tickets V2</Button>
            </div>
          )}
          {pricingEdits.dirty && <div className="flex flex-wrap items-center gap-2 text-sm">
            <p role="status">{pricingEdits.recovered ? "Unsaved pricing edits recovered in this tab." : "Unsaved pricing edits"}</p>
            <Button type="button" variant="outline" size="sm" disabled={savingPricing || creating}
              onClick={() => { pricingEdits.discard(); setSaveIssues([]); }}>Discard pricing edits</Button>
          </div>}
          {pricingTab === "legacy" ? <div className="grid gap-4 sm:grid-cols-2">
            <FormField control={form.control} name="manualQuote" render={({ field }) => (
              <FormItem className="flex items-center gap-2 sm:col-span-2">
                <FormControl><Switch checked={field.value ?? false} onCheckedChange={field.onChange} /></FormControl>
                <FormLabel>Price on Request</FormLabel>
              </FormItem>
            )} />
          {/* Russian Price */}
          <FormField
            control={form.control}
            name="adultPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Russian Price (USD)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Enter price"
                    {...field}
                    onChange={(e) =>
                      field.onChange(Number(e.target.value) || "")
                    }
                  />
                </FormControl>
                <FormDescription>
                  Existing Russian price used by the booking system.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* English Price */}
          <FormField
            control={form.control}
            name="englishAdultPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>English Price (EUR)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Enter English price"
                    value={field.value ?? ""}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ""
                          ? undefined
                          : Number(event.target.value),
                      )
                    }
                  />
                </FormControl>
                <FormDescription>
                  Enter the English EUR price manually. No currency conversion
                  is applied.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Original Price */}
          <FormField
            control={form.control}
            name="originalPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Original Price (Optional)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Leave empty when there is no discount"
                    value={field.value ?? ""}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ""
                          ? undefined
                          : Number(event.target.value),
                      )
                    }
                  />
                </FormControl>
                <FormDescription>
                  Must be greater than the Sale Price when provided.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Child Trip Price */}
          <FormField
            control={form.control}
            name="childPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Child Price</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Enter price"
                    {...field}
                    onChange={(e) =>
                      field.onChange(Number(e.target.value) || "")
                    }
                  />
                </FormControl>
                <FormDescription>Enter the price (e.g. 10.00)</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Child Age */}
          <FormField
            control={form.control}
            name="childAge"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Child Age</FormLabel>
                <FormControl>
                  <Input placeholder="Enter age" {...field} />
                </FormControl>
                <FormDescription>
                  Enter the age or keep it empty if child is not included in the
                  trip plan
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Infant Age */}
          <FormField
            control={form.control}
            name="infantAge"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Infant Age</FormLabel>
                <FormControl>
                  <Input placeholder="Enter age" {...field} />
                </FormControl>
                <FormDescription>
                  Enter the age or keep it empty if infant is not included in
                  the trip plan
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="partyPricesInCents"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Party prices (USD per person)</FormLabel>
                <FormControl>
                  <Input
                    defaultValue={field.value?.map((amount) => amount / 100).join(", ")}
                    placeholder="75, 40, 30, 25"
                    onChange={(event) => {
                      const value = event.target.value.trim();
                      field.onChange(value ? value.split(",").map((entry) => entry.trim() ? Math.round(Number(entry) * 100) : NaN) : []);
                    }}
                    onBlur={field.onBlur}
                  />
                </FormControl>
                <FormDescription>Enter up to {maxPartyPriceTiers} prices, one per party size starting at one. Leave blank for standard prices.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField control={form.control} name="ticketPricing" render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <TicketPricingEditor value={field.value} onChange={field.onChange}
                privateOrVip={form.watch("serviceFormat") === "private" || !!form.watch("isVip")}
                adultPrice={form.watch("adultPrice")} englishAdultPrice={form.watch("englishAdultPrice")} />
            </FormItem>
          )} />

          </div> : <>
            <fieldset disabled={savingPricing || creating} className="min-w-0">
              <DynamicPricingEditor value={pricing} onChange={pricingEdits.edit} />
            </fieldset>
            <div className="flex flex-wrap gap-2">
              {id ? <>
                <Button type="button" variant="outline" disabled={savingPricing} onClick={() => applyPricing("draft")}>Save Draft</Button>
                <Button type="button" disabled={savingPricing} onClick={() => applyPricing("activate")}>Save &amp; Activate</Button>
                {pricingSystem === "dynamic_v2" && initialData?.legacyPricingSaved && (
                  <Button type="button" variant="outline" disabled={savingPricing} onClick={() => applyPricing("restore")}>Restore Legacy Pricing</Button>
                )}
              </> : (
                <Button type="button" onClick={form.handleSubmit((values) => handleSubmit(values, true), showFormIssues)}>
                  Save &amp; Activate
                </Button>
              )}
            </div>
          </>}
        </section>

        {saveIssues.length > 0 && (
          <div role="alert" className="space-y-1 text-sm text-destructive">
            <p className="font-medium">Fix these fields to save the trip:</p>
            <ul className="list-disc space-y-1 pl-5">
              {saveIssues.map((issue, index) => <li key={index}>{issue}</li>)}
            </ul>
          </div>
        )}
        <Button type="submit" disabled={savingPricing || creating} className="w-full md:w-auto">
          {id || pricingSystem === "legacy" ? "Save Trip" : "Save Draft"}
        </Button>
      </form>
    </Form>
  );
}
