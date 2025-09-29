import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

interface LoginCredentials {
  username: string;
  password: string;
}

export function useAuth() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [location] = useLocation();
  const isAuthPage = location === "/auth";

  // Fetch user data with proper error handling and retry logic
  const { data: user, isLoading, error, refetch } = useQuery({
    queryKey: ["/api/me"],
    queryFn: async () => {
      console.log('Fetching user data...');
      try {
        console.log('Making API request to /api/me with cookies');

        const response = await fetch('/api/me', {
          credentials: 'include',
          headers: {
            'Accept': 'application/json'
          }
        });

        console.log('Response status:', response.status, response.statusText);
        // Log headers in a browser-compatible way
        const headerObj: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headerObj[key] = value;
        });
        console.log('Response headers:', headerObj);

        if (!response.ok) {
          if (response.status === 401) {
            console.log('User not authenticated (401)');
            
            // Try to get debug info from error response
            try {
              const errorData = await response.json();
              console.log('Authentication debug info:', errorData.debug);
            } catch (e) {
              console.log('No debug info available');
            }
            
            return null;
          }
          
          // Try to parse error message
          let errorMessage = 'Failed to fetch user data';
          try {
            const errorData = await response.json();
            errorMessage = errorData.message || errorMessage;
            console.log('Error data:', errorData);
          } catch (e) {
            // If JSON parsing fails, use status text
            errorMessage = response.statusText || errorMessage;
          }
          
          throw new Error(errorMessage);
        }

        const userData = await response.json();
        console.log('User data fetched successfully:', userData);
        return userData;
      } catch (error) {
        console.error('Error fetching user data:', error);
        throw error;
      }
    },
    retry: (failureCount, error) => {
      // Only retry if it's not a 401 error and we haven't tried too many times
      if (error instanceof Error && error.message === "Not authenticated") {
        console.log('Not retrying auth fetch due to 401 error');
        return false;
      }
      return failureCount < 2; // Reduce retry attempts
    },
    enabled: !isAuthPage,
    staleTime: 300000, // 5 minutes - much longer to reduce re-fetches
    refetchOnWindowFocus: false, // Disable window focus refetching to prevent excessive re-renders
    refetchOnMount: !isAuthPage,
    refetchOnReconnect: true,
    refetchInterval: false // Disable interval refetching to reduce re-renders
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      console.log('Attempting to login with username:', credentials.username);
      
      let response;
      try {
        response = await fetch("/api/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            'Accept': 'application/json'
          },
          credentials: "include",
          body: JSON.stringify(credentials),
        });

        console.log('Login response status:', response.status, response.statusText);
        
        // Log headers in a browser-compatible way
        const headerObj: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headerObj[key] = value;
        });
        console.log('Login response headers:', headerObj);

        if (!response.ok) {
          // Try to parse error message
          let errorMessage = "Failed to login";
          try {
            const errorData = await response.json();
            console.log('Login error details:', errorData);
            errorMessage = errorData.message || errorMessage;
          } catch (e) {
            // If JSON parsing fails, use status text
            console.log('Failed to parse error response');
            errorMessage = response.statusText || errorMessage;
          }
          
          console.error('Login failed:', errorMessage);
          throw new Error(errorMessage);
        }
        
        const result = await response.json();
        console.log('Login successful, received user data:', result);
        return result;
      } catch (error) {
        console.error('Login network error:', error);
        throw error;
      }
    },
    onSuccess: (data) => {
      console.log('Setting user data in cache');
      queryClient.setQueryData(["/api/me"], data.user);
      // Force a refetch to ensure we have the latest data
      queryClient.invalidateQueries({ queryKey: ["/api/me"] });
      toast({
        title: "Success",
        description: "Logged in successfully",
      });
    },
    onError: (error: Error) => {
      console.error('Login mutation error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to login",
        variant: "destructive",
      });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      console.log('Attempting to logout');
      const response = await fetch("/api/logout", {
        method: "POST",
        credentials: "include",
        headers: {
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        // Try to parse error message
        let errorMessage = "Failed to logout";
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorMessage;
        } catch (e) {
          // If JSON parsing fails, use status text
          errorMessage = response.statusText || errorMessage;
        }
        
        console.error('Logout failed:', errorMessage);
        throw new Error(errorMessage);
      }

      console.log('Logout successful on server');
      // Check if response has content before trying to parse JSON
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return response.json();
      }
      return {}; // Return empty object if no JSON content
    },
    onSuccess: () => {
      console.log('Clearing client-side auth state');
      
      // Clear user data first to trigger navigation
      queryClient.setQueryData(["/api/me"], null);
      
      // Use requestAnimationFrame to ensure DOM updates complete before clearing cache
      requestAnimationFrame(() => {
        // Wait one more frame to ensure all components have unmounted gracefully
        requestAnimationFrame(() => {
          // Clear all query cache after navigation is complete
          queryClient.clear();
          // Force refetch to ensure we're logged out
          queryClient.invalidateQueries({ queryKey: ["/api/me"] });
          
          toast({
            title: "Success",
            description: "Logged out successfully",
          });
        });
      });
    },
    onError: (error: Error) => {
      console.error('Logout mutation error:', error);
      // Even if server-side logout fails, clear client-side data
      queryClient.setQueryData(["/api/me"], null);
      queryClient.invalidateQueries({ queryKey: ["/api/me"] });
      
      toast({
        title: "Error",
        description: error.message || "Failed to logout",
        variant: "destructive",
      });
    },
  });

  return {
    user,
    isLoading: isLoading && !isAuthPage,
    error,
    login: loginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    refetchUser: refetch,
  };
}