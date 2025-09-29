import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import App from './App';
import "./index.css";

// Create a client with auth-specific settings
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});

// Fix ResizeObserver error by preventing it during rapid DOM changes
if (typeof window !== 'undefined') {
  // Catch and suppress ResizeObserver errors at the window level
  const handleError = (e: ErrorEvent) => {
    if (e.message && e.message.includes('ResizeObserver loop completed with undelivered notifications')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return false;
    }
  };

  window.addEventListener('error', handleError, true);
  
  // Also suppress the error in console logs
  const originalConsoleError = console.error;
  console.error = function(...args) {
    const message = args[0];
    if (typeof message === 'object' && message?.message?.includes('ResizeObserver loop completed with undelivered notifications')) {
      return; // Suppress this specific error
    }
    if (typeof message === 'string' && message.includes('ResizeObserver loop completed with undelivered notifications')) {
      return; // Suppress this specific error
    }
    originalConsoleError.apply(console, args);
  };
}



// Only initialize the app on the client side
if (typeof window !== 'undefined') {
  const root = document.getElementById("root");
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <App />
          <Toaster />
        </QueryClientProvider>
      </StrictMode>,
    );
  }
}