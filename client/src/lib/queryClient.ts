import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: async ({ queryKey }) => {
        const res = await fetch(queryKey[0] as string, {
          credentials: "include",
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          }
        });

        if (!res.ok) {
          if (res.status === 401) {
            // For auth endpoints, we want to handle 401s differently
            if (queryKey[0] === '/api/user') {
              return null;
            }
            throw new Error('Not authenticated');
          }

          const errorText = await res.text();
          throw new Error(errorText || res.statusText);
        }

        return res.json();
      },
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
      // Remove all persistence options
      gcTime: 0
    },
    mutations: {
      retry: false,
    }
  },
});