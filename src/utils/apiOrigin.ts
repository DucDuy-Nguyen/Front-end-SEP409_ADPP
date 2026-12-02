/**
 * Helpers to resolve backend Gateway origins for SignalR hubs, WebSockets,
 * and AI service sub-paths when the Frontend is deployed separately (e.g. Vercel).
 * In local Vite dev (where VITE_API_BASE_URL is unset or "/api"), everything falls
 * back to relative paths / window.location.origin so Vite's dev proxy continues to work.
 */

const trimTrailingSlash = (url: string): string => url.replace(/\/+$/, "");

export function getAbsoluteApiBaseUrl(): string | null {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim();
  if (/^https?:\/\//i.test(raw)) {
    return trimTrailingSlash(raw);
  }
  return null;
}

export function getGatewayOrigin(): string {
  const explicitSignalr = (import.meta.env.VITE_SIGNALR_URL || "").trim();
  if (/^https?:\/\//i.test(explicitSignalr)) {
    try {
      return new URL(explicitSignalr).origin;
    } catch {
      // fall through
    }
  }

  const apiBase = getAbsoluteApiBaseUrl();
  if (apiBase) {
    try {
      return new URL(apiBase).origin;
    } catch {
      // fall through
    }
  }

  return typeof window !== "undefined" ? window.location.origin : "";
}

export function resolveHubUrl(path = "/hubs/debate"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${getGatewayOrigin()}${normalizedPath}`;
}

export function resolveAiServiceBaseUrl(
  explicitEnvUrl: string | undefined,
  apiSubPath: string,
  localFallback: string
): string {
  const explicit = (explicitEnvUrl || "").trim();
  if (/^https?:\/\//i.test(explicit)) {
    return trimTrailingSlash(explicit);
  }

  const apiBase = getAbsoluteApiBaseUrl();
  if (apiBase) {
    const sub = apiSubPath.startsWith("/") ? apiSubPath : `/${apiSubPath}`;
    return `${apiBase}${sub}`;
  }

  if (explicit) {
    return trimTrailingSlash(explicit);
  }

  return localFallback;
}

export function toWebSocketUrl(baseUrl: string, pathAndQuery: string): string {
  const cleanBase = trimTrailingSlash(baseUrl);
  const cleanPath = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;

  if (/^https:\/\//i.test(cleanBase)) {
    return `wss://${cleanBase.slice(8)}${cleanPath}`;
  }
  if (/^http:\/\//i.test(cleanBase)) {
    return `ws://${cleanBase.slice(7)}${cleanPath}`;
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${cleanBase}${cleanPath}`;
}

