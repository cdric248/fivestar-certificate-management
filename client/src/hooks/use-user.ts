import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InsertUser, User } from "@db/schema";
import { useToast } from '@/hooks/use-toast';
import { useLocation } from 'wouter';

type RequestResult = {
  ok: true;
  user?: User;
  message?: string;
} | {
  ok: false;
  message: string;
};

async function fetchUser(): Promise<User | null> {
  try {
    console.debug('Attempting to fetch user data');
    const response = await fetch('/api/me', {
      credentials: 'include'
    });

    if (!response.ok) {
      if (response.status === 401) {
        console.debug('User not authenticated');
        return null;
      }
      throw new Error(await response.text());
    }

    const userData = await response.json();
    console.debug('User data fetched successfully');
    return userData;
  } catch (error) {
    console.error('Error fetching user:', error);
    return null;
  }
}

async function handleRequest(
  url: string,
  method: string,
  body?: Partial<InsertUser>
): Promise<RequestResult> {
  try {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "include",
    });

    const data = await response.json();

    if (!response.ok) {
      return { ok: false, message: data.message || response.statusText };
    }

    return { ok: true, ...data };
  } catch (e: any) {
    return { ok: false, message: e.toString() };
  }
}

export function useUser() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [location] = useLocation();
  const isAuthPage = location === "/auth";

  const { data: user, error, isLoading } = useQuery<User | null>({
    queryKey: ['/api/me'],
    queryFn: fetchUser,
    staleTime: 300000, // 5 minutes
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: !isAuthPage,
    enabled: !isAuthPage, // Don't run the query on auth page at all
    refetchInterval: false
  });

  const loginMutation = useMutation({
    mutationFn: (userData: Partial<InsertUser>) => 
      handleRequest('/api/login', 'POST', userData),
    onSuccess: (result) => {
      if (result.ok && result.user) {
        queryClient.setQueryData(['/api/me'], result.user);
        // Force a refetch to ensure we have the latest data
        queryClient.invalidateQueries({ queryKey: ['/api/me'] });
        toast({
          title: "Success",
          description: "Successfully logged in",
        });
        // Redirect to dashboard after successful login
        setLocation("/");
      } else {
        toast({
          title: "Error",
          description: result.message || "Login failed",
          variant: "destructive",
        });
      }
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => handleRequest('/api/logout', 'POST'),
    onSuccess: (result) => {
      if (result.ok) {
        queryClient.setQueryData(['/api/me'], null);
        queryClient.clear();
        toast({
          title: "Success",
          description: "Successfully logged out",
        });
        
        // Add delay to allow UI components to properly unmount before navigation
        // This prevents ResizeObserver errors during rapid DOM changes
        setTimeout(() => {
          setLocation("/auth");
        }, 100);
      } else {
        toast({
          title: "Error",
          description: result.message,
          variant: "destructive",
        });
      }
    },
  });

  const registerMutation = useMutation({
    mutationFn: (userData: Partial<InsertUser>) => 
      handleRequest('/api/register', 'POST', userData),
    onSuccess: (result) => {
      if (result.ok && result.user) {
        queryClient.setQueryData(['/api/me'], result.user);
        toast({
          title: "Success",
          description: "Registration successful",
        });
        // Redirect to dashboard after successful registration
        setLocation("/");
      } else {
        toast({
          title: "Error",
          description: result.message,
          variant: "destructive",
        });
      }
    },
  });

  return {
    user: isAuthPage ? null : user,
    isLoading: isAuthPage ? false : isLoading,
    error: isAuthPage ? null : error,
    login: loginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    register: registerMutation.mutateAsync,
  };
}