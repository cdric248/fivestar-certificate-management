import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Certificate } from '@db/schema';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';

// Extended type to include the joined fields from the user table
export type CertificateWithUser = Certificate & {
  firstName?: string;
  lastName?: string;
  username: string;
  employeeNumber?: string;
  offeringName?: string;
  companyId?: number;
  companyName?: string;
  trainingSessionId?: number | null;
  trainingSessionName?: string | null;
};

export type CertificateFormData = {
  userId: number;
  offeringId: number;
  status: string;
  issuedDate: string;
  expiryDate?: string;
  description?: string;
  issuingOrganization?: string;
  isExternal?: boolean;
  certificateFile?: string;
  trainingSessionId?: number | null;
  trainingSessionName?: string | null;
};

export type PaginationParams = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export type CertificateResponse = {
  certificates: CertificateWithUser[];
  pagination: PaginationParams;
};

export function useCertificates() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [sortColumn, setSortColumn] = useState('');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Debounce search query with 500ms delay
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset to page 1 when search changes
  useEffect(() => {
    setPage(1);
  }, [debouncedSearchQuery]);

  const { data, isLoading, error } = useQuery<CertificateResponse>({
    queryKey: ['certificates', page, pageSize, debouncedSearchQuery, sortColumn, sortDirection],
    queryFn: async () => {
      // Build URL with query parameters
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString()
      });
      
      if (debouncedSearchQuery) {
        params.append('search', debouncedSearchQuery);
      }
      
      if (sortColumn) {
        params.append('sort', sortColumn);
        params.append('order', sortDirection);
      }
      
      const url = `/api/certificates?${params.toString()}`;
      
      const response = await fetch(url, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch certificates');
      }

      return response.json();
    },
    staleTime: 60000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    placeholderData: (previousData) => previousData
  });
  
  // Extract certificates and pagination from the response
  const certificates = data?.certificates || [];
  const pagination = data?.pagination;

  // Create a new certificate
  const createCertificate = useMutation({
    mutationFn: async (formData: FormData) => {
      try {
        console.log('Creating certificate with form data:', 
          Array.from(formData.entries()).reduce((obj, [key, value]) => {
            obj[key] = value;
            return obj;
          }, {} as Record<string, any>)
        );
        
        const response = await fetch('/api/certificates', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        // Log response status
        console.log(`Create certificate response status: ${response.status}`);
        
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const data = await response.json();
          console.log('Create certificate response data:', data);
          
          if (!response.ok) {
            throw new Error(data.message || 'Failed to create certificate');
          }
          
          return data;
        } else {
          const text = await response.text();
          console.log('Create certificate non-JSON response:', text);
          
          if (!response.ok) {
            throw new Error(`Server error: ${text.substring(0, 100)}`);
          }
          
          try {
            return JSON.parse(text);
          } catch (e) {
            console.error('Failed to parse response as JSON:', e);
            throw new Error('Received invalid JSON response from server');
          }
        }
      } catch (err) {
        console.error('Error creating certificate:', err);
        throw err;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      toast({
        title: "Certificate created",
        description: "The certificate has been successfully created.",
      });
    },
    onError: (error: Error) => {
      console.error('Certificate creation error:', error);
      toast({
        title: "Failed to create certificate",
        description: error.message || 'An unexpected error occurred',
        variant: "destructive",
      });
    },
  });

  // Update an existing certificate
  const updateCertificate = useMutation({
    mutationFn: async ({ id, formData }: { id: number; formData: FormData }) => {
      try {
        // Log the form data for debugging
        console.log(`Updating certificate ID ${id} with form data:`, 
          Array.from(formData.entries()).reduce((obj, [key, value]) => {
            obj[key] = value;
            return obj;
          }, {} as Record<string, any>)
        );
        
        // Make sure we're not setting Content-Type header since FormData will set it with boundary
        const response = await fetch(`/api/certificates/${id}`, {
          method: 'PUT',
          credentials: 'include',
          body: formData,
        });

        // Log response status
        console.log(`Update certificate response status: ${response.status}`);
        
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const data = await response.json();
          console.log('Update certificate response data:', data);
          
          if (!response.ok) {
            throw new Error(data.message || 'Failed to update certificate');
          }
          
          return data;
        } else {
          const text = await response.text();
          console.log('Update certificate non-JSON response:', text);
          
          if (!response.ok) {
            throw new Error(`Server error: ${text.substring(0, 100)}`);
          }
          
          try {
            return JSON.parse(text);
          } catch (e) {
            console.error('Failed to parse response as JSON:', e);
            throw new Error('Received invalid JSON response from server');
          }
        }
      } catch (err) {
        console.error('Error updating certificate:', err);
        throw err;
      }
    },
    onSuccess: (data) => {
      console.log('Certificate update success:', data);
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      toast({
        title: "Certificate updated",
        description: "The certificate has been successfully updated.",
      });
    },
    onError: (error: Error) => {
      console.error('Certificate update error:', error);
      toast({
        title: "Failed to update certificate",
        description: error.message || 'An unexpected error occurred',
        variant: "destructive",
      });
    },
  });

  // Remove certificate file
  const removeCertificateFile = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/certificates/${id}/remove-file`, {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (!response.ok) {
        const error = await response.text();
        throw new Error(error || 'Failed to remove certificate file');
      }
      
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      toast({
        title: "File removed",
        description: "Certificate file has been successfully removed.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to remove file",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete a certificate
  const deleteCertificate = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/certificates/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        // Check content type to better handle HTML error responses
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const error = await response.json();
          throw new Error(error.message || 'Failed to delete certificate');
        } else {
          throw new Error(`Server error (${response.status}): Failed to delete certificate`);
        }
      }

      // Safely handle the response
      try {
        return response.json();
      } catch (e) {
        // If server returns empty response with OK status, still succeed
        if (response.ok) {
          return { success: true };
        }
        throw e;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      toast({
        title: "Certificate deleted",
        description: "The certificate has been successfully deleted.",
      });
    },
    onError: (error: Error) => {
      console.error("Delete certificate error:", error);
      toast({
        title: "Failed to delete certificate",
        description: error.message || "An unexpected error occurred",
        variant: "destructive",
      });
    },
  });

  // Bulk upload certificates
  const bulkUploadCertificates = useMutation({
    mutationFn: async (formData: FormData) => {
      // Perform the actual upload
      const response = await fetch('/api/certificates/bulk-upload', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      // Handle different response types
      const contentType = response.headers.get('content-type');
      let responseData;

      try {
        if (contentType && contentType.includes('application/json')) {
          responseData = await response.json();
        } else {
          const text = await response.text();
          try {
            responseData = JSON.parse(text);
          } catch (e) {
            responseData = { 
              message: `Invalid response format: ${text.substring(0, 100)}${text.length > 100 ? '...' : ''}` 
            };
          }
        }
      } catch (error) {
        console.error('Failed to parse server response:', error);
        throw new Error('Failed to parse server response');
      }

      // Log for debugging
      console.log('Bulk upload response status:', response.status);
      console.log('Bulk upload response data:', responseData);
      
      if (!response.ok) {
        // Check if we have validation results
        if (responseData.validation) {
          console.log('Validation errors found:', responseData.validation);
          
          // Check validation data structure to make sure it's complete
          const validation = responseData.validation;
          if (!validation.summary) {
            validation.summary = {
              total: validation.valid.length + validation.invalid.length,
              valid: validation.valid.length,
              invalid: validation.invalid.length
            };
          }
          
          // Make sure failedRows is an array
          if (!Array.isArray(validation.failedRows)) {
            validation.failedRows = [];
          }
          
          throw {
            message: responseData.message || 'Failed to bulk upload certificates',
            validation: validation
          };
        } else {
          // Generic error without validation details
          throw {
            message: responseData.message || 'Failed to bulk upload certificates',
            validation: null
          };
        }
      }

      return responseData;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      toast({
        title: "Certificates uploaded",
        description: `Successfully uploaded ${data.count || 'all'} certificates.`,
      });
    },
    onError: (error: any) => {
      let errorMessage = error.message || 'Unknown error occurred';

      // Show validation errors if available
      if (error.validation) {
        const { summary } = error.validation;
        if (summary) {
          errorMessage = `Upload failed: ${summary.invalid} of ${summary.total} records have errors.`;
        }
      }

      toast({
        title: "Failed to upload certificates",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  // Show raw database values with no manipulation whatsoever
  const formatDate = (date: Date | string | null | undefined): string => {
    if (!date) return 'N/A';
    // Return the raw value exactly as it comes from the database
    return String(date);
  };

  return {
    certificates,
    pagination,
    isLoading,
    error,
    page,
    pageSize,
    searchQuery,
    sortColumn,
    sortDirection,
    setPage,
    setPageSize,
    setSearchQuery,
    setSortColumn,
    setSortDirection,
    createCertificate: createCertificate.mutateAsync,
    updateCertificate: updateCertificate.mutateAsync,
    deleteCertificate: deleteCertificate.mutateAsync,
    removeCertificateFile: removeCertificateFile.mutateAsync,
    bulkUploadCertificates: bulkUploadCertificates.mutateAsync,
    formatDate,
  };
}