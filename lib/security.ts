/**
 * Security utilities and configurations
 */

export const SECURITY_HEADERS = {
  // Prevent MIME sniffing
  "X-Content-Type-Options": "nosniff",

  // Prevent clickjacking
  "X-Frame-Options": "SAMEORIGIN",

  // Enable XSS protection
  "X-XSS-Protection": "1; mode=block",

  // Referrer policy
  "Referrer-Policy": "strict-origin-when-cross-origin",

  // Permissions policy (formerly Feature-Policy)
  "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), payment=()",

  // HSTS for HTTPS
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",

  // DNS prefetch control
  "X-DNS-Prefetch-Control": "on",
};

/**
 * Generate Content Security Policy header
 */
export function generateCSPHeader(
  nonce?: string
): {
  "Content-Security-Policy": string;
  "Content-Security-Policy-Report-Only": string;
} {
  const cspDirectives = [
    // Default source
    "default-src 'self'",

    // Scripts
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' *.youtube.com www.youtube.com *.ytimg.com https://cdn.jsdelivr.net https://www.gstatic.com${
      nonce ? ` '${nonce}'` : ""
    }`,

    // Styles
    `style-src 'self' 'unsafe-inline' fonts.googleapis.com`,

    // Images
    "img-src 'self' data: https: blob:",

    // Fonts
    "font-src 'self' fonts.gstatic.com data:",

    // Media
    "media-src 'self' blob:",

    // Frames
    "frame-src 'self' *.youtube.com www.youtube.com",

    // Connections
    "connect-src 'self' https: wss:",

    // Manifests
    "manifest-src 'self'",

    // Form actions
    "form-action 'self'",

    // Report URI (optional)
    "report-uri /api/csp-report",
  ];

  const policy = cspDirectives.join("; ");

  return {
    "Content-Security-Policy": policy,
    "Content-Security-Policy-Report-Only": policy,
  };
}

/**
 * Sanitize user input to prevent XSS
 */
export function sanitizeHtml(html: string): string {
  const div = document.createElement("div");
  div.textContent = html;
  return div.innerHTML;
}

/**
 * Validate URL to prevent open redirects
 */
export function isValidRedirectUrl(url: string): boolean {
  try {
    const parsed = new URL(url, process.env.NEXTAUTH_URL || "http://localhost:3000");
    const allowed = [process.env.NEXTAUTH_URL || "http://localhost:3000"];

    if (!allowed.includes(parsed.origin)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Generate CSRF token
 */
export function generateCSRFToken(): string {
  // Web Crypto is available in supported browsers, Node, and the Edge runtime.
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Verify CSRF token
 */
export function verifyCSRFToken(token: string, sessionToken: string): boolean {
  return token === sessionToken;
}

/**
 * Hash password securely
 */
export async function hashPassword(password: string): Promise<string> {
  const { hash } = await import("bcryptjs");
  return hash(password, 12);
}

/**
 * Verify password
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  const { compare } = await import("bcryptjs");
  return compare(password, hash);
}

/**
 * Check if URL is safe to redirect to
 */
export function isSafeRedirectUrl(url: string | null | undefined): boolean {
  if (!url) return false;

  try {
    // Allow relative URLs
    if (url.startsWith("/")) {
      return !url.startsWith("//");
    }

    // Check absolute URLs
    const parsed = new URL(url);
    const allowedOrigins = [
      process.env.NEXTAUTH_URL || "http://localhost:3000",
      "http://localhost:3000",
    ];

    return allowedOrigins.some((origin) => parsed.origin === new URL(origin).origin);
  } catch {
    return false;
  }
}

/**
 * Rate limiter for auth attempts
 */
export class AuthRateLimiter {
  private attempts: Map<string, number[]> = new Map();
  private maxAttempts = 5;
  private windowMs = 15 * 60 * 1000; // 15 minutes

  isLimited(identifier: string): boolean {
    const now = Date.now();
    const attempts = this.attempts.get(identifier) || [];

    // Remove old attempts outside the window
    const validAttempts = attempts.filter((time) => now - time < this.windowMs);

    if (validAttempts.length >= this.maxAttempts) {
      return true;
    }

    return false;
  }

  recordAttempt(identifier: string): void {
    const now = Date.now();
    const attempts = this.attempts.get(identifier) || [];
    attempts.push(now);
    this.attempts.set(identifier, attempts);
  }

  reset(identifier: string): void {
    this.attempts.delete(identifier);
  }
}
