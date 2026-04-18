import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { App } from "./App";
import "./index.css";

// Apply persisted theme preference before paint.
(function applyTheme() {
  try {
    const stored = localStorage.getItem("rs_theme");
    const html = document.documentElement;
    if (stored === "light") html.classList.remove("dark");
    else html.classList.add("dark"); // dark-first default
  } catch {
    // no-op
  }
})();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <TooltipProvider delayDuration={200}>
          <App />
          <Toaster
            position="top-right"
            theme="system"
            toastOptions={{
              classNames: {
                toast:
                  "group toast border border-border bg-card text-card-foreground shadow-lg",
              },
            }}
          />
        </TooltipProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
