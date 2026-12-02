// hooks/useSite.ts
// The signed-in user's site. Its time zone is how every date and time is shown.
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import sitesService from "@/services/sites.service";

export const siteQueryKey = (id?: string | null) => ["site", id] as const;

export const useSite = () => {
  const { user } = useAuth();
  const siteId = user?.siteId ?? null;
  const query = useQuery({
    queryKey: siteQueryKey(siteId),
    queryFn: () => sitesService.getById(siteId!),
    enabled: !!siteId,
    staleTime: 5 * 60 * 1000,
  });
  return {
    site: query.data,
    /** Falls back to UTC until the site loads, matching the server default. */
    timezone: query.data?.timezone ?? "UTC",
    isLoading: query.isLoading,
  };
};
