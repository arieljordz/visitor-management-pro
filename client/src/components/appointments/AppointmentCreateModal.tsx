// AppointmentCreateModal.tsx
// The form moves to react-hook-form + zod in Phase 4 (roadmap).
import React, { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AsyncCombobox, { type ComboOption } from "@/components/common/AsyncCombobox";
import { useAuth } from "@/contexts/AuthContext";
import visitorsService from "@/services/visitors.service";
import usersService from "@/services/users.service";
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TRANSITIONS,
  type Appointment,
  type AppointmentFormData,
  type AppointmentStatus,
} from "@/types/appointment.types";
import { useSite } from "@/hooks/useSite";
import { toZonedInputValue, zonedInputToUtcIso, zoneLabel } from "@/lib/datetime";
import type { Visitor } from "@/types/visitor.types";

interface AppointmentCreateModalProps {
  isOpen: boolean;
  editingAppointment: Appointment | null;
  onCancel: () => void;
  onSave: (appointment: AppointmentFormData) => void | Promise<void>;
}

const visitorLabel = (v: Pick<Visitor, "fullname" | "firstname" | "lastname">) =>
  v.fullname || [v.firstname, v.lastname].filter(Boolean).join(" ");

const emptyForm: AppointmentFormData = { visitorId: "", hostId: "", purpose: "", scheduledAt: "", status: "pending" };

const AppointmentCreateModal: React.FC<AppointmentCreateModalProps> = ({
  isOpen,
  editingAppointment,
  onCancel,
  onSave,
}) => {
  const { user } = useAuth();
  // Hosts only book for themselves and cannot list visitors (Phase 4 adds inline visitor entry).
  const isHost = user?.role === "host";
  const [formData, setFormData] = useState<AppointmentFormData>(emptyForm);
  const [visitorOption, setVisitorOption] = useState<ComboOption | null>(null);
  const [hostOption, setHostOption] = useState<ComboOption | null>(null);
  const [errors, setErrors] = useState<{ visitorId?: string; hostId?: string }>({});
  // The date-time input works in the site's zone; it is converted to UTC on save.
  const { timezone } = useSite();
  const [scheduledLocal, setScheduledLocal] = useState("");
  const currentStatus = editingAppointment?.status;
  const isClosed = !!currentStatus && APPOINTMENT_TRANSITIONS[currentStatus].length === 0;
  const statusOptions: AppointmentStatus[] = currentStatus ? [currentStatus, ...APPOINTMENT_TRANSITIONS[currentStatus]] : [];

  // Prefill when opening
  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    if (editingAppointment) {
      const v = editingAppointment.visitorId;
      const h = editingAppointment.hostId;
      setFormData({
        visitorId: v?.id ?? "",
        hostId: h?.id ?? "",
        purpose: editingAppointment.purpose,
        scheduledAt: editingAppointment.scheduledAt,
        status: editingAppointment.status,
      });
      setScheduledLocal(toZonedInputValue(editingAppointment.scheduledAt, timezone));
      setVisitorOption(v ? { value: v.id, label: visitorLabel(v), description: v.email } : null);
      setHostOption(h ? { value: h.id, label: h.name, description: h.email } : null);
    } else {
      setFormData({ ...emptyForm, hostId: isHost && user ? user.id : "" });
      setScheduledLocal("");
      setVisitorOption(null);
      setHostOption(isHost && user ? { value: user.id, label: user.name, description: user.email } : null);
    }
  }, [isOpen, editingAppointment, user, isHost, timezone]);

  const handleChange = (key: keyof AppointmentFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (!formData.visitorId) nextErrors.visitorId = "Select a visitor";
    if (!formData.hostId) nextErrors.hostId = "Select a host";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    onSave({ ...formData, scheduledAt: zonedInputToUtcIso(scheduledLocal, timezone) });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onCancel}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{editingAppointment ? "Edit Appointment" : "Create New Appointment"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Visitor (server-side search) */}
          <div>
            <label htmlFor="appointment-visitor" className="mb-1 block text-sm font-medium">
              Visitor
            </label>
            <AsyncCombobox
              id="appointment-visitor"
              queryKey="visitor-options"
              fetchOptions={fetchVisitors}
              value={formData.visitorId}
              selected={visitorOption}
              onChange={(option) => {
                setVisitorOption(option);
                handleChange("visitorId", option?.value ?? "");
              }}
              placeholder="Select a visitor"
              searchPlaceholder="Search by name, email or company..."
              emptyText="No visitors found."
              invalid={!!errors.visitorId}
              disabled={isHost}
            />
            {errors.visitorId && <p className="mt-1 text-sm text-destructive">{errors.visitorId}</p>}
          </div>

          {/* Host */}
          <div>
            <label htmlFor="appointment-host" className="mb-1 block text-sm font-medium">
              Host
            </label>
            <AsyncCombobox
              id="appointment-host"
              queryKey="host-options"
              fetchOptions={fetchHosts}
              value={formData.hostId ?? ""}
              selected={hostOption}
              onChange={(option) => {
                setHostOption(option);
                handleChange("hostId", option?.value ?? "");
              }}
              placeholder="Select a host"
              searchPlaceholder="Search by name or email..."
              emptyText="No hosts found."
              invalid={!!errors.hostId}
              disabled={isHost}
            />
            {errors.hostId && <p className="mt-1 text-sm text-destructive">{errors.hostId}</p>}
          </div>

          {/* Purpose */}
          <div>
            <label htmlFor="appointment-purpose" className="mb-1 block text-sm font-medium">
              Purpose
            </label>
            <Input
              id="appointment-purpose"
              type="text"
              value={formData.purpose}
              onChange={(e) => handleChange("purpose", e.target.value)}
              placeholder="Enter purpose of visit"
              maxLength={200}
              required
            />
          </div>

          {/* Scheduled time, in the site's time zone */}
          <div>
            <label htmlFor="appointment-date" className="mb-1 block text-sm font-medium">
              Date and time
            </label>
            <Input
              id="appointment-date"
              type="datetime-local"
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
              required
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Site time ({timezone}, {zoneLabel(timezone)})
            </p>
          </div>

          {/* Status (only on edit) */}
          {editingAppointment && (
            <div>
              <label className="mb-1 block text-sm font-medium">Status</label>
              <Select
                value={formData.status}
                onValueChange={(val) => handleChange("status", val as AppointmentStatus)}
                disabled={isClosed}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((s) => (
                    <SelectItem key={s} value={s}>
                      {APPOINTMENT_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isClosed && (
                <p className="mt-1 text-xs text-muted-foreground">
                  This appointment is {currentStatus} and can no longer be changed.
                </p>
              )}
            </div>
          )}

          <DialogFooter className="mt-6 flex justify-end space-x-3">
            <Button variant="outline" type="button" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" className="flex items-center space-x-2" disabled={isClosed}>
              <Save className="h-4 w-4" />
              <span>{editingAppointment ? "Update" : "Save"}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AppointmentCreateModal;
