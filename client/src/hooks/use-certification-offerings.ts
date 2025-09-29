import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { CertificationOffering, InsertCertificationOffering } from '@db/schema';
import { useToast } from '@/hooks/use-toast';

async function fetchCertificationOfferings(): Promise<CertificationOffering[]> {
  const response = await fetch('/api/certification-offerings', {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}

export function useCertificationOfferings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: offerings, isLoading, error } = useQuery({
    queryKey: ['certification-offerings'],
    queryFn: fetchCertificationOfferings,
  });

  const createOffering = useMutation({
    mutationFn: async (data: InsertCertificationOffering) => {
      const response = await fetch('/api/certification-offerings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certification-offerings'] });
      toast({
        title: 'Success',
        description: 'Certification offering created successfully',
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

  const updateOffering = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<InsertCertificationOffering> }) => {
      const response = await fetch(`/api/certification-offerings/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certification-offerings'] });
      toast({
        title: 'Success',
        description: 'Certification offering updated successfully',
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

  const importOfferings = useMutation({
    mutationFn: async (
      formData: FormData, 
      onProgress?: (progress: number) => void
    ) => {
      // Create a new XMLHttpRequest to track progress
      return new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.open('POST', '/api/certification-offerings/import');
        xhr.withCredentials = true;
        
        // Track upload progress
        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable && onProgress) {
            const percentComplete = Math.round((event.loaded / event.total) * 100);
            onProgress(percentComplete);
          }
        });
        
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const response = JSON.parse(xhr.responseText);
              resolve(response);
            } catch (e) {
              resolve(xhr.responseText);
            }
          } else {
            try {
              const errorMessage = JSON.parse(xhr.responseText);
              reject(new Error(errorMessage.message || xhr.statusText));
            } catch (e) {
              reject(new Error(xhr.statusText));
            }
          }
        };
        
        xhr.onerror = () => {
          reject(new Error('Network error occurred during upload'));
        };
        
        xhr.send(formData);
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certification-offerings'] });
      toast({
        title: 'Success',
        description: 'Certification offerings imported successfully',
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

  const deleteOffering = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/certification-offerings/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certification-offerings'] });
      toast({
        title: 'Success',
        description: 'Certification offering deleted successfully',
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

  return {
    offerings,
    isLoading,
    error,
    createOffering: createOffering.mutateAsync,
    updateOffering: updateOffering.mutateAsync,
    importOfferings: importOfferings.mutateAsync,
    deleteOffering: deleteOffering.mutateAsync,
  };
}