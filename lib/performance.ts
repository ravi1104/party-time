/**
 * Performance monitoring and metrics collection
 */

export interface PerformanceMetric {
  name: string;
  duration: number;
  timestamp: number;
  tags?: Record<string, string>;
}

export interface PerformanceThresholds {
  slow: number; // milliseconds
  critical: number; // milliseconds
}

const DEFAULT_THRESHOLDS: PerformanceThresholds = {
  slow: 1000,
  critical: 3000,
};

class PerformanceMonitor {
  private metrics: PerformanceMetric[] = [];
  private thresholds = DEFAULT_THRESHOLDS;

  constructor(thresholds: Partial<PerformanceThresholds> = {}) {
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
  }

  /**
   * Record a performance metric
   */
  record(name: string, duration: number, tags?: Record<string, string>): void {
    const metric: PerformanceMetric = {
      name,
      duration,
      timestamp: Date.now(),
      tags,
    };

    this.metrics.push(metric);

    // Log if it exceeds thresholds
    if (duration > this.thresholds.critical) {
      console.error(
        JSON.stringify({
          level: "critical",
          metric: name,
          duration,
          tags,
          timestamp: new Date().toISOString(),
        })
      );
    } else if (duration > this.thresholds.slow) {
      console.warn(
        JSON.stringify({
          level: "slow",
          metric: name,
          duration,
          tags,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  /**
   * Get metrics summary
   */
  getSummary() {
    if (this.metrics.length === 0) return null;

    const totalDuration = this.metrics.reduce((sum, m) => sum + m.duration, 0);
    const avgDuration = totalDuration / this.metrics.length;
    const maxDuration = Math.max(...this.metrics.map((m) => m.duration));
    const minDuration = Math.min(...this.metrics.map((m) => m.duration));

    return {
      count: this.metrics.length,
      total: totalDuration,
      average: avgDuration,
      max: maxDuration,
      min: minDuration,
    };
  }

  /**
   * Clear metrics
   */
  clear(): void {
    this.metrics = [];
  }

  /**
   * Get all metrics
   */
  getMetrics(): PerformanceMetric[] {
    return [...this.metrics];
  }
}

/**
 * Global performance monitor instance
 */
export const globalPerformanceMonitor = new PerformanceMonitor();

/**
 * Measure execution time of a function
 */
export async function measureAsync<T>(
  name: string,
  fn: () => Promise<T>,
  tags?: Record<string, string>
): Promise<T> {
  const startTime = performance.now();
  try {
    return await fn();
  } finally {
    const duration = performance.now() - startTime;
    globalPerformanceMonitor.record(name, duration, tags);
  }
}

/**
 * Measure execution time of a synchronous function
 */
export function measureSync<T>(
  name: string,
  fn: () => T,
  tags?: Record<string, string>
): T {
  const startTime = performance.now();
  try {
    return fn();
  } finally {
    const duration = performance.now() - startTime;
    globalPerformanceMonitor.record(name, duration, tags);
  }
}

/**
 * Web Vitals tracking
 */
export interface WebVitals {
  fcp?: number; // First Contentful Paint
  lcp?: number; // Largest Contentful Paint
  fid?: number; // First Input Delay
  cls?: number; // Cumulative Layout Shift
  ttfb?: number; // Time to First Byte
}

export function trackWebVitals(callback: (vitals: WebVitals) => void): void {
  if (typeof window === "undefined") return;

  const vitals: WebVitals = {};

  // Track LCP (Largest Contentful Paint)
  if ("PerformanceObserver" in window) {
    try {
      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1];
        vitals.lcp = Math.round(lastEntry.renderTime || lastEntry.loadTime);
        callback(vitals);
      });
      observer.observe({ entryTypes: ["largest-contentful-paint"] });
    } catch {
      // LCP not supported
    }

    // Track CLS (Cumulative Layout Shift)
    try {
      const clsObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const layoutShift = entry as PerformanceEntry & {
            hadRecentInput?: boolean;
            value?: number;
          };
          if (!layoutShift.hadRecentInput) {
            vitals.cls = (vitals.cls || 0) + (layoutShift.value || 0);
          }
        }
        callback(vitals);
      });
      clsObserver.observe({ entryTypes: ["layout-shift"] });
    } catch {
      // CLS not supported
    }
  }

  // Track FCP (First Contentful Paint) via navigation timing
  if ("navigation" in performance) {
    const navTiming = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navTiming) {
      vitals.fcp = Math.round(navTiming.responseEnd);
      vitals.ttfb = Math.round(navTiming.responseStart);
      callback(vitals);
    }
  }
}

/**
 * Send metrics to an analytics service
 */
export async function sendMetrics(endpoint: string, metrics: PerformanceMetric[]): Promise<void> {
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(metrics),
    });
  } catch (error) {
    console.error("Failed to send metrics:", error);
  }
}
