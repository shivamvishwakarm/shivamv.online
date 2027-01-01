import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { NextRequest } from "next/server";

export interface AccessVerificationResult {
  authenticated: boolean;
  email: string | null;
}

interface JwkKey extends JsonWebKey {
  kid?: string;
}

interface AccessJwtPayload {
  aud?: string | string[];
  iss?: string;
  exp?: number;
  nbf?: number;
  email?: string;
}

interface CachedJwks {
  teamDomain: string;
  keys: JwkKey[];
  expiresAt: number;
}

const JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour
let jwksCache: CachedJwks | null = null;

function normalizeTeamDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
}

function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(input: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(input);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

function extractJwt(req: NextRequest): string | null {
  const headerToken = req.headers.get("cf-access-jwt-assertion")?.trim();
  if (headerToken) return headerToken;

  const cookieToken = req.cookies.get("CF_Authorization")?.value?.trim();
  if (cookieToken) return cookieToken;

  return null;
}

async function getAccessConfig(): Promise<{
  teamDomain: string | null;
  aud: string | null;
  ownerEmails: string[];
}> {
  let env: Record<string, unknown> = {};
  try {
    const ctx = await getCloudflareContext({ async: true });
    env = (ctx.env ?? {}) as Record<string, unknown>;
  } catch {
    // Fallback to process.env outside Cloudflare runtime (e.g. unit tests)
  }

  const rawDomain =
    (typeof env.CF_ACCESS_TEAM_DOMAIN === "string"
      ? env.CF_ACCESS_TEAM_DOMAIN
      : process.env.CF_ACCESS_TEAM_DOMAIN) ?? "";
  const rawAud =
    (typeof env.CF_ACCESS_AUD === "string"
      ? env.CF_ACCESS_AUD
      : process.env.CF_ACCESS_AUD) ?? "";
  const rawEmails =
    (typeof env.OWNER_EMAIL === "string"
      ? env.OWNER_EMAIL
      : process.env.OWNER_EMAIL) ?? "";

  const teamDomain = rawDomain.trim() ? normalizeTeamDomain(rawDomain) : null;
  const aud = rawAud.trim() || null;
  const ownerEmails = rawEmails
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return { teamDomain, aud, ownerEmails };
}

async function fetchJwks(teamDomain: string): Promise<JwkKey[]> {
  const now = Date.now();
  if (
    jwksCache &&
    jwksCache.teamDomain === teamDomain &&
    jwksCache.expiresAt > now
  ) {
    return jwksCache.keys;
  }

  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Cloudflare Access JWKS (${res.status})`);
  }

  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache = {
    teamDomain,
    keys,
    expiresAt: now + JWKS_TTL_MS,
  };
  return keys;
}

/**
 * Verifies the Cloudflare Access JWT (`Cf-Access-Jwt-Assertion` header or
 * `CF_Authorization` cookie) using Web Crypto RS256.
 *
 * - In local `development` mode when Access env vars are not configured,
 *   returns `{ authenticated: true, email: "local-dev" }` so you can test
 *   the toggle workflow on localhost without Cloudflare Access.
 * - In production, always fails closed if config or token is missing/invalid.
 */
export async function verifyCloudflareAccess(
  req: NextRequest
): Promise<AccessVerificationResult> {
  const { teamDomain, aud, ownerEmails } = await getAccessConfig();

  if (!teamDomain || !aud) {
    if (process.env.NODE_ENV === "development") {
      return { authenticated: true, email: "local-dev" };
    }
    return { authenticated: false, email: null };
  }

  const token = extractJwt(req);
  if (!token) {
    return { authenticated: false, email: null };
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return { authenticated: false, email: null };
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<AccessJwtPayload>(payloadB64);

  if (!header || !payload || header.alg !== "RS256" || !header.kid) {
    return { authenticated: false, email: null };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    return { authenticated: false, email: null };
  }
  if (typeof payload.nbf === "number" && payload.nbf > nowSec + 30) {
    return { authenticated: false, email: null };
  }

  const expectedIssuer = `https://${teamDomain}`;
  if (payload.iss !== expectedIssuer) {
    return { authenticated: false, email: null };
  }

  const audList = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === "string"
      ? [payload.aud]
      : [];
  if (!audList.includes(aud)) {
    return { authenticated: false, email: null };
  }

  const email = typeof payload.email === "string" ? payload.email.trim() : null;
  if (ownerEmails.length > 0) {
    if (!email || !ownerEmails.includes(email.toLowerCase())) {
      return { authenticated: false, email: null };
    }
  }

  try {
    const keys = await fetchJwks(teamDomain);
    const matchingKey = keys.find((k) => k.kid === header.kid);
    if (!matchingKey) {
      return { authenticated: false, email: null };
    }

    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      matchingKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlToUint8Array(signatureB64);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      signature,
      signedData
    );

    if (!valid) {
      return { authenticated: false, email: null };
    }

    return { authenticated: true, email };
  } catch {
    return { authenticated: false, email: null };
  }
}
