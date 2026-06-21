import { NextRequest, NextResponse } from "next/server";

export interface APIResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  statusCode: number;
}

export interface APIErrorOptions {
  statusCode?: number;
  message?: string;
  details?: Record<string, unknown>;
}

export class APIError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;

  constructor(message: string, { statusCode = 500, details }: APIErrorOptions = {}) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.name = "APIError";
  }
}

/**
 * Validate request has required fields
 */
export function validateRequiredFields<T extends Record<string, unknown>>(
  data: T,
  fields: (keyof T)[]
): void {
  for (const field of fields) {
    if (data[field] === undefined || data[field] === null || data[field] === "") {
      throw new APIError(`Missing required field: ${String(field)}`, {
        statusCode: 400,
        details: { missingField: field },
      });
    }
  }
}

/**
 * Rate limiting helper
 */
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

export function checkRateLimit(identifier: string, limit = 100, windowMs = 60000): void {
  const now = Date.now();
  const existing = rateLimitMap.get(identifier);

  if (existing && existing.resetTime > now) {
    if (existing.count >= limit) {
      throw new APIError("Too many requests", { statusCode: 429 });
    }
    existing.count++;
  } else {
    rateLimitMap.set(identifier, { count: 1, resetTime: now + windowMs });
  }
}

/**
 * Wrap an API handler with error handling and performance monitoring
 */
export function withErrorHandling<T extends [NextRequest, ...unknown[]]>(
  handler: (...args: T) => Promise<NextResponse<APIResponse>>,
  options: { requireAuth?: boolean; rateLimit?: boolean } = {}
) {
  return async (...args: T): Promise<NextResponse<APIResponse>> => {
    const startTime = Date.now();
    const request = args[0] as NextRequest;

    try {
      // Rate limiting
      if (options.rateLimit) {
        const ip = request.headers.get("x-forwarded-for") || "unknown";
        checkRateLimit(ip);
      }

      // Call the actual handler
      const response = await handler(...args);

      // Log performance
      const duration = Date.now() - startTime;
      if (duration > 1000) {
        console.warn(
          JSON.stringify({
            level: "performance",
            path: request.nextUrl.pathname,
            duration,
            timestamp: new Date().toISOString(),
          })
        );
      }

      return response;
    } catch (error) {
      const duration = Date.now() - startTime;

      if (error instanceof APIError) {
        console.error(
          JSON.stringify({
            level: "error",
            path: request.nextUrl.pathname,
            statusCode: error.statusCode,
            message: error.message,
            duration,
            timestamp: new Date().toISOString(),
          })
        );

        return NextResponse.json(
          {
            success: false,
            error: error.message,
            statusCode: error.statusCode,
          },
          { status: error.statusCode }
        );
      }

      // Unexpected error
      console.error(
        JSON.stringify({
          level: "error",
          path: request.nextUrl.pathname,
          message: error instanceof Error ? error.message : "Unknown error",
          duration,
          timestamp: new Date().toISOString(),
        })
      );

      return NextResponse.json(
        {
          success: false,
          error: "Internal server error",
          statusCode: 500,
        },
        { status: 500 }
      );
    }
  };
}

/**
 * Create a successful response
 */
export function successResponse<T>(
  data: T,
  statusCode = 200
): NextResponse<APIResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      statusCode,
    },
    { status: statusCode }
  );
}

/**
 * Create an error response
 */
export function errorResponse(
  message: string,
  statusCode = 500
): NextResponse<APIResponse> {
  return NextResponse.json(
    {
      success: false,
      error: message,
      statusCode,
    },
    { status: statusCode }
  );
}

/**
 * Validate authorization
 */
export async function validateAuth(request: NextRequest): Promise<string> {
  const session = request.headers.get("x-session");
  if (!session) {
    throw new APIError("Unauthorized", { statusCode: 401 });
  }
  return session;
}
