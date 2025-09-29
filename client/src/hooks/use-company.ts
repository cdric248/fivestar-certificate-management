import { useQuery } from '@tanstack/react-query';
import type { Company } from '@db/schema';
import { useUser } from './use-user';

export function useCompany() {
  const { user } = useUser();

  const { data: company, isLoading } = useQuery({
    queryKey: ['company', user?.companyId],
    queryFn: async (): Promise<Company | null> => {
      if (!user?.companyId) return null;

      const response = await fetch(`/api/companies/${user.companyId}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      return response.json();
    },
    enabled: !!user?.companyId,
  });

  return {
    company,
    isLoading,
  };
}