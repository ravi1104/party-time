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
  slow: number;
  critical: number;
}

const DEFAULT_THRESHOLDS: PerformanceThresholds = {
  slow: 1000,
  critical: 3000,
};

interface LargestContentfulPaint extends PerformanceEntry {
  renderTime: number;
  loadTime: number;
}

interface LayoutShift extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

class PerformanceMonitor {
  private metrics: PerformanceMetric[] = [];
  private thresholds = DEFAULT_THRESHOLDS;

  constructor(thresholds: Partial<PerformanceThresholds> = {}) {
    this.thresholds = {
      ...DEFAULT_THRESHOLDS,
      ...thresholds,
    };
  }

  /**
   * Record a performance metric
   */
  record(
    name: string,
    duration: number,
    tags?: Record<string, string>
  ): void {
    const metric: PerformanceMetric = {
      name,
      duration,
      timestamp: Date.now(),
      tags,
    };

    this.metrics.push(metric);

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

    const totalDuration = this.metrics.reduce(
      (sum, m) => sum + m.duration,
      0
    );

    return {
      count: this.metrics.length,
      total: totalDuration,
      average: totalDuration / this.metrics.length,
      max: Math.max(...this.metrics.map((m) => m.duration)),
      min: Math.min(...this.metrics.map((m) => m.duration)),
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

export const globalPerformanceMonitor = new PerformanceMonitor();

/**
 * Measure async function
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
 * Measure sync function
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
 * Web Vitals
 */
export interface WebVitals {
  fcp?: number;
  lcp?: number;
  fid?: number;
  cls?: number;
  ttfb?: number;
}

export function trackWebVitals(
  callback: (vitals: WebVitals) => void
): void {
  if (typeof window === "undefined") return;

  const vitals: WebVitals = {};

  if ("PerformanceObserver" in window) {
    // LCP
    try {
      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();

        if (entries.length > 0) {
          const lastEntry =
            entries[entries.length - 1] as LargestContentfulPaint;

          vitals.lcp = Math.round(
            lastEntry.renderTime || lastEntry.loadTime || 0
          );

          callback(vitals);
        }
      });

      observer.observe({
        type: "largest-contentful-paint",
        buffered: true,
      });
    } catch {
      // ignored
    }

    // CLS
    try {
      const clsObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const layoutShift = entry as LayoutShift;

          if (!layoutShift.hadRecentInput) {
            vitals.cls =
              (vitals.cls || 0) + (layoutShift.value || 0);
          }
        }

        callback(vitals);
      });

      clsObserver.observe({
        type: "layout-shift",
        buffered: true,
      });
    } catch {
      // ignored
    }
  }

  // Navigation timing
  try {
    const navTiming = performance.getEntriesByType(
      "navigation"
    )[0] as PerformanceNavigationTiming | undefined;

    if (navTiming) {
      vitals.fcp = Math.round(navTiming.responseEnd);
      vitals.ttfb = Math.round(navTiming.responseStart);

      callback(vitals);
    }
  } catch {
    // ignored
  }
}

/**
 * Send metrics to analytics endpoint
 */
export async function sendMetrics(
  endpoint: string,
  metrics: PerformanceMetric[]
): Promise<void> {
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(metrics),
    });
  } catch (error) {
    console.error("Failed to send metrics:", error);
  }
}