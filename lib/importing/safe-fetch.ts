import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const MIN_MAX_BYTES = 64 * 1024;
const MAX_MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const REQUEST_TIMEOUT_MS = 4_000;
const MEDIA_REQUEST_TIMEOUT_MS = 15_000;
const DNS_TIMEOUT_MS = 2_000;
const IMPORT_DEADLINE_MS = 6_000;
const MEDIA_IMPORT_DEADLINE_MS = 60_000;
const allowedPorts = new Set([80, 443]);
const cloudServiceAddresses = new Set(["168.63.129.16"]);

function maxResponseBytes() {
  const configured = process.env.RECIPE_IMPORT_MAX_BYTES?.trim();
  if (!configured || !/^\d+$/.test(configured)) return DEFAULT_MAX_BYTES;
  const value = Number(configured);
  return Number.isSafeInteger(value) && value >= MIN_MAX_BYTES && value <= MAX_MAX_BYTES
    ? value
    : DEFAULT_MAX_BYTES;
}

function isResponseTooLarge(contentLength: string | undefined, maxBytes: number) {
  return Boolean(contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > maxBytes);
}

export class ImportError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "ImportError";
  }
}

export function validateImportUrl(input: string): URL {
  if (input.length > 2048 || /[\u0000-\u0020\\]/.test(input)) {
    throw new ImportError("Enter a valid public web URL.", "invalid_url");
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new ImportError("Enter a valid public web URL.", "invalid_url");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new ImportError("Only HTTP and HTTPS links can be imported.", "unsupported_protocol");
  }
  if (url.username || url.password) {
    throw new ImportError("URLs containing credentials cannot be imported.", "invalid_url");
  }
  if (!url.hostname || url.hostname.endsWith(".") || url.hostname.includes("%")) {
    throw new ImportError("Enter a valid public web URL.", "invalid_url");
  }
  const expectedPort = url.protocol === "https:" ? 443 : 80;
  if (url.port && (!/^\d+$/.test(url.port) || !allowedPorts.has(Number(url.port)) || Number(url.port) !== expectedPort)) {
    throw new ImportError("This URL uses an unsupported port.", "unsupported_port");
  }
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test")
  ) {
    throw new ImportError("This address is not publicly accessible.", "blocked_destination");
  }
  const literal = host.replace(/^\[|\]$/g, "");
  if (ipaddr.isValid(literal) && !isPublicAddress(literal)) {
    throw new ImportError("This address is not publicly accessible.", "blocked_destination");
  }
  url.hash = "";
  return url;
}

export function isPublicAddress(address: string) {
  try {
    const parsed = ipaddr.parse(address);
    return parsed.range() === "unicast" && !cloudServiceAddresses.has(parsed.toString());
  } catch {
    return false;
  }
}

export function validateRedirectTarget(currentUrl: URL, location: string): URL {
  let nextUrl: URL;
  try {
    nextUrl = validateImportUrl(new URL(location, currentUrl).toString());
  } catch (error) {
    if (error instanceof ImportError) {
      throw new ImportError("The source redirected to an unsupported address.", "unsafe_redirect");
    }
    throw error;
  }
  if (currentUrl.protocol === "https:" && nextUrl.protocol !== "https:") {
    throw new ImportError("Secure source redirects must remain on HTTPS.", "unsafe_redirect");
  }
  return nextUrl;
}

export async function resolvePublicAddress(hostname: string, timeoutMs = DNS_TIMEOUT_MS) {
  const normalizedHost = hostname.replace(/^\[|\]$/g, "");
  let addresses: Array<{ address: string; family: number }>;
  try {
    if (ipaddr.isValid(normalizedHost)) {
      addresses = [{ address: normalizedHost, family: ipaddr.parse(normalizedHost).kind() === "ipv4" ? 4 : 6 }];
    } else {
      addresses = await Promise.race([
        dns.lookup(normalizedHost, { all: true, verbatim: true }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("dns_timeout")), timeoutMs)),
      ]);
    }
  } catch {
    throw new ImportError("The source website could not be reached.", "source_unavailable");
  }
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new ImportError("This address is not publicly accessible.", "blocked_destination");
  }
  return addresses[0];
}

type ResponseData = { statusCode: number; headers: http.IncomingHttpHeaders; body: Buffer };
export type PublicPage = { finalUrl: string; html: string; contentType: string; statusCode: number };
export type PublicMediaFile = { finalUrl: string; body: Buffer; contentType: string };

type RequestPolicy = {
  maxBytes: number;
  accept: string;
  allowedContentTypes: string[];
  requireContentType: boolean;
  unsupportedMessage: string;
  oversizedMessage: string;
};

const pageRequestPolicy: Omit<RequestPolicy, "maxBytes"> = {
  accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
  allowedContentTypes: ["text/html", "application/xhtml+xml", "text/plain"],
  requireContentType: false,
  unsupportedMessage: "This link does not return a supported web page.",
  oversizedMessage: "This page is too large to import. Add the recipe manually instead.",
};

const mediaRequestPolicy: Omit<RequestPolicy, "maxBytes"> = {
  accept: "video/mp4,video/webm,video/quicktime,video/mpeg,video/avi,video/x-flv,video/wmv,video/3gpp,application/octet-stream",
  allowedContentTypes: [
    "video/mp4", "video/webm", "video/quicktime", "video/mpeg", "video/mpg",
    "video/avi", "video/x-msvideo", "video/x-flv", "video/wmv", "video/3gpp",
    "application/octet-stream",
  ],
  requireContentType: true,
  unsupportedMessage: "The source did not provide a supported video file.",
  oversizedMessage: "This video is too large to import. Upload a smaller video instead.",
};

function requestPinned(
  url: URL,
  address: { address: string; family: number },
  timeoutMs: number,
  policy: RequestPolicy,
): Promise<ResponseData> {
  const client = url.protocol === "https:" ? https : http;
  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  const path = `${url.pathname || "/"}${url.search}`;
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    let settled = false;
    const req = client.request({
      protocol: url.protocol,
      hostname: url.hostname.replace(/^\[|\]$/g, ""),
      port,
      method: "GET",
      path,
      agent: false,
      maxHeaderSize: 16_384,
      servername: ipaddr.isValid(url.hostname.replace(/^\[|\]$/g, "")) ? undefined : url.hostname,
      lookup: (_hostname, options, callback) => {
        if (typeof options === "object" && options.all) {
          callback(null, [{ address: address.address, family: address.family }]);
        } else {
          callback(null, address.address, address.family);
        }
      },
      headers: {
        Accept: policy.accept,
        "Accept-Encoding": "identity",
        "User-Agent": "ProjectRecipeBot/1.0 (+https://github.com/sikShihab/project-recipe)",
        Connection: "close",
      },
    }, (response) => {
      const statusCode = response.statusCode ?? 0;
      const contentEncoding = response.headers["content-encoding"];
      const contentType = response.headers["content-type"]?.split(";")[0].trim().toLowerCase();
      const isRedirect = [301, 302, 303, 307, 308].includes(statusCode);
      if (contentEncoding && contentEncoding.toLowerCase() !== "identity") {
        response.destroy();
        reject(new ImportError("The source response uses an unsupported encoding.", "unsupported_content"));
        return;
      }
      if (!isRedirect && ((policy.requireContentType && !contentType) ||
        (contentType && !policy.allowedContentTypes.includes(contentType)))) {
        response.destroy();
        reject(new ImportError(policy.unsupportedMessage, "unsupported_content"));
        return;
      }
      if (isResponseTooLarge(response.headers["content-length"], policy.maxBytes)) {
        response.destroy();
        reject(new ImportError(policy.oversizedMessage, "content_too_large"));
        return;
      }
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > policy.maxBytes) {
          response.destroy(new ImportError(policy.oversizedMessage, "content_too_large"));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        if (settled) return;
        settled = true;
        resolve({ statusCode, headers: response.headers, body: Buffer.concat(chunks) });
      });
      response.on("error", (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      });
    });
    const deadline = setTimeout(() => {
      req.destroy(new ImportError("The source website took too long to respond.", "source_timeout"));
    }, timeoutMs);
    req.on("close", () => clearTimeout(deadline));
    req.setTimeout(timeoutMs, () => {
      req.destroy(new ImportError("The source website took too long to respond.", "source_timeout"));
    });
    req.on("error", (error) => {
      if (settled) return;
      settled = true;
      reject(error instanceof ImportError ? error : new ImportError("The source website could not be reached.", "source_unavailable"));
    });
    req.end();
  });
}

async function fetchPublicResource(
  input: string,
  policy: RequestPolicy,
  options: {
    allowErrorStatus?: boolean;
    beforeRequest?: (url: URL) => Promise<void>;
    deadlineMs?: number;
    requestTimeoutMs?: number;
  } = {},
) {
  let url = validateImportUrl(input);
  const deadline = Date.now() + (options.deadlineMs ?? IMPORT_DEADLINE_MS);
  const maxBytes = policy.maxBytes;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ImportError("The source website took too long to respond.", "source_timeout");
    await options.beforeRequest?.(new URL(url.toString()));
    const address = await resolvePublicAddress(url.hostname, Math.min(DNS_TIMEOUT_MS, remaining));
    const requestTime = Math.min(options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS, deadline - Date.now());
    if (requestTime <= 0) throw new ImportError("The source website took too long to respond.", "source_timeout");
    const response = await requestPinned(url, address, requestTime, policy);
    if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
      const location = response.headers.location;
      if (!location) throw new ImportError("The source page redirected unexpectedly.", "unsafe_redirect");
      if (redirects === MAX_REDIRECTS) throw new ImportError("The source page redirected too many times.", "too_many_redirects");
      url = validateRedirectTarget(url, location);
      continue;
    }
    if ((response.statusCode < 200 || response.statusCode >= 300) && !options.allowErrorStatus) {
      throw new ImportError("The source website could not be read.", "source_unavailable");
    }
    return { finalUrl: url.toString(), ...response };
  }
  throw new ImportError("The source page could not be fetched.", "source_unavailable");
}

export async function fetchPublicPage(
  input: string,
  options: { allowErrorStatus?: boolean; beforeRequest?: (url: URL) => Promise<void> } = {},
): Promise<PublicPage> {
  const response = await fetchPublicResource(input, {
    ...pageRequestPolicy,
    maxBytes: maxResponseBytes(),
  }, options);
  return {
    finalUrl: response.finalUrl,
    html: response.body.toString("utf8"),
    contentType: response.headers["content-type"] ?? "text/html",
    statusCode: response.statusCode,
  };
}

export async function fetchPublicMedia(
  input: string,
  options: {
    maxBytes: number;
    beforeRequest?: (url: URL) => Promise<void>;
    deadlineMs?: number;
    requestTimeoutMs?: number;
  },
): Promise<PublicMediaFile> {
  const response = await fetchPublicResource(input, {
    ...mediaRequestPolicy,
    maxBytes: options.maxBytes,
  }, {
    ...options,
    deadlineMs: options.deadlineMs ?? MEDIA_IMPORT_DEADLINE_MS,
    requestTimeoutMs: options.requestTimeoutMs ?? MEDIA_REQUEST_TIMEOUT_MS,
  });
  return {
    finalUrl: response.finalUrl,
    body: response.body,
    contentType: response.headers["content-type"]?.split(";")[0].trim().toLowerCase() ?? "",
  };
}
