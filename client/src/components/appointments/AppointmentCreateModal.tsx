// AppointmentCreateModal.tsx
// Book or edit an appointment. The visitor is picked from the list or entered inline (hosts
// cannot list visitors, so they always enter one; the server matches by email, then phone).
// Status is not edited here: approve / decline / cancel are row actions.
import React, { useCallback, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AsyncCombobox, { type ComboOption } from "@/components/common/AsyncCombobox";
import VisitorFields from "@/components/visitors/VisitorFields";
import { useAuth } from "@/contexts/AuthContext";
import visitorsService from "@/services/visitors.service";
import usersService from "@/services/users.service";
import type { Appointment, AppointmentFormData } from "@/types/appointment.types";
import type { Visitor, VisitorInput } from "@/types/visitor.types";
import { useSite } from "@/hooks/useSite";
import { toZonedInputValue, zonedInputToUtcIso, zoneLabel } from "@/lib/datetime";
import { emptyVisitor, visitorSchema, type VisitorFormValues } from "@/lib/validation";

interface AppointmentCreateModalProps {
  isOpen: boolean;
  editingAppointment: Appointment | null;
  onCancel: () => void;
  onSave: (appointment: AppointmentFormData) => void | Promise<void>;
}

type VisitorMode = "existing" | "new";

const schema = z
  .object({
    mode: z.enum(["existing", "new"]),
    visitorId: z.string(),
    // Checked in superRefine, only when entering a new visitor.
    visitor: z.custom<VisitorFormValues>(),
    hostId: z.string().min(1, "Choose a host"),
    purpose: z.string().trim().min(1, "Purpose is required").max(200, "Purpose is too long"),
    scheduledLocal: z.string().min(1, "Pick a date and time"),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "existing" && !v.visitorId) {
      ctx.addIssue({ code: "custom", path: ["visitorId"], message: "Choose a visitor" });
    }
    if (v.mode === "new") {
      const result = visitorSchema.safeParse(v.visitor);
      if (!result.success) {
        for (const issue of result.error.issues) {
          ctx.addIssue({ code: "custom", path: ["visitor", ...issue.path], message: issue.message });
        }
      }
    }
  });
type Values = z.infer<typeof schema>;

const visitorLabel = (v: Pick<Visitor, "fullname" | "firstname" | "lastname">) =>
  v.fullname || [v.firstname, v.lastname].filter(Boolean).join(" ");

/** Drops blank optional fields so the server stores nothing for them. */
const toVisitorInput = (values: VisitorFormValues): VisitorInput => {
  const parsed = visitorSchema.parse(values);
  return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== "")) as VisitorInput;
};

const AppointmentCreateModal: React.FC<AppointmentCreateModalProps> = ({
  isOpen,
  editingAppointment,
  onCancel,
  onSave,
}) => {
  const { user } = useAuth();
  // Hosts only book for themselves and cannot list visitors, so they always enter one.
  const isHost = user?.role === "host";
  const isEdit = !!editingAppointment;
  const status = editingAppointment?.status;
  const isClosed = status === "declined" || status === "cancelled";
  // The new host never agreed to an approved appointment: cancel and rebook instead.
  const hostLocked = isHost || status === "approved";

  const [visitorOption, setVisitorOption] = useState<ComboOption | null>(null);
  const [hostOption, setHostOption] = useState<ComboOption | null>(null);
  // The date-time input works in the site's zone; it is converted to UTC on save.
  const { timezone } = useSite();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { mode: "existing", visitorId: "", visitor: emptyVisitor, hostId: "", purpose: "", scheduledLocal: "" },
  });
  const submitting = form.formState.isSubmitting;
  const mode = useWatch({ control: form.control, name: "mode" });
  const hostId = useWatch({ control: form.control, name: "hostId" });

  // Prefill when opening
  useEffect(() => {
    if (!isOpen) return;
    if (editingAppointment) {
      const v = editingAppointment.visitorId;
      const h = editingAppointment.hostId;
      form.reset({
        mode: "existing",
        visitorId: v?.id ?? "",
        visitor: emptyVisitor,
        hostId: h?.id ?? "",
        purpose: editingAppointment.purpose,
        scheduledLocal: toZonedInputValue(editingAppointment.scheduledAt, timezone),
      });
      setVisitorOption(v ? { value: v.id, label: visitorLabel(v), description: v.email } : null);
      setHostOption(h ? { value: h.id, label: h.name, description: h.email } : null);
    } else {
      const self = user ? { value: user.id, label: user.name, description: user.email } : null;
      form.reset({
        mode: isHost ? "new" : "existing",
        visitorId: "",
        visitor: emptyVisitor,
        hostId: isHost && user ? user.id : "",
        purpose: "",
        scheduledLocal: "",
      });
      setVisitorOption(null);
      setHostOption(isHost ? self : null);
    }
  }, [isOpen, editingAppointment, user, isHost, timezone, form]);

  const fetchVisitors = useCallback(async (search: string): Promise<ComboOption[]> => {
    const { items } = await visitorsService.getAll({ search, limit: 10, sortColumn: "fullname", sortOrder: "asc" });
    return items.map((v) => ({
      value: v.id,
      label: visitorLabel(v),
      description: [v.email, v.company].filter(Boolean).join(" · "),
    }));
  }, []);

  const fetchHosts = useCallback(async (search: string): Promise<ComboOption[]> => {
    const { items } = await usersService.getHosts({ search, limit: 10, sortColumn: "name", sortOrder: "asc" });
    return items.map((u) => ({ value: u.id, label: u.name, description: u.email }));
  }, []);

  const onSubmit = async (values: Values) => {
    const common = {
      hostId: values.hostId,
      purpose: values.purpose.trim(),
      scheduledAt: zonedInputToUtcIso(values.scheduledLocal, timezone),
    };
    await onSave(
      values.mode === "new" && !isEdit
        ? { ...common, visitor: toVisitorInput(values.visitor) }
        : { ...common, visitorId: values.visitorId },
    );
  };

  const selfBooking = !!user && hostId === user.id;
  const bookingHint = isEdit
    ? null
    : !hostId
      ? null
      : selfBooking
        ? "You're the host, so it's approved right away and the visitor is emailed their check-in QR code."
        : `${hostOption?.label ?? "The host"} will be asked to approve it.`;

  return (
    <Dialog open={isOpen} onOpenChange={onCancel}>
      <ResponsiveDialogContent className="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Appointment" : "Book an Appointment"}</DialogTitle>
          {isClosed && (
            <DialogDescription>This appointment is {status} and can no longer be changed.</DialogDescription>
          )}
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <fieldset disabled={isClosed} className="space-y-4">
              {/* Visitor: pick one, or enter a new one */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Visitor</span>
                  {!isEdit && !isHost && (
                    <Tabs value={mode} onValueChange={(v) => form.setValue("mode", v as VisitorMode)}>
                      <TabsList className="h-8">
                        <TabsTrigger value="existing" className="text-xs">
                          Existing
                        </TabsTrigger>
                        <TabsTrigger value="new" className="text-xs">
                          New visitor
                        </TabsTrigger>
                      </TabsList>
                    </Tabs>
                  )}
                </div>

                {mode === "new" ? (
                  <>
                    <VisitorFields prefix="visitor" compact />
                    <p className="text-xs text-muted-foreground">
                      If a visitor with this email or phone already exists, they're reused.
                    </p>
                  </>
                ) : (
                  <FormField
                    control={form.control}
                    name="visitorId"
                    render={({ field, fieldState }) => (
                      <FormItem>
                        <AsyncCombobox
                          id="appointment-visitor"
                          queryKey="visitor-options"
                          fetchOptions={fetchVisitors}
                          value={field.value}
                          selected={visitorOption}
                          onChange={(option) => {
                            setVisitorOption(option);
                            field.onChange(option?.value ?? "");
                          }}
                          placeholder="Select a visitor"
                          searchPlaceholder="Search by name, email or company..."
                          emptyText="No visitors found."
                          invalid={!!fieldState.error}
                          disabled={isHost || isClosed}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>

              {/* Host */}
              <FormField
                control={form.control}
                name="hostId"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel htmlFor="appointment-host">Host</FormLabel>
                    <AsyncCombobox
                      id="appointment-host"
                      queryKey="host-options"
                      fetchOptions={fetchHosts}
                      value={field.value}
                      selected={hostOption}
                      onChange={(option) => {
                        setHostOption(option);
                        field.onChange(option?.value ?? "");
                      }}
                      placeholder="Select a host"
                      searchPlaceholder="Search by name or email..."
                      emptyText="No hosts found."
                      invalid={!!fieldState.error}
                      disabled={hostLocked || isClosed}
                    />
                    {bookingHint && <FormDescription>{bookingHint}</FormDescription>}
                    {isEdit && status === "approved" && !isHost && (
                      <FormDescription>To change the host, cancel this appointment and book a new one.</FormDescription>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="purpose"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Purpose</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter purpose of visit" maxLength={200} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Scheduled time, in the site's time zone */}
              <FormField
                control={form.control}
                name="scheduledLocal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date and time</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormDescription>
                      Site time ({timezone}, {zoneLabel(timezone)})
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </fieldset>

            <DialogFooter className="mt-6">
              <Button variant="outline" type="button" onClick={onCancel}>
                {isClosed ? "Close" : "Cancel"}
              </Button>
              {!isClosed && (
                <Button type="submit" className="gap-2" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>{isEdit ? "Update" : "Book"}</span>
                </Button>
              )}
            </DialogFooter>
          </form>
        </Form>
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default AppointmentCreateModal;
