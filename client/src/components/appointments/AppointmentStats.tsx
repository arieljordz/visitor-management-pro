import React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CalendarDays, Hourglass } from "lucide-react";
import StatStrip from "@/components/common/StatStrip";
import appointmentsService from "@/services/appointments.service";
import type { AppointmentStatus } from "@/types/appointment.types";

const count = async (status?: AppointmentStatus) =>
  (await appointmentsService.getAll({ limit: 1, ...(status && { status }) })).meta.total;

/** Totals for everything the viewer may see (the server limits hosts to their own). */
const AppointmentStats: React.FC = () => {
  // Under "appointments", so saving or deciding on one refreshes these too.
  const { data } = useQuery({
    queryKey: ["appointments", "stats"],
    queryFn: async () => {
      const [total, pending, approved] = await Promise.all([count(), count("pending"), count("approved")]);
      return { total, pending, approved };
    },
  });

  return (
    <StatStrip
      items={[
        { label: "All appointments", value: data?.total, icon: CalendarDays },
        { label: "Waiting for approval", value: data?.pending, icon: Hourglass, tone: "warning" },
        { label: "Approved", value: data?.approved, icon: CalendarCheck, tone: "success" },
      ]}
    />
  );
};

export default AppointmentStats;
