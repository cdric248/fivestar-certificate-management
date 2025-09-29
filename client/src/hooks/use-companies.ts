import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Company } from '@db/schema';
import { useToast } from '@/hooks/use-toast';

async function fetchCompanies(): Promise<Company[]> {
  const response = await fetch('/api/companies', {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}

export function useCompanies() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    data: companies,
    isLoading,
    error,
    refetch
  } = useQuery({
    queryKey: ['companies'],
    queryFn: fetchCompanies,
    staleTime: 30000, // Consider data fresh for 30 seconds
    gcTime: 0, // Disable garbage collection to prevent storage issues
    retry: 1, // Only retry once to prevent excessive 401s
  });

  const createCompany = useMutation({
    mutationFn: async (data: Partial<Company>) => {
      const response = await fetch('/api/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || response.statusText);
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies'] });
      toast({
        title: 'Success',
        description: 'Company created successfully',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateCompany = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Company> }) => {
      const response = await fetch(`/api/companies/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || response.statusText);
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies'] });
      toast({
        title: 'Success',
        description: 'Company updated successfully',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteCompany = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/companies/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || response.statusText);
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies'] });
      toast({
        title: 'Success',
        description: 'Company deleted successfully',
      });
    },
    onError: (error: Error) => {
      // Make a more user-friendly error display
      toast({
        title: 'Cannot Delete Company',
        description: error.message || "Cannot delete company that has employees. Please remove all employees first.",
        variant: 'destructive',
        duration: 5000, // Show for a bit longer so user can read the message
      });
    },
  });

  return {
    companies,
    isLoading,
    error,
    createCompany: createCompany.mutateAsync,
    updateCompany: updateCompany.mutateAsync,
    deleteCompany: deleteCompany.mutateAsync,
    refetch,
  };
}