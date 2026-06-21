/**
 * Error recovery and retry utilities
 */

export interface RetryOptions {
  maxAttempts?: number;
  delayMs?: number;
  backoffMultiplier?: number;
  maxDelayMs?: number;
  onRetry?: (attempt: number, error: Error) => void;
}

export const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  delayMs: 1000,
  backoffMultiplier: 2,
  maxDelayMs: 10000,
};

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const config = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: Error | null = null;
  let delay = config.delayMs!;

  for (let attempt = 1; attempt <= config.maxAttempts!; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt === config.maxAttempts) {
        throw lastError;
      }

      config.onRetry?.(attempt, lastError);

      // Wait before retrying
      await new Promise((resolve) => setTimeout(resolve, delay));

      // Increase delay exponentially
      delay = Math.min(
        delay * config.backoffMultiplier!,
        config.maxDelayMs!
      );
    }
  }

  throw lastError || new Error("Retry failed");
}

/**
 * Retry synchronously (for non-async operations)
 */
export function retrySync<T>(
  fn: () => T,
  options: RetryOptions = {}
): T {
  const config = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= config.maxAttempts!; attempt++) {
    try {
      return fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt === config.maxAttempts) {
        throw lastError;
      }

      config.onRetry?.(attempt, lastError);
    }
  }

  throw lastError || new Error("Retry failed");
}

/**
 * Circuit breaker pattern for failure prevention
 */
export class CircuitBreaker {
  private failureCount = 0;
  private lastFailureTime: number | null = null;
  private state: "closed" | "open" | "half-open" = "closed";

  constructor(
    private failureThreshold = 5,
    private resetTimeoutMs = 60000 // 1 minute
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      if (
        this.lastFailureTime &&
        Date.now() - this.lastFailureTime > this.resetTimeoutMs
      ) {
        this.state = "half-open";
      } else {
        throw new Error("Circuit breaker is open");
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    this.state = "closed";
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      this.state = "open";
    }
  }

  getState(): "closed" | "open" | "half-open" {
    return this.state;
  }

  reset(): void {
    this.failureCount = 0;
    this.lastFailureTime = null;
    this.state = "closed";
  }
}

/**
 * Timeout wrapper for promises
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage = "Operation timed out"
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs)
    ),
  ]);
}

/**
 * Graceful degradation for failed operations
 */
export async function tryWithFallback<T>(
  fn: () => Promise<T>,
  fallback: T | (() => Promise<T>),
  options: { onError?: (error: Error) => void } = {}
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    options.onError?.(err);

    if (typeof fallback === "function") {
      return await (fallback as () => Promise<T>)();
    }

    return fallback;
  }
}

/**
 * Batch retry for multiple operations
 */
export async function batchRetry<T>(
  operations: Array<() => Promise<T>>,
  options: RetryOptions = {}
): Promise<T[]> {
  const results: T[] = [];

  for (const operation of operations) {
    try {
      const result = await retryWithBackoff(operation, options);
      results.push(result);
    } catch (error) {
      console.error("Batch operation failed:", error);
      throw error;
    }
  }

  return results;
}

/**
 * Partial retry - continue even if some operations fail
 */
export async function batchRetryPartial<T>(
  operations: Array<{ id: string; fn: () => Promise<T> }>,
  options: RetryOptions = {}
): Promise<{ successes: Array<{ id: string; result: T }>; failures: Array<{ id: string; error: Error }> }> {
  const successes: Array<{ id: string; result: T }> = [];
  const failures: Array<{ id: string; error: Error }> = [];

  for (const { id, fn } of operations) {
    try {
      const result = await retryWithBackoff(fn, options);
      successes.push({ id, result });
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      failures.push({ id, error: err });
    }
  }

  return { successes, failures };
}

/**
 * Error categorization for better handling
 */
export type ErrorCategory =
  | "network"
  | "auth"
  | "validation"
  | "server"
  | "client"
  | "unknown";

export function categorizeError(error: Error | unknown): ErrorCategory {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();

    if (message.includes("network") || message.includes("fetch")) {
      return "network";
    }
    if (message.includes("auth") || message.includes("401") || message.includes("403")) {
      return "auth";
    }
    if (message.includes("validation") || message.includes("400")) {
      return "validation";
    }
    if (message.includes("500") || message.includes("server")) {
      return "server";
    }
    if (message.includes("400")) {
      return "client";
    }
  }

  return "unknown";
}

/**
 * Get user-friendly error message
 */
export function getUserFriendlyErrorMessage(error: Error | unknown): string {
  const category = categorizeError(error);

  const messages: Record<ErrorCategory, string> = {
    network: "Network error. Please check your connection and try again.",
    auth: "Authentication failed. Please log in again.",
    validation: "The information you provided is invalid. Please check and try again.",
    server: "Server error. Please try again later.",
    client: "Something went wrong. Please try again.",
    unknown: "An unexpected error occurred. Please try again.",
  };

  return messages[category];
}

/**
 * Error logger with context
 */
export function logError(
  error: Error | unknown,
  context: Record<string, unknown> = {}
): void {
  const category = categorizeError(error);
  const message = error instanceof Error ? error.message : String(error);

  const logEntry = {
    timestamp: new Date().toISOString(),
    category,
    message,
    context,
    ...(error instanceof Error && { stack: error.stack }),
  };

  if (process.env.NODE_ENV === "production") {
    console.error(JSON.stringify(logEntry));
  } else {
    console.error(logEntry);
  }
}
