// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  BasicRateLimiter,
  CloudflareError,
  CookieStorageInterceptor,
  PaperbackInterceptor,
  type Request,
  type Response,
} from "@paperback/types";

import { getDisabledCdns } from "./forms/settings";
import { CDN_HOST_REGEX, CDN_PREFIXES, DOMAIN } from "./models";

export const rateLimiter = new BasicRateLimiter("rateLimiter", {
  numberOfRequests: 20,
  bufferInterval: 5,
  ignoreImages: true,
});

export const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: "stateManager" });

class MangaFireInterceptor extends PaperbackInterceptor {
  async interceptRequest(request: Request): Promise<Request> {
    let url = request.url;
    const disabled = getDisabledCdns();
    const prefix = url.match(CDN_HOST_REGEX)?.[2];
    if (prefix && disabled.includes(prefix)) {
      const enabled = CDN_PREFIXES.find((cdn) => !disabled.includes(cdn));
      if (enabled) url = url.replace(CDN_HOST_REGEX, `$1${enabled}$3`);
    }

    return {
      ...request,
      url,
      headers: {
        ...request.headers,
        referer: `${DOMAIN}/`,
        "user-agent": await Application.getDefaultUserAgent(),
      },
    };
  }

  async interceptResponse(
    _request: Request,
    _response: Response,
    data: ArrayBuffer,
  ): Promise<ArrayBuffer> {
    return data;
  }
}

export const mangaFireInterceptor = new MangaFireInterceptor("mangaFireInterceptor");

export async function makeRequest(request: Request): Promise<string> {
  const [response, buffer] = await Application.scheduleRequest(request);

  if (response.headers["cf-mitigated"] === "challenge") {
    throw new CloudflareError({
      url: `${DOMAIN}/`,
      method: "GET",
      headers: { "user-agent": await Application.getDefaultUserAgent() },
    });
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Request to ${request.url} failed with status ${response.status}`);
  }

  return Application.arrayBufferToUTF8String(buffer);
}
