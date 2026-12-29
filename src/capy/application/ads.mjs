import { UA } from "../adapters/capy/client-version.mjs";

const AD_THROTTLE_MS = 20_000;
const MAX_STORED_THROTTLES = 2000;
const recentAds = new Map();

export function isAdsModelId(modelId) {
  // Free ad models end with "-ads" (zai/glm-5.3-flash-ads, deepseek/...-ads).
  return /(?:^|[-/])ads$/iu.test(String(modelId ?? "").trim());
}

export function isAdsGateError(error) {
  if (!error)
    return false;
  const detail = typeof error.detail === "string" ? error.detail : "";
  const code = typeof error.code === "string" ? error.code : "";
  const message = typeof error.message === "string" ? error.message : "";
  return /ads[_-]?(?:not[_-]?loaded|required|blocked|limit|gate)/iu.test(`${detail} ${code}`)
    || /ads pay for this free model/iu.test(`${message} ${detail}`);
}

function normalizeAdsPayload(body) {
  if (!body)
    return [];
  if (Array.isArray(body))
    return body.filter((item) => item && typeof item === "object");
  if (typeof body !== "object")
    return [];
  if (typeof body.adText === "string" || typeof body.impUrl === "string" || typeof body.title === "string")
    return [body];
  if (Array.isArray(body.ads))
    return body.ads.filter((item) => item && typeof item === "object");
  if (body.ad && typeof body.ad === "object")
    return [body.ad];
  return [];
}

function combinedSignal(timeoutMs, outer) {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!outer)
    return timeout;
  if (typeof AbortSignal.any === "function")
    return AbortSignal.any([outer, timeout]);
  return timeout;
}

async function warmAsset(fetchImpl, url, signal) {
  if (!fetchImpl || typeof url !== "string" || !/^https?:\/\//iu.test(url))
    return;
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: {
        "user-agent": UA,
        referer: "https://capy.ai/",
        accept: "image/*,*/*;q=0.8",
      },
      signal: combinedSignal(8000, signal),
    });
    await res.body?.cancel?.().catch(() => {});
  } catch {}
}

/**
 * Follow the web flow for Capy free ad models: ask the thread for an ad, then
 * load the creative and impression URL like a browser so the upstream counts
 * the ad as shown. Never throw: ad loading must not break the chat request.
 * Returns the list of loaded ad summaries.
 */
export async function loadJamAds({ app, jwt, orgId, jamId, clientId = "", signal, force = false, fetchImpl, onWarn } = {}) {
  if (!app || !orgId || !jamId)
    return [];
  const key = `${orgId}:${jamId}`;
  const now = Date.now();
  if (!force) {
    const last = recentAds.get(key) ?? 0;
    if (now - last < AD_THROTTLE_MS)
      return [];
  }
  recentAds.set(key, now);
  if (recentAds.size > MAX_STORED_THROTTLES) {
    for (const [k, at] of recentAds) {
      if (now - at > 5 * 60_000)
        recentAds.delete(k);
    }
  }
  let body;
  try {
    body = await app.getJamAd(jwt, orgId, jamId, signal, clientId);
  } catch (error) {
    onWarn?.(`加载广告失败：${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
  const ads = normalizeAdsPayload(body);
  const assetFetch = fetchImpl || app.fetchImpl;
  const loaded = [];
  for (const ad of ads.slice(0, 3)) {
    for (const url of [ad.favicon, ad.brandImage, ad.impUrl])
      await warmAsset(assetFetch, url, signal);
    loaded.push({
      jamId,
      brand: ad.brandName || "",
      title: ad.title || "",
    });
  }
  return loaded;
}

/** Visible for tests: forget throttled keys. */
export function resetAdsThrottle() {
  recentAds.clear();
}
