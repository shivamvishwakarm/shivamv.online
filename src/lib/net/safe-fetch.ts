const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^0\.0\.0\.0$/,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?f[cd][0-9a-f]{2}:/i,
];

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

/**
 * Validates that a URL is a public HTTP/HTTPS endpoint and not targeting
 * loopback, private network, or link-local addresses (SSRF protection).
 */
export function assertSafePublicUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError(`Invalid URL: ${rawUrl}`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UnsafeUrlError(`Disallowed protocol: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new UnsafeUrlError("URLs with embedded credentials are not allowed");
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) {
    throw new UnsafeUrlError("URL missing hostname");
  }

  for (const pattern of PRIVATE_HOST_PATTERNS) {
    if (pattern.test(host)) {
      throw new UnsafeUrlError(`Disallowed private or local host: ${host}`);
    }
  }

  return parsed;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  headers?: Record<string, string>;
  maxRedirects?: number;
}

export interface SafeFetchResult {
  url: string;
  status: number;
  contentType: string;
  body: string;
}

/**
 * Performs an HTTP GET request with SSRF validation on initial and redirect URLs,
 * bounded timeout, and bounded response size.
 */
export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  const {
    timeoutMs = 10_000,
    maxBytes = 2 * 1024 * 1024,
    headers = {},
    maxRedirects = 5,
  } = options;

  let currentUrl = assertSafePublicUrl(rawUrl).toString();
  let redirects = 0;

  while (true) {
    const response = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "User-Agent":
          "EngineeringIntelligenceBot/1.0 (+https://shivamv.online; personal-reader)",
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, application/json;q=0.9, */*;q=0.8",
        ...headers,
      },
    });

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get("location")
    ) {
      if (redirects >= maxRedirects) {
        throw new Error(`Too many redirects (>${maxRedirects}) for ${rawUrl}`);
      }
      const location = response.headers.get("location")!;
      const resolved = new URL(location, currentUrl).toString();
      currentUrl = assertSafePublicUrl(resolved).toString();
      redirects += 1;
      continue;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${currentUrl}`);
    }

    const contentLength = response.headers.get("content-length");
    if (contentLength && Number(contentLength) > maxBytes) {
      throw new Error(
        `Response size ${contentLength} exceeds maxBytes ${maxBytes}`
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return {
        url: currentUrl,
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        body: "",
      };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new Error(`Streamed response exceeds maxBytes ${maxBytes}`);
        }
        chunks.push(value);
      }
    }

    const decoder = new TextDecoder("utf-8", { fatal: false });
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return {
      url: currentUrl,
      status: response.status,
      contentType: response.headers.get("content-type") ?? "",
      body: decoder.decode(merged),
    };
  }
}
