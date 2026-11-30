import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isOpenverseLicenseAllowed, openverseLicenseName } from "./licenses";
import { cacheDir, providerInfo, type ApiProvider, type ImageSlot } from "./shared";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const PER_PAGE = 24;
const OPENVERSE_PAGE_SIZE = 20;
const REQUEST_TIMEOUT_MS = 25_000;
const OPENVERSE_TOKEN_URL = "https://api.openverse.org/v1/auth_tokens/token/";
const OPENVERSE_SEARCH_URL = "https://api.openverse.org/v1/images/";
const OPENVERSE_FILE_TYPES = new Set(["jpg", "jpeg", "png", "webp"]);

export type RawCandidate = {
  provider: ApiProvider;
  providerId: string;
  pageUrl: string;
  photographer: string;
  photographerUrl: string;
  sourceName: string;
  licenseName: string;
  licenseUrl: string;
  width: number;
  height: number;
  thumbnailUrl: string;
  originalUrl: string;
  availableLongEdge: number;
  alt: string;
  tags: string[];
  query: string;
};

export type ProviderSkip = {
  provider: ApiProvider;
  providerId: string;
  reasons: string[];
};

export type SearchOutcome = {
  candidates: RawCandidate[];
  skipped: ProviderSkip[];
  authenticated: boolean;
};

export type SearchContext = {
  pexelsKey: string;
  pixabayKey: string;
  openverseClientId: string;
  openverseClientSecret: string;
  refresh: boolean;
};

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

function cacheFile(provider: ApiProvider, key: string): string {
  const hash = createHash("sha1").update(key).digest("hex");
  return path.join(cacheDir, provider, `${hash}.json`);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson(url: URL, headers: Record<string, string>): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "gym-site-template-demo/1.0",
          ...headers,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 401 || response.status === 403) {
        throw new ProviderError(
          `Authentication failed (HTTP ${response.status}). Check the API key and its permissions.`,
          response.status,
        );
      }
      if (response.status === 429 || response.status >= 500) {
        throw new ProviderError(`Temporary API error HTTP ${response.status}.`, response.status);
      }
      if (response.status === 400) {
        // Retrying a rejected query cannot succeed and can worsen provider rate
        // limiting, so fail fast.
        throw new ProviderError(
          "API rejected the request with HTTP 400; check the query or rate limits.",
          400,
        );
      }
      if (!response.ok) {
        throw new ProviderError(`API request failed with HTTP ${response.status}.`, response.status);
      }
      return (await response.json()) as unknown;
    } catch (error) {
      lastError = error;
      if (
        error instanceof ProviderError &&
        (error.status === 400 || error.status === 401 || error.status === 403)
      ) {
        throw error;
      }
      if (attempt < 2) {
        const wait =
          error instanceof ProviderError && error.status === 429
            ? 5_000 * (attempt + 1)
            : 1_500 * (attempt + 1);
        await sleep(wait);
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new ProviderError("Unknown provider failure.");
}

async function cachedJson(
  provider: ApiProvider,
  cacheKey: string,
  refresh: boolean,
  fetchFresh: () => Promise<unknown>,
): Promise<unknown> {
  const file = cacheFile(provider, cacheKey);
  if (!refresh) {
    try {
      const cached = JSON.parse(await readFile(file, "utf8")) as {
        fetchedAt: string;
        data: unknown;
      };
      const age = Date.now() - new Date(cached.fetchedAt).getTime();
      if (Number.isFinite(age) && age >= 0 && age < CACHE_TTL_MS) {
        return cached.data;
      }
    } catch {
      // Missing or corrupt cache entries are refetched.
    }
  }

  const data = await fetchFresh();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(
    file,
    `${JSON.stringify({ fetchedAt: new Date().toISOString(), data }, null, 2)}\n`,
    "utf8",
  );
  return data;
}

function orientationFor(slot: ImageSlot, provider: "pexels" | "pixabay"): string | null {
  if (slot.width === slot.height) return null;
  const landscape = slot.width > slot.height;
  if (provider === "pixabay") return landscape ? "horizontal" : "vertical";
  return landscape ? "landscape" : "portrait";
}

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  photographer_url: string;
  alt?: string;
  src?: { original?: string; large?: string; medium?: string };
};

async function searchPexels(
  apiKey: string,
  slot: ImageSlot,
  query: string,
  refresh: boolean,
): Promise<RawCandidate[]> {
  const orientation = orientationFor(slot, "pexels");
  const cacheKey = `pexels|${query}|${PER_PAGE}|${orientation ?? "square"}`;
  const data = (await cachedJson("pexels", cacheKey, refresh, async () => {
    const url = new URL("https://api.pexels.com/v1/search");
    url.searchParams.set("query", query);
    url.searchParams.set("per_page", String(PER_PAGE));
    if (orientation) url.searchParams.set("orientation", orientation);
    return requestJson(url, { Authorization: apiKey });
  })) as { photos?: PexelsPhoto[] };

  return (data.photos ?? []).flatMap((photo) => {
    const originalUrl = photo.src?.original;
    const thumbnailUrl = photo.src?.medium ?? photo.src?.large ?? originalUrl;
    if (!originalUrl || !thumbnailUrl) return [];
    return [
      {
        provider: "pexels" as const,
        providerId: String(photo.id),
        pageUrl: photo.url,
        photographer: photo.photographer,
        photographerUrl: photo.photographer_url,
        sourceName: providerInfo.pexels.label,
        licenseName: providerInfo.pexels.licenseName,
        licenseUrl: providerInfo.pexels.licenseUrl,
        width: photo.width,
        height: photo.height,
        thumbnailUrl,
        originalUrl,
        availableLongEdge: Math.max(photo.width, photo.height),
        alt: photo.alt?.trim() || query,
        tags: [],
        query,
      },
    ];
  });
}

type PixabayPhoto = {
  id: number;
  pageURL: string;
  type: string;
  tags: string;
  previewURL: string;
  webformatURL: string;
  largeImageURL: string;
  fullHDURL?: string;
  imageURL: string;
  imageWidth: number;
  imageHeight: number;
  user: string;
  user_id: number;
};

const PIXABAY_MAX_LONG_EDGE = 1280;

async function searchPixabay(
  apiKey: string,
  slot: ImageSlot,
  query: string,
  refresh: boolean,
): Promise<RawCandidate[]> {
  const orientation = orientationFor(slot, "pixabay");
  const cacheKey = `pixabay|${query}|${PER_PAGE}|${orientation ?? "any"}`;
  const data = (await cachedJson("pixabay", cacheKey, refresh, async () => {
    const url = new URL("https://pixabay.com/api/");
    url.searchParams.set("key", apiKey);
    url.searchParams.set("q", query);
    url.searchParams.set("image_type", "photo");
    url.searchParams.set("safesearch", "true");
    url.searchParams.set("order", "popular");
    url.searchParams.set("per_page", String(PER_PAGE));
    if (orientation) url.searchParams.set("orientation", orientation);
    return requestJson(url, {});
  })) as { hits?: PixabayPhoto[] };

  return (data.hits ?? []).flatMap((photo) => {
    if (photo.type !== "photo") return [];
    // A standard Pixabay key caps downloads at 1280 px. fullHDURL needs a
    // different key level, so it is deliberately not requested or used.
    const originalUrl = photo.largeImageURL;
    const thumbnailUrl = photo.webformatURL || photo.previewURL;
    if (!originalUrl || !thumbnailUrl) return [];
    const longEdge = Math.max(photo.imageWidth, photo.imageHeight);
    const scale = longEdge > PIXABAY_MAX_LONG_EDGE ? PIXABAY_MAX_LONG_EDGE / longEdge : 1;
    const width = Math.round(photo.imageWidth * scale);
    const height = Math.round(photo.imageHeight * scale);
    const tags = photo.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    return [
      {
        provider: "pixabay" as const,
        providerId: String(photo.id),
        pageUrl: photo.pageURL,
        photographer: photo.user,
        photographerUrl: `https://pixabay.com/users/${encodeURIComponent(photo.user)}-${photo.user_id}/`,
        sourceName: providerInfo.pixabay.label,
        licenseName: providerInfo.pixabay.licenseName,
        licenseUrl: providerInfo.pixabay.licenseUrl,
        width,
        height,
        thumbnailUrl,
        originalUrl,
        availableLongEdge: Math.max(width, height),
        alt: tags.length > 0 ? tags.join(", ") : query,
        tags,
        query,
      },
    ];
  });
}

type OpenverseImage = {
  id?: unknown;
  title?: unknown;
  creator?: unknown;
  creator_url?: unknown;
  url?: unknown;
  thumbnail?: unknown;
  width?: unknown;
  height?: unknown;
  license?: unknown;
  license_version?: unknown;
  license_url?: unknown;
  foreign_landing_url?: unknown;
  detail_url?: unknown;
  source?: unknown;
  provider?: unknown;
  mature?: unknown;
  unstable__sensitivity?: unknown;
  filetype?: unknown;
  tags?: unknown;
};

let openverseTokenPromise: Promise<string | null> | null = null;
let openverseToken: string | null = null;

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function httpUrl(value: unknown): string {
  const text = stringValue(value);
  if (!text) return "";
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:" ? text : "";
  } catch {
    return "";
  }
}

async function requestOpenverseToken(
  clientId: string,
  clientSecret: string,
): Promise<string | null> {
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(OPENVERSE_TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "gym-site-template-demo/1.0",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    console.warn("warning   Openverse token request failed; continuing anonymously.");
    return null;
  }
  if (!response.ok) {
    console.warn(
      `warning   Openverse credentials were rejected (HTTP ${response.status}); continuing anonymously.`,
    );
    return null;
  }
  try {
    const data = (await response.json()) as { access_token?: unknown };
    return typeof data.access_token === "string" && data.access_token
      ? data.access_token
      : null;
  } catch {
    return null;
  }
}

async function openverseTokenFor(clientId: string, clientSecret: string): Promise<string | null> {
  if (!clientId || !clientSecret) return null;
  if (!openverseTokenPromise) openverseTokenPromise = requestOpenverseToken(clientId, clientSecret);
  openverseToken = await openverseTokenPromise;
  return openverseToken;
}

export function isOpenverseAuthenticated(): boolean {
  return openverseToken !== null;
}

function openverseSkip(providerId: string, reason: string): ProviderSkip {
  return { provider: "openverse", providerId, reasons: [reason] };
}

async function searchOpenverse(context: SearchContext, query: string): Promise<SearchOutcome> {
  const cacheKey = `openverse|${query}|${OPENVERSE_PAGE_SIZE}`;
  const token = await openverseTokenFor(
    context.openverseClientId,
    context.openverseClientSecret,
  );
  const data = (await cachedJson("openverse", cacheKey, context.refresh, async () => {
    const url = new URL(OPENVERSE_SEARCH_URL);
    url.searchParams.set("q", query);
    url.searchParams.set("page_size", String(OPENVERSE_PAGE_SIZE));
    return requestJson(url, token ? { Authorization: `Bearer ${token}` } : {});
  })) as { results?: OpenverseImage[] };

  const candidates: RawCandidate[] = [];
  const skipped: ProviderSkip[] = [];

  for (const image of data.results ?? []) {
    const providerId = stringValue(image.id);
    if (!providerId) continue;

    const license = stringValue(image.license).toLowerCase();
    if (!license) {
      skipped.push(openverseSkip(providerId, "no licence recorded"));
      continue;
    }
    if (!isOpenverseLicenseAllowed(license)) {
      skipped.push(
        openverseSkip(
          providerId,
          `licence "${license}" is not on the commercial-use/modification allowlist`,
        ),
      );
      continue;
    }
    const licenseUrl = httpUrl(image.license_url);
    if (!licenseUrl) {
      skipped.push(openverseSkip(providerId, "licence URL missing or unclear"));
      continue;
    }
    if (image.mature === true) {
      skipped.push(openverseSkip(providerId, "mature content flag"));
      continue;
    }
    const sensitivity = Array.isArray(image.unstable__sensitivity)
      ? image.unstable__sensitivity.filter((value) => typeof value === "string")
      : [];
    if (sensitivity.length > 0) {
      skipped.push(openverseSkip(providerId, "sensitivity flag"));
      continue;
    }
    const filetype = stringValue(image.filetype).toLowerCase();
    if (filetype && !OPENVERSE_FILE_TYPES.has(filetype)) {
      skipped.push(openverseSkip(providerId, `filetype "${filetype}" is not a photo format`));
      continue;
    }

    const originalUrl = httpUrl(image.url);
    const thumbnailUrl = httpUrl(image.thumbnail);
    if (!originalUrl) {
      skipped.push(openverseSkip(providerId, "original image URL missing"));
      continue;
    }
    if (!thumbnailUrl) {
      skipped.push(openverseSkip(providerId, "thumbnail URL missing"));
      continue;
    }
    const width = typeof image.width === "number" ? image.width : 0;
    const height = typeof image.height === "number" ? image.height : 0;
    if (width <= 0 || height <= 0) {
      skipped.push(openverseSkip(providerId, "image dimensions missing"));
      continue;
    }

    const pageUrl = httpUrl(image.foreign_landing_url) || httpUrl(image.detail_url);
    if (!pageUrl) {
      skipped.push(openverseSkip(providerId, "source page URL missing"));
      continue;
    }

    const creator = stringValue(image.creator);
    if (license === "by" && !creator) {
      skipped.push(openverseSkip(providerId, "attribution licence without a creator"));
      continue;
    }

    const upstream = stringValue(image.source) || stringValue(image.provider);
    const sourceName = upstream ? `Openverse · ${upstream}` : providerInfo.openverse.label;
    const tags = Array.isArray(image.tags)
      ? image.tags.flatMap((tag) => {
          if (tag && typeof tag === "object" && "name" in tag) {
            const name = stringValue((tag as { name?: unknown }).name);
            return name ? [name] : [];
          }
          return [];
        })
      : [];
    const title = stringValue(image.title);
    const alt = title || (tags.length > 0 ? tags.join(", ") : query);

    candidates.push({
      provider: "openverse",
      providerId,
      pageUrl,
      photographer: creator || sourceName,
      photographerUrl: httpUrl(image.creator_url),
      sourceName,
      licenseName: openverseLicenseName(license, stringValue(image.license_version)),
      licenseUrl,
      width,
      height,
      thumbnailUrl,
      originalUrl,
      availableLongEdge: Math.max(width, height),
      alt,
      tags,
      query,
    });
  }

  return { candidates, skipped, authenticated: token !== null };
}

export async function searchProvider(
  provider: ApiProvider,
  slot: ImageSlot,
  query: string,
  context: SearchContext,
): Promise<SearchOutcome> {
  if (provider === "openverse") return searchOpenverse(context, query);
  if (provider === "pexels") {
    return {
      candidates: await searchPexels(context.pexelsKey, slot, query, context.refresh),
      skipped: [],
      authenticated: false,
    };
  }
  return {
    candidates: await searchPixabay(context.pixabayKey, slot, query, context.refresh),
    skipped: [],
    authenticated: false,
  };
}

// Anonymous Openverse allows 20 requests/minute; authenticated clients get a
// higher burst. Pixabay allows 100/minute; Pexels 200/hour.
export function requestSpacingMs(provider: ApiProvider): number {
  if (provider === "openverse") return isOpenverseAuthenticated() ? 1_500 : 3_200;
  return provider === "pixabay" ? 1_600 : 400;
}
