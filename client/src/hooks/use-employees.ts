import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { User, Certificate } from '@db/schema';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/hooks/use-user';

export type Employee = User & {
  companyName?: string;
  certificates: (Certificate & {
    offeringName?: string;
    offeringCategory?: string;
  })[];
  temporaryPassword?: string;
};

export type PaginatedEmployees = {
  employees: Employee[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
};

async function fetchEmployees(
  page: number = 1, 
  pageSize: number = 25, 
  searchQuery: string = ''
): Promise<PaginatedEmployees> {
  // Build query parameters
  const params = new URLSearchParams();
  params.append('page', page.toString());
  params.append('pageSize', pageSize.toString());
  if (searchQuery) {
    params.append('search', searchQuery);
  }
  
  const response = await fetch(`/api/employees?${params.toString()}`, {
    credentials: 'include',
    headers: {
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache'
    }
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ message: 'Failed to fetch employees' }));
    throw new Error(errorData.message || 'Failed to fetch employees');
  }

  return response.json();
}

async function fetchAllEmployees(): Promise<Employee[]> {
  const response = await fetch('/api/employees?all=true', {
    credentials: 'include',
    headers: {
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache'
    }
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ message: 'Failed to fetch all employees' }));
    throw new Error(errorData.message || 'Failed to fetch all employees');
  }

  const data = await response.json();
  return data.employees || [];
}

export function useEmployees(page = 1, pageSize = 25, searchQuery = '') {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useUser();

  const { data, isLoading, error } = useQuery({
    queryKey: ['employees', user?.role, page, pageSize, searchQuery],
    queryFn: () => fetchEmployees(page, pageSize, searchQuery),
    staleTime: 60000, // Longer stale time
    enabled: !!user,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    // Use keepPreviousData to prevent loading states during searches
    placeholderData: (previousData) => previousData
  });
  
  const employees = data?.employees || [];

  const createEmployee = useMutation({
    mutationFn: async (data: Partial<Employee>) => {
      try {
        const response = await fetch('/api/employees', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(data),
        });

        // Try to parse JSON response
        let responseData;
        const contentType = response.headers.get('content-type');
        if (contentType?.includes('application/json')) {
          responseData = await response.json().catch(e => {
            console.error('JSON parse error:', e);
            throw new Error('Invalid JSON response from server');
          });
        } else {
          // If not JSON, get text content for error message
          const textContent = await response.text();
          console.error('Non-JSON response:', textContent);
          throw new Error('Server responded with non-JSON content');
        }

        if (!response.ok) {
          throw new Error(responseData?.message || 'Failed to create employee');
        }

        return responseData;
      } catch (error) {
        console.error('Create employee error:', error);
        throw error instanceof Error ? error : new Error('Failed to create employee');
      }
    },
    onSuccess: (data) => {
      // Invalidate and refetch employees query
      queryClient.invalidateQueries({ queryKey: ['employees'] });

      toast({
        title: 'Success',
        description: 'Employee created successfully',
      });

      if (data.temporaryPassword) {
        toast({
          title: 'Temporary Password',
          description: `Temporary password for ${data.employee?.username || ''}: ${data.temporaryPassword}`,
          duration: 10000,
        });
      }
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateEmployee = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Employee> }) => {
      const response = await fetch(`/api/employees/${id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update employee');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Success',
        description: 'Employee updated successfully',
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

  const deleteEmployee = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/employees/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete employee');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Success',
        description: 'Employee deleted successfully',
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

  const bulkUploadEmployees = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch('/api/employees/bulk-upload', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (!response.ok) {
        // Check if the response is a CSV error file
        const contentType = response.headers.get('Content-Type');
        if (contentType?.includes('text/csv')) {
          // Handle CSV error download
          const csvContent = await response.text();
          const contentDisposition = response.headers.get('Content-Disposition');
          const filename = contentDisposition?.match(/filename="(.+)"/)?.[1] || 'employee-upload-errors.csv';
          
          // Create download
          const blob = new Blob([csvContent], { type: 'text/csv' });
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
          
          throw new Error('Validation errors found. Error report downloaded.');
        } else {
          // Handle JSON error response
          const data = await response.json();
          throw {
            message: data.message || 'Failed to upload employees',
            response: { data }
          };
        }
      }

      const data = await response.json();
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });

      // Show success message with count
      toast({
        title: 'Success',
        description: data.message || `${data.count} employees uploaded successfully`,
      });

      // Show temporary passwords in separate toasts
      if (data.temporaryPasswords?.length > 0) {
        data.temporaryPasswords.forEach(({ username, password }) => {
          toast({
            title: 'Temporary Password',
            description: `${username}: ${password}`,
            duration: 10000,
          });
        });
      }
    },
    onError: (error: any) => {
      // Handle structured validation errors
      if (error.response?.data?.validation) {
        const validation = error.response.data.validation;

        // Show summary toast
        toast({
          title: 'CSV Validation Failed',
          description: `${validation.failedRows} out of ${validation.totalRows} rows have errors`,
          variant: 'destructive',
        });

        // Show detailed errors in separate toasts
        if (validation.errors.duplicateEmployeeNumbers?.length) {
          toast({
            title: 'Duplicate Employee Numbers',
            description: validation.errors.duplicateEmployeeNumbers.join('\n'),
            variant: 'destructive',
            duration: 6000,
          });
        }

        if (validation.errors.invalidCompanies?.length) {
          toast({
            title: 'Invalid Companies',
            description: validation.errors.invalidCompanies.join('\n'),
            variant: 'destructive',
            duration: 6000,
          });
        }

        // Show row-specific errors
        validation.errors.byRow?.forEach(({ row, errors }) => {
          toast({
            title: `Row ${row} Errors`,
            description: errors.join('\n'),
            variant: 'destructive',
            duration: 6000,
          });
        });
      } else {
        // Fallback for unexpected errors
        toast({
          title: 'Error',
          description: error.message || 'Failed to upload employees',
          variant: 'destructive',
        });
      }
    },
  });

  return {
    employees,
    pagination: data?.pagination,
    isLoading,
    error,
    createEmployee: createEmployee.mutateAsync,
    updateEmployee: updateEmployee.mutateAsync,
    deleteEmployee: deleteEmployee.mutateAsync,
    bulkUploadEmployees: bulkUploadEmployees.mutateAsync
  };
}

export function useAllEmployees() {
  const { user } = useUser();

  const { data: employees = [], isLoading, error } = useQuery({
    queryKey: ['employees', 'all', user?.role],
    queryFn: fetchAllEmployees,
    staleTime: 300000, // 5 minutes
    enabled: !!user,
    refetchOnWindowFocus: false,
  });

  return { employees, isLoading, error };
}