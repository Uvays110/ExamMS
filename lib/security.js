// Security headers shared by the local server (server.js).
// vercel.json carries the same values for Vercel deployments.

export function contentSecurityPolicy(extraConnect = "") {
  const connect = ["'self'", ...String(extraConnect).split(/[\s,]+/).filter(Boolean)].join(" ");
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://fonts.gstatic.com",
    "media-src 'self' blob: data:",
    `connect-src ${connect}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join("; ");
}

export function securityHeaders() {
  return {
    "Content-Security-Policy": contentSecurityPolicy(process.env.CSP_CONNECT_EXTRA),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "microphone=(self), camera=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}
