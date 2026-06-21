"use client";

import { useEffect } from "react";
import { trackWebVitals } from "@/lib/performance";
import type { WebVitals } from "@/lib/performance";

/**
 * Component to track and report web vitals
 */
export function PerformanceTracker() {
  useEffect(() => {
    // Track web vitals
    trackWebVitals((vitals: WebVitals) => {
      // Log vitals in development
      if (process.env.NODE_ENV === "development") {
        console.log("Web Vitals:", vitals);
      }

      // Send to analytics in production
      if (process.env.NODE_ENV === "production" && typeof navigator !== "undefined") {
        // Use sendBeacon for reliability
        if (navigator.sendBeacon) {
          const data = JSON.stringify({
            vitals,
            url: window.location.href,
            timestamp: new Date().toISOString(),
          });
          navigator.sendBeacon("/api/metrics", data);
        }
      }
    });

    // Track navigation timing
    if ("navigation" in performance) {
      const navTiming = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (navTiming && process.env.NODE_ENV === "development") {
        console.log("Navigation Timing:", {
          dns: Math.round(navTiming.domainLookupEnd - navTiming.domainLookupStart),
          tcp: Math.round(navTiming.connectEnd - navTiming.connectStart),
          ttfb: Math.round(navTiming.responseStart - navTiming.requestStart),
          download: Math.round(navTiming.responseEnd - navTiming.responseStart),
          domInteractive: Math.round(navTiming.domInteractive - navTiming.fetchStart),
          domComplete: Math.round(navTiming.domComplete - navTiming.fetchStart),
          loadComplete: Math.round(navTiming.loadEventEnd - navTiming.fetchStart),
        });
      }
    }
  }, []);

  return null;
}
