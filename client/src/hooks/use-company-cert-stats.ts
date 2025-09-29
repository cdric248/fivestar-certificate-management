import { useQuery } from "@tanstack/react-query";
import { useUser } from "./use-user";

export function useCompanyCertStats(options?: { enabled?: boolean }) {
  const { user } = useUser();
  
  return useQuery({
    queryKey: ["company-cert-stats"],
    queryFn: async () => {
      const response = await fetch("/api/company-cert-stats", {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch company certificate statistics");
      }
      return response.json();
    },
    enabled: (options?.enabled !== false) && user?.role === "master_admin",
    retry: false, // Don't retry on failure
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
