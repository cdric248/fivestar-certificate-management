import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';

type CompanyNotificationSettings = {
  id: number;
  companyId: number;
  enabled: boolean;
  reminderDays: number[];
  emailNotifications: boolean;
  adminNotifications: boolean;
  employeeNotifications: boolean;
  // Notification frequency options
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  // Hour of day (0-23) when notifications should be sent
  preferredHour: number;
  // Day of week (0-6, where 0 is Sunday) for weekly/biweekly notifications
  preferredDayOfWeek?: number;
  // Day of month (1-31) for monthly notifications
  preferredDayOfMonth?: number;
  lastNotified?: string;
  updatedAt?: string;
};

type UseCompanyNotificationSettingsProps = {
  companyId?: number;
};

export function useCompanyNotificationSettings(props?: UseCompanyNotificationSettingsProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: user } = useQuery({ queryKey: ['user'] });
  const { companyId } = props || {};
  
  // Use the provided companyId or fall back to the current user's companyId
  const effectiveCompanyId = companyId || user?.companyId;

  const queryKey = ['company-notification-settings', effectiveCompanyId];
  const apiUrl = effectiveCompanyId ? `/api/company-notification-settings/${effectiveCompanyId}` : '/api/company-notification-settings';

  const { data: settings, isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const response = await fetch(apiUrl, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText);
      }

      return response.json() as Promise<CompanyNotificationSettings>;
    },
    retry: false
  });

  const updateSettings = useMutation({
    mutationFn: async (newSettings: Partial<CompanyNotificationSettings>) => {
      if (!effectiveCompanyId) {
        throw new Error('Company ID is required');
      }
      
      const response = await fetch(`/api/company-notification-settings/${effectiveCompanyId}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(newSettings),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText);
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast({
        title: 'Success',
        description: 'Company notification settings updated successfully',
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
    settings,
    isLoading,
    updateSettings: updateSettings.mutateAsync,
  };
}