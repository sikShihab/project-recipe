import { EventEmitter } from "node:events";
import http from "node:http";
import { PassThrough } from "node:stream";
import type { ClientRequest, IncomingHttpHeaders, IncomingMessage, RequestOptions } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPublicMedia, fetchPublicPage } from "../lib/importing/safe-fetch";

type MockResponse = {
  statusCode?: number;
  headers?: IncomingHttpHeaders;
  body?: string | Buffer;
};

function mockHttpResponses(responses: MockResponse[]) {
  return vi.spyOn(http, "request").mockImplementation(((
    _options: RequestOptions,
    callback?: (response: IncomingMessage) => void,
  ) => {
    const request = new EventEmitter() as ClientRequest;
    request.setTimeout = (() => request) as ClientRequest["setTimeout"];
    request.destroy = ((error?: Error) => {
      if (error) queueMicrotask(() => request.emit("error", error));
      return request;
    }) as ClientRequest["destroy"];
    request.end = (() => {
      queueMicrotask(() => {
        const next = responses.shift();
        if (!next) {
          request.emit("error", new Error("No mock response configured"));
          return;
        }
        const response = new PassThrough() as PassThrough & {
          statusCode: number;
          headers: IncomingHttpHeaders;
        };
        response.statusCode = next.statusCode ?? 200;
        response.headers = next.headers ?? { "content-type": "text/html" };
        callback?.(response as unknown as IncomingMessage);
        request.emit("close");
        response.end(next.body ?? "<html>Recipe</html>");
      });
    }) as ClientRequest["end"];
    return request;
  }) as typeof http.request);
}

const originalMaxBytes = process.env.RECIPE_IMPORT_MAX_BYTES;

beforeEach(() => {
  process.env.RECIPE_IMPORT_MAX_BYTES = "65536";
});

afterEach(() => {
  vi.restoreAllMocks();
  if (originalMaxBytes === undefined) delete process.env.RECIPE_IMPORT_MAX_BYTES;
  else process.env.RECIPE_IMPORT_MAX_BYTES = originalMaxBytes;
});

describe("safe page response sizes", () => {
  it("fetches normal pages and requests identity encoding", async () => {
    const request = mockHttpResponses([{ body: "<html>Recipe</html>" }]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).resolves.toMatchObject({
      html: "<html>Recipe</html>",
      statusCode: 200,
    });
    expect((request.mock.calls[0][0] as RequestOptions).headers).toMatchObject({
      "Accept-Encoding": "identity",
    });
  });

  it("uses the 5 MiB default and rejects an oversized declared length", async () => {
    delete process.env.RECIPE_IMPORT_MAX_BYTES;
    mockHttpResponses([{
      headers: { "content-type": "text/html", "content-length": String(5 * 1024 * 1024 + 1) },
    }]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).rejects.toMatchObject({
      code: "content_too_large",
      message: expect.stringContaining("manually"),
    });
  });

  it.each(["65535", "10485761", "invalid"])("falls back to 5 MiB for invalid limit %s", async (value) => {
    process.env.RECIPE_IMPORT_MAX_BYTES = value;
    mockHttpResponses([{
      headers: { "content-type": "text/html", "content-length": String(5 * 1024 * 1024 + 1) },
    }]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).rejects.toMatchObject({
      code: "content_too_large",
    });
  });

  it("accepts a configured limit up to 10 MiB", async () => {
    process.env.RECIPE_IMPORT_MAX_BYTES = String(10 * 1024 * 1024);
    const body = Buffer.alloc(6 * 1024 * 1024, 97);
    mockHttpResponses([{ headers: { "content-type": "text/html" }, body }]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).resolves.toMatchObject({
      html: body.toString("utf8"),
    });
  });

  it("streams safely when Content-Length is missing or misleading", async () => {
    for (const headers of [
      { "content-type": "text/html" },
      { "content-type": "text/html", "content-length": "1" },
    ]) {
      mockHttpResponses([{ headers, body: Buffer.alloc(65537, 97) }]);
      await expect(fetchPublicPage("http://93.184.216.34/recipe")).rejects.toMatchObject({
        code: "content_too_large",
      });
      vi.restoreAllMocks();
    }
  });

  it("rejects compressed responses", async () => {
    mockHttpResponses([{
      headers: { "content-type": "text/html", "content-encoding": "gzip" },
      body: "compressed",
    }]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).rejects.toMatchObject({
      code: "unsupported_content",
    });
  });

  it("enforces the cap on redirect response bodies", async () => {
    const request = mockHttpResponses([{
      statusCode: 302,
      headers: { location: "/next", "content-length": "65537" },
    }]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).rejects.toMatchObject({
      code: "content_too_large",
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("enforces the cap on redirected destinations", async () => {
    const request = mockHttpResponses([
      { statusCode: 302, headers: { location: "http://1.1.1.1/large" } },
      { headers: { "content-type": "text/html", "content-length": "65537" } },
    ]);

    await expect(fetchPublicPage("http://93.184.216.34/recipe")).rejects.toMatchObject({
      code: "content_too_large",
    });
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe("pinned video media fetch", () => {
  it("returns supported video bytes", async () => {
    const body = Buffer.from("video-bytes");
    mockHttpResponses([{
      headers: { "content-type": "video/mp4", "content-length": String(body.length) },
      body,
    }]);

    await expect(fetchPublicMedia("http://93.184.216.34/video", { maxBytes: 65536 })).resolves.toMatchObject({
      body,
      contentType: "video/mp4",
    });
  });

  it("rejects non-video responses", async () => {
    mockHttpResponses([{ headers: { "content-type": "text/html" }, body: "not a video" }]);

    await expect(fetchPublicMedia("http://93.184.216.34/video", { maxBytes: 65536 })).rejects.toMatchObject({
      code: "unsupported_content",
    });
  });

  it("enforces the actual byte limit without Content-Length", async () => {
    mockHttpResponses([{
      headers: { "content-type": "video/mp4" },
      body: Buffer.alloc(65537, 97),
    }]);

    await expect(fetchPublicMedia("http://93.184.216.34/video", { maxBytes: 65536 })).rejects.toMatchObject({
      code: "content_too_large",
    });
  });

  it("checks every redirect destination", async () => {
    const request = mockHttpResponses([
      { statusCode: 302, headers: { location: "http://1.1.1.1/video" } },
      { headers: { "content-type": "video/mp4", "content-length": "65537" } },
    ]);

    await expect(fetchPublicMedia("http://93.184.216.34/video", { maxBytes: 65536 })).rejects.toMatchObject({
      code: "content_too_large",
    });
    expect(request).toHaveBeenCalledTimes(2);
  });
});