// components/frontDesk/WalkInDialog.tsx
// Record a walk-in: a visitor found in the search, or new details (the server reuses a
// visitor with the same email or phone), plus the host and purpose. Checks in at once.
import React, { useCallback, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import AsyncCombobox, { type ComboOption } from "@/components/common/AsyncCombobox";
import VisitorFields from "@/components/visitors/VisitorFields";
import usersService from "@/services/users.service";
import { emptyVisitor, visitorSchema, type VisitorFormValues } from "@/lib/validation";
import type { Visitor, VisitorInput } from "@/types/visitor.types";
import type { WalkInPayload } from "@/types/visit.types";

const schema = z
  .object({
    mode: z.enum(["existing", "new"]),
    visitorId: z.string(),
    visitor: z.custom<VisitorFormValues>(),
    hostId: z.string().min(1, "Choose a host"),
    purpose: z.string().trim().min(1, "Purpose is required").max(200, "Purpose is too long"),
  })
  .superRefine((v, ctx) => {
    if (v.mode !== "new") return;
    const result = visitorSchema.safeParse(v.visitor);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({ code: "custom", path: ["visitor", ...issue.path], message: issue.message });
      }
    }
  });
type Values = z.infer<typeof schema>;

const visitorName = (v: Visitor) => v.fullname || `${v.firstname} ${v.lastname}`;

/** "Jane van Dyke" → first "Jane", last "van Dyke": a head start when nobody matched. */
const splitName = (text: string): Pick<VisitorFormValues, "firstname" | "lastname"> => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || /[@\d]/.test(text)) return { firstname: "", lastname: "" };
  return { firstname: words[0], lastname: words.slice(1).join(" ") };
};

const toVisitorInput = (values: VisitorFormValues): VisitorInput => {
  const parsed = visitorSchema.parse(values);
  return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== "")) as VisitorInput;
};

interface WalkInDialogProps {
  isOpen: boolean;
  /** A visitor picked from the search results, if any. */
  visitor?: Visitor | null;
  /** What was typed in the search box, used to prefill a new visitor's name. */
  searchText?: string;
  onCancel: () => void;
  onSubmit: (payload: WalkInPayload) => Promise<void>;
}

const WalkInDialog: React.FC<WalkInDialogProps> = ({ isOpen, visitor, searchText = "", onCancel, onSubmit }) => {
  const [hostOption, setHostOption] = useState<ComboOption | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { mode: "new", visitorId: "", visitor: emptyVisitor, hostId: "", purpose: "" },
  });
  const mode = useWatch({ control: form.control, name: "mode" });
  const submitting = form.formState.isSubmitting;

  useEffect(() => {
    if (!isOpen) return;
    form.reset({
      mode: visitor ? "existing" : "new",
      visitorId: visitor?.id ?? "",
      visitor: { ...emptyVisitor, ...(visitor ? {} : splitName(searchText)) },
      hostId: "",
      purpose: "",
    });
    setHostOption(null);
  }, [isOpen, visitor, searchText, form]);

  const fetchHosts = useCallback(async (search: string): Promise<ComboOption[]> => {
    const { items } = await usersService.getHosts({ search, limit: 10, sortColumn: "name", sortOrder: "asc" });
    return items.map((u) => ({ value: u.id, label: u.name, description: u.email }));
  }, []);

  const submit = async (values: Values) => {
    await onSubmit({
      hostId: values.hostId,
      purpose: values.purpose.trim(),
      ...(values.mode === "existing" ? { visitorId: values.visitorId } : { visitor: toVisitorInput(values.visitor) }),
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <ResponsiveDialogContent className="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Walk-in</DialogTitle>
          <DialogDescription>Checks the visitor in now and emails their host.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
            {mode === "existing" && visitor ? (
              <div className="flex items-center justify-between rounded-md border p-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{visitorName(visitor)}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {[visitor.company, visitor.email].filter(Boolean).join(" · ") || "No other details"}
                  </p>
                </div>
                <Button type="button" variant="link" size="sm" onClick={() => form.setValue("mode", "new")}>
                  Someone else
                </Button>
              </div>
            ) : (
              <>
                <VisitorFields prefix="visitor" compact autoFocus />
                <p className="text-xs text-muted-foreground">
                  If a visitor with this email or phone already exists, they're reused.
                </p>
              </>
            )}

            <FormField
              control={form.control}
              name="hostId"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel htmlFor="walkin-host">Visiting</FormLabel>
                  <AsyncCombobox
                    id="walkin-host"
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
                  />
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
                    <Input placeholder="e.g. Delivery, Interview" maxLength={200} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <LogIn className="mr-1 h-4 w-4" />}
                Check in & print badge
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default WalkInDialog;
