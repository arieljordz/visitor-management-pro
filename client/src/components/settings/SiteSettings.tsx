// components/settings/SiteSettings.tsx
// Admin only: the site's name, address, time zone and badge label size.
import React, { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { faBuilding } from "@fortawesome/free-solid-svg-icons";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import AdminCard from "../ui/AdminCard";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "../ui/form";
import { useSite, siteQueryKey } from "@/hooks/useSite";
import sitesService from "@/services/sites.service";
import { errorMessage } from "@/lib/api";
import { formatDateTime, listTimeZones, zoneLabel } from "@/lib/datetime";
import { BADGE_LABEL_LABELS, BADGE_LABEL_SIZES, type SiteInput } from "@/types/site.types";

const schema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  address: z.string().trim().max(200),
  timezone: z.string().min(1, "Choose a time zone"),
  badgeLabelSize: z.enum(BADGE_LABEL_SIZES),
});
type Values = z.infer<typeof schema>;

const SiteSettings: React.FC = () => {
  const { site } = useSite();
  const queryClient = useQueryClient();
  const zones = useMemo(listTimeZones, []);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", address: "", timezone: "UTC", badgeLabelSize: "4x3" },
  });

  useEffect(() => {
    if (site) {
      form.reset({
        name: site.name,
        address: site.address ?? "",
        timezone: site.timezone,
        badgeLabelSize: site.badgeLabelSize,
      });
    }
  }, [site, form]);

  const selectedZone = form.watch("timezone");

  const onSubmit = async (values: Values) => {
    if (!site) return;
    // Send only what changed.
    const dirty = form.formState.dirtyFields;
    const payload = Object.fromEntries(
      Object.entries(values).filter(([k]) => dirty[k as keyof Values]),
    ) as SiteInput;
    try {
      const updated = await sitesService.update(site.id, payload);
      queryClient.setQueryData(siteQueryKey(site.id), updated);
      toast.success("Site settings saved.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not save the site settings."));
    }
  };

  if (!site) return null;

  return (
    <AdminCard title="Site" icon={faBuilding}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Site name</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="address"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Address</FormLabel>
                <FormControl>
                  <Input placeholder="Optional" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="timezone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Time zone</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a time zone" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="max-h-72">
                    {zones.map((zone) => (
                      <SelectItem key={zone} value={zone}>
                        {zone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormDescription>
                  All times are shown in this zone. Now: {formatDateTime(new Date(), selectedZone || "UTC")} (
                  {zoneLabel(selectedZone || "UTC")})
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="badgeLabelSize"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Badge label size</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {BADGE_LABEL_SIZES.map((size) => (
                      <SelectItem key={size} value={size}>
                        {BADGE_LABEL_LABELS[size]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormDescription>Used when printing visitor badges.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save site settings
          </Button>
        </form>
      </Form>
    </AdminCard>
  );
};

export default SiteSettings;
