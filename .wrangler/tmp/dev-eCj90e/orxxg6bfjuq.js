var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/bundle-fF6WF1/strip-cf-connecting-ip-header.js
function stripCfConnectingIPHeader(input, init) {
  const request = new Request(input, init);
  request.headers.delete("CF-Connecting-IP");
  return request;
}
__name(stripCfConnectingIPHeader, "stripCfConnectingIPHeader");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    return Reflect.apply(target, thisArg, [
      stripCfConnectingIPHeader.apply(null, argArray)
    ]);
  }
});

// .wrangler/tmp/pages-2x8LDL/functionsWorker-0.8014565328178215.mjs
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
function stripCfConnectingIPHeader2(input, init) {
  const request = new Request(input, init);
  request.headers.delete("CF-Connecting-IP");
  return request;
}
__name(stripCfConnectingIPHeader2, "stripCfConnectingIPHeader");
__name2(stripCfConnectingIPHeader2, "stripCfConnectingIPHeader");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    return Reflect.apply(target, thisArg, [
      stripCfConnectingIPHeader2.apply(null, argArray)
    ]);
  }
});
var VALID_STATUSES = ["pending", "considering", "done", "rejected"];
function jsonResponse(payload, status) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
__name(jsonResponse, "jsonResponse");
__name2(jsonResponse, "jsonResponse");
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string")
    return false;
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length)
    return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
__name2(constantTimeEqual, "constantTimeEqual");
function authorize(context) {
  const expected = context.env && context.env.ADMIN_PASSWORD;
  if (!expected) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "\u5C1A\u672A\u5728 Cloudflare Pages \u73AF\u5883\u53D8\u91CF\u4E2D\u8BBE\u7F6E ADMIN_PASSWORD\u3002" },
        503
      )
    };
  }
  const provided = context.request.headers.get("X-Admin-Password") || "";
  if (!provided || !constantTimeEqual(provided, String(expected))) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: "\u7BA1\u7406\u5BC6\u7801\u4E0D\u6B63\u786E\u3002" }, 401)
    };
  }
  return { ok: true };
}
__name(authorize, "authorize");
__name2(authorize, "authorize");
async function purgePublicFeedbackCache(context) {
  try {
    if (typeof caches === "undefined" || !caches.default)
      return;
    const currentOrigin = new URL(context.request.url).origin;
    const origins = Array.from(/* @__PURE__ */ new Set([currentOrigin, "https://mlmzy.org", "https://www.mlmzy.org"]));
    await Promise.all(
      origins.map(
        (origin) => caches.default.delete(new Request(origin + "/api/feedback?v=1", { method: "GET" }))
      )
    );
  } catch (err) {
  }
}
__name(purgePublicFeedbackCache, "purgePublicFeedbackCache");
__name2(purgePublicFeedbackCache, "purgePublicFeedbackCache");
async function onRequestGet(context) {
  const auth = authorize(context);
  if (!auth.ok)
    return auth.response;
  const db = context.env && context.env.FEEDBACK_DB;
  if (!db) {
    return jsonResponse({ ok: false, error: "\u53CD\u9988\u6570\u636E\u5E93\u5C1A\u672A\u7ED1\u5B9A\uFF08FEEDBACK_DB\uFF09\u3002" }, 503);
  }
  const url = new URL(context.request.url);
  const statusParam = (url.searchParams.get("status") || "pending").trim();
  const filterValid = VALID_STATUSES.includes(statusParam);
  try {
    const countsResult = await db.prepare("SELECT status, COUNT(*) AS cnt FROM feedback GROUP BY status").all();
    const counts = { all: 0, pending: 0, considering: 0, done: 0, rejected: 0 };
    const countRows = Array.isArray(countsResult && countsResult.results) ? countsResult.results : [];
    for (const row of countRows) {
      const key = String(row.status || "");
      const n = Number(row.cnt || 0);
      if (Object.prototype.hasOwnProperty.call(counts, key)) {
        counts[key] = n;
      }
      counts.all += n;
    }
    const listResult = filterValid ? await db.prepare(
      "SELECT id, content, status, reply, created_at FROM feedback WHERE status = ? ORDER BY id DESC LIMIT 100"
    ).bind(statusParam).all() : await db.prepare("SELECT id, content, status, reply, created_at FROM feedback ORDER BY id DESC LIMIT 100").all();
    const items = Array.isArray(listResult && listResult.results) ? listResult.results : [];
    return jsonResponse({ ok: true, counts, items }, 200);
  } catch (err) {
    return jsonResponse({ ok: false, error: "\u8BFB\u53D6\u53CD\u9988\u6570\u636E\u5931\u8D25\u3002" }, 500);
  }
}
__name(onRequestGet, "onRequestGet");
__name2(onRequestGet, "onRequestGet");
async function onRequestPatch(context) {
  const auth = authorize(context);
  if (!auth.ok)
    return auth.response;
  const db = context.env && context.env.FEEDBACK_DB;
  if (!db) {
    return jsonResponse({ ok: false, error: "\u53CD\u9988\u6570\u636E\u5E93\u5C1A\u672A\u7ED1\u5B9A\uFF08FEEDBACK_DB\uFF09\u3002" }, 503);
  }
  let body;
  try {
    body = await context.request.json();
  } catch (err) {
    return jsonResponse({ ok: false, error: "\u8BF7\u6C42\u683C\u5F0F\u9519\u8BEF\u3002" }, 400);
  }
  const id = Number(body && body.id);
  const status = typeof (body && body.status) === "string" ? body.status.trim() : "";
  const reply = typeof (body && body.reply) === "string" ? body.reply.trim().slice(0, 500) : null;
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: "\u65E0\u6548\u7684\u8BB0\u5F55 ID\u3002" }, 400);
  }
  if (status && !VALID_STATUSES.includes(status)) {
    return jsonResponse({ ok: false, error: "\u65E0\u6548\u7684\u72B6\u6001\u503C\u3002" }, 400);
  }
  if (!status && reply === null) {
    return jsonResponse({ ok: false, error: "\u672A\u63D0\u4F9B\u8981\u66F4\u65B0\u7684\u5B57\u6BB5\u3002" }, 400);
  }
  try {
    if (status && reply !== null) {
      await db.prepare("UPDATE feedback SET status = ?, reply = ? WHERE id = ?").bind(status, reply, id).run();
    } else if (status) {
      await db.prepare("UPDATE feedback SET status = ? WHERE id = ?").bind(status, id).run();
    } else {
      await db.prepare("UPDATE feedback SET reply = ? WHERE id = ?").bind(reply, id).run();
    }
    await purgePublicFeedbackCache(context);
    return jsonResponse({ ok: true, id, status: status || void 0, reply }, 200);
  } catch (err) {
    return jsonResponse({ ok: false, error: "\u66F4\u65B0\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002" }, 500);
  }
}
__name(onRequestPatch, "onRequestPatch");
__name2(onRequestPatch, "onRequestPatch");
async function onRequestDelete(context) {
  const auth = authorize(context);
  if (!auth.ok)
    return auth.response;
  const db = context.env && context.env.FEEDBACK_DB;
  if (!db) {
    return jsonResponse({ ok: false, error: "\u53CD\u9988\u6570\u636E\u5E93\u5C1A\u672A\u7ED1\u5B9A\uFF08FEEDBACK_DB\uFF09\u3002" }, 503);
  }
  let body;
  try {
    body = await context.request.json();
  } catch (err) {
    return jsonResponse({ ok: false, error: "\u8BF7\u6C42\u683C\u5F0F\u9519\u8BEF\u3002" }, 400);
  }
  const id = Number(body && body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: "\u65E0\u6548\u7684\u8BB0\u5F55 ID\u3002" }, 400);
  }
  try {
    await db.prepare("DELETE FROM feedback WHERE id = ?").bind(id).run();
    await purgePublicFeedbackCache(context);
    return jsonResponse({ ok: true, id }, 200);
  } catch (err) {
    return jsonResponse({ ok: false, error: "\u5220\u9664\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002" }, 500);
  }
}
__name(onRequestDelete, "onRequestDelete");
__name2(onRequestDelete, "onRequestDelete");
var LIST_URL = "https://b2-list.wise-gulily.workers.dev/";
var PREFIX = "\u9769\u547D\u6587\u827A/\u7F8E\u672F\u56FE\u7247/";
var CATEGORIES = ["\u96D5\u5851", "\u7ED8\u753B", "\u5E74\u753B", "\u5BA3\u4F20\u753B"];
function jsonResponse2(data, status = 200, cache = "no-store") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(jsonResponse2, "jsonResponse2");
__name2(jsonResponse2, "jsonResponse");
async function onRequestGet2(context) {
  const url = new URL(context.request.url);
  const category = (url.searchParams.get("category") || "\u5BA3\u4F20\u753B").trim();
  if (CATEGORIES.indexOf(category) === -1) {
    return jsonResponse2({ error: "Unknown category", images: [] }, 400);
  }
  const prefix = PREFIX + category + "/";
  let payload;
  try {
    const response = await fetch(LIST_URL + "?prefix=" + encodeURIComponent(prefix), {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      return jsonResponse2({ error: "B2 listing HTTP " + response.status, images: [] }, 502);
    }
    payload = await response.json();
  } catch (error) {
    return jsonResponse2({ error: "B2 listing unavailable", images: [] }, 502);
  }
  const list = Array.isArray(payload) ? payload : payload && (payload.files || payload.objects) || [];
  const images = [];
  for (const item of list) {
    const name = String(item && item.name || "");
    if (!name.startsWith(prefix))
      continue;
    const rest = name.slice(prefix.length);
    const parts = rest.split("/");
    if (parts.length < 1 || !parts[parts.length - 1])
      continue;
    if (!/\.(webp|wepb)$/i.test(name))
      continue;
    images.push({
      category,
      name: parts[parts.length - 1],
      key: name,
      url: item.url || ""
    });
  }
  images.sort(function(a, b) {
    return a.name.localeCompare(b.name, "zh-CN", { numeric: true });
  });
  return jsonResponse2({ images, count: images.length, category }, 200, "public, max-age=300");
}
__name(onRequestGet2, "onRequestGet2");
__name2(onRequestGet2, "onRequestGet");
var R2_ORIGIN = "https://files.mlmzy.org";
function textResponse(message, status) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
__name(textResponse, "textResponse");
__name2(textResponse, "textResponse");
function isUnsafePart(value) {
  return !value || value === "." || value === ".." || /[/\\\u0000-\u001f]/.test(value);
}
__name(isUnsafePart, "isUnsafePart");
__name2(isUnsafePart, "isUnsafePart");
async function onRequestGet3(context) {
  const url = new URL(context.request.url);
  const category = (url.searchParams.get("category") || "").trim();
  const rawName = (url.searchParams.get("name") || "").trim();
  const name = rawName.replace(/\.md$/i, "");
  if (!category || !name) {
    return textResponse("\u7F3A\u5C11\u6587\u7AE0\u5206\u7C7B\u6216\u6587\u7AE0\u540D\u3002", 400);
  }
  if (category.length > 200 || name.length > 300 || isUnsafePart(category) || isUnsafePart(name)) {
    return textResponse("\u6587\u7AE0\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
  }
  const target = R2_ORIGIN + "/" + ["\u6587\u7AE0", category, name + ".md"].map((part) => encodeURIComponent(part)).join("/");
  let upstream;
  try {
    upstream = await fetch(target, {
      headers: {
        Accept: "text/markdown, text/plain;q=0.9, */*;q=0.8"
      }
    });
  } catch (error) {
    return textResponse("\u65E0\u6CD5\u8FDE\u63A5\u6587\u7AE0\u5B58\u50A8\u3002", 502);
  }
  if (!upstream.ok) {
    return textResponse("\u6587\u7AE0\u6B63\u6587\u4E0D\u5B58\u5728\u3002", upstream.status === 404 ? 404 : 502);
  }
  const body = await upstream.text();
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(onRequestGet3, "onRequestGet3");
__name2(onRequestGet3, "onRequestGet");
var CACHE_TTL_SECONDS = 600;
var RATE_LIMIT_MINUTES = 10;
var MIN_CONTENT_LEN = 4;
var MAX_CONTENT_LEN = 500;
var MAX_PUBLIC_ITEMS = 20;
function jsonResponse3(payload, status, extraHeaders) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8"
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(payload), { status, headers });
}
__name(jsonResponse3, "jsonResponse3");
__name2(jsonResponse3, "jsonResponse");
async function hashIp(rawIp) {
  const data = new TextEncoder().encode("mlmzy-feedback-v1:" + (rawIp || "unknown"));
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex.slice(0, 32);
}
__name(hashIp, "hashIp");
__name2(hashIp, "hashIp");
async function onRequestGet4(context) {
  const db = context.env && context.env.FEEDBACK_DB;
  if (!db) {
    return jsonResponse3({ ok: false, error: "\u53CD\u9988\u6570\u636E\u5E93\u5C1A\u672A\u7ED1\u5B9A\uFF08FEEDBACK_DB\uFF09\u3002" }, 503, {
      "Cache-Control": "no-store"
    });
  }
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheUrl = new URL(context.request.url);
  cacheUrl.search = "?v=1";
  const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return new Response(cached.body, {
        status: cached.status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      });
    }
  }
  try {
    const result = await db.prepare(
      "SELECT id, content, status, reply, created_at FROM feedback WHERE status IN ('considering', 'done') ORDER BY id DESC LIMIT " + MAX_PUBLIC_ITEMS
    ).all();
    const items = Array.isArray(result && result.results) ? result.results : [];
    const payload = { ok: true, items, fetchedAt: Date.now() };
    if (cache) {
      const edgeResponse = jsonResponse3(payload, 200, {
        "Cache-Control": "public, max-age=" + CACHE_TTL_SECONDS
      });
      context.waitUntil(cache.put(cacheKey, edgeResponse));
    }
    return jsonResponse3(payload, 200, {
      "Cache-Control": "no-cache"
    });
  } catch (err) {
    return jsonResponse3({ ok: false, error: "\u8BFB\u53D6\u53CD\u9988\u5217\u8868\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002" }, 500, {
      "Cache-Control": "no-store"
    });
  }
}
__name(onRequestGet4, "onRequestGet4");
__name2(onRequestGet4, "onRequestGet");
async function onRequestPost(context) {
  const db = context.env && context.env.FEEDBACK_DB;
  if (!db) {
    return jsonResponse3({ ok: false, error: "\u53CD\u9988\u6570\u636E\u5E93\u5C1A\u672A\u7ED1\u5B9A\uFF08FEEDBACK_DB\uFF09\u3002" }, 503, {
      "Cache-Control": "no-store"
    });
  }
  let body;
  try {
    body = await context.request.json();
  } catch (err) {
    return jsonResponse3({ ok: false, error: "\u8BF7\u6C42\u683C\u5F0F\u9519\u8BEF\u3002" }, 400, {
      "Cache-Control": "no-store"
    });
  }
  const rawContent = body && typeof body.content === "string" ? body.content : "";
  const content = rawContent.replace(/\r\n?/g, "\n").trim();
  if (content.length < MIN_CONTENT_LEN) {
    return jsonResponse3(
      { ok: false, error: "\u8BF7\u81F3\u5C11\u8F93\u5165 " + MIN_CONTENT_LEN + " \u4E2A\u5B57\uFF0C\u4EE5\u4FBF\u6211\u4EEC\u4E86\u89E3\u5177\u4F53\u95EE\u9898\u6216\u5EFA\u8BAE\u3002" },
      400,
      { "Cache-Control": "no-store" }
    );
  }
  if (content.length > MAX_CONTENT_LEN) {
    return jsonResponse3(
      { ok: false, error: "\u5355\u6761\u53CD\u9988\u6700\u591A\u652F\u6301 " + MAX_CONTENT_LEN + " \u5B57\uFF0C\u8BF7\u7CBE\u7B80\u540E\u518D\u63D0\u4EA4\u3002" },
      400,
      { "Cache-Control": "no-store" }
    );
  }
  const clientIp = context.request.headers.get("CF-Connecting-IP") || (context.request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() || "unknown";
  const ipHash = await hashIp(clientIp);
  try {
    const recent = await db.prepare(
      "SELECT id FROM feedback WHERE ip_hash = ? AND datetime(created_at) >= datetime('now', '+8 hours', '-" + RATE_LIMIT_MINUTES + " minutes') ORDER BY id DESC LIMIT 1"
    ).bind(ipHash).first();
    if (recent) {
      return jsonResponse3(
        { ok: false, error: "\u60A8\u521A\u521A\u5DF2\u7ECF\u63D0\u4EA4\u8FC7\u53CD\u9988\u4E86\uFF0C\u6BCF 10 \u5206\u949F\u6700\u591A\u63D0\u4EA4 1 \u6761\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002" },
        429,
        { "Cache-Control": "no-store" }
      );
    }
    await db.prepare("INSERT INTO feedback (content, status, ip_hash) VALUES (?, 'pending', ?)").bind(content, ipHash).run();
    return jsonResponse3(
      { ok: true, message: "\u63D0\u4EA4\u6210\u529F\uFF01\u611F\u8C22\u4F60\u7684\u53CD\u9988\uFF0C\u7AD9\u957F\u5BA1\u6838\u540E\u4F1A\u51B3\u5B9A\u662F\u5426\u516C\u5F00\u5C55\u793A\u3002" },
      201,
      { "Cache-Control": "no-store" }
    );
  } catch (err) {
    return jsonResponse3({ ok: false, error: "\u63D0\u4EA4\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002" }, 500, {
      "Cache-Control": "no-store"
    });
  }
}
__name(onRequestPost, "onRequestPost");
__name2(onRequestPost, "onRequestPost");
var STATS_ORIGIN = "https://librecounter.org";
var SITE = "www.mlmzy.org";
var ALLOWED_DAYS = [7, 14, 30];
var DEFAULT_DAYS = 30;
function jsonResponse4(data, status = 200, cache = "no-store") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(jsonResponse4, "jsonResponse4");
__name2(jsonResponse4, "jsonResponse");
async function onRequestGet5(context) {
  const url = new URL(context.request.url);
  const rawDays = Number.parseInt(url.searchParams.get("days") || "", 10);
  const days = ALLOWED_DAYS.includes(rawDays) ? rawDays : DEFAULT_DAYS;
  const target = `${STATS_ORIGIN}/${SITE}/siteStats?days=${days}`;
  let upstream;
  try {
    upstream = await fetch(target, {
      headers: {
        Accept: "application/json"
      }
    });
  } catch (error) {
    return jsonResponse4({ error: "Stats service unavailable" }, 502);
  }
  if (!upstream.ok) {
    return jsonResponse4({ error: "Stats service HTTP " + upstream.status }, 502);
  }
  let payload;
  try {
    payload = await upstream.json();
  } catch (error) {
    return jsonResponse4({ error: "Invalid stats response" }, 502);
  }
  return jsonResponse4(payload, 200, "public, max-age=300, s-maxage=300");
}
__name(onRequestGet5, "onRequestGet5");
__name2(onRequestGet5, "onRequestGet");
async function onRequestGet6(context) {
  try {
    if (!context.env || !context.env.ASSETS)
      return context.next();
    const url = new URL(context.request.url);
    const isSearch = /^\/article\/search(?:\/|$)/.test(url.pathname);
    const assetPath = isSearch ? "/article/search/index.html" : "/article/index.html";
    const assetResponse = await context.env.ASSETS.fetch(
      new Request(new URL(assetPath, url.origin).toString(), {
        method: "GET",
        headers: { Accept: "text/html" }
      })
    );
    if (!assetResponse.ok)
      return context.next();
    return new Response(assetResponse.body, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    return context.next();
  }
}
__name(onRequestGet6, "onRequestGet6");
__name2(onRequestGet6, "onRequestGet");
async function onRequestGet7(context) {
  try {
    if (!context.env || !context.env.ASSETS)
      return context.next();
    const assetUrl = new URL("/library/index.html", context.request.url);
    const assetResponse = await context.env.ASSETS.fetch(
      new Request(assetUrl.toString(), {
        method: "GET",
        headers: { Accept: "text/html" }
      })
    );
    if (!assetResponse.ok)
      return context.next();
    return new Response(assetResponse.body, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    return context.next();
  }
}
__name(onRequestGet7, "onRequestGet7");
__name2(onRequestGet7, "onRequestGet");
var BLOCKED_ASSET = /\.(?:js|css|ya?ml|csv)$/i;
var LEGACY_REDIRECTS = {
  "/tutorial/navigation": "/navigation/",
  "/tutorial/navigation/": "/navigation/"
};
function isAssetNavigation(request) {
  const destination = request.headers.get("Sec-Fetch-Dest") || "";
  if (destination === "script" || destination === "style")
    return false;
  const mode = request.headers.get("Sec-Fetch-Mode") || "";
  if (mode === "navigate")
    return true;
  const accept = request.headers.get("Accept") || "";
  return /text\/html/i.test(accept);
}
__name(isAssetNavigation, "isAssetNavigation");
__name2(isAssetNavigation, "isAssetNavigation");
async function notFoundResponse(context, url) {
  const asset = await context.env.ASSETS.fetch(
    new Request(new URL("/404.html", url.origin).toString(), {
      method: "GET",
      headers: { Accept: "text/html" }
    })
  );
  return new Response(asset.body, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(notFoundResponse, "notFoundResponse");
__name2(notFoundResponse, "notFoundResponse");
async function onRequest(context) {
  const request = context.request;
  const url = new URL(request.url);
  if (!context.env || !context.env.ASSETS)
    return context.next();
  if (request.method === "GET" || request.method === "HEAD") {
    if (url.pathname === "/tutorial/navigation/search" || url.pathname === "/tutorial/navigation/search/") {
      const target = new URL("/navigation/", url.origin);
      target.search = url.search || "?=";
      return Response.redirect(target.toString(), 301);
    }
    const redirectTarget = LEGACY_REDIRECTS[url.pathname];
    if (redirectTarget) {
      return Response.redirect(
        new URL(redirectTarget + url.search, url.origin).toString(),
        301
      );
    }
  }
  if (BLOCKED_ASSET.test(url.pathname) && isAssetNavigation(request)) {
    return notFoundResponse(context, url);
  }
  const response = await context.env.ASSETS.fetch(request);
  if (response.status === 404) {
    return notFoundResponse(context, url);
  }
  return response;
}
__name(onRequest, "onRequest");
__name2(onRequest, "onRequest");
var SHARED_VER = "121";
var ANDROID_VIEWPORT_SCALE = "0.95";
var DARK_TOKENS_CSS = '@view-transition{navigation:auto}html[data-theme="dark"]{color-scheme:dark;--paper:#121214;--paper-deep:#1a1a1e;--card:#1e1e23;--surface-hover:#28282f;--ink:#f1f1f4;--ink-soft:#d4d4dc;--muted:#a1a1ad;--line:#2f2f37;--red:#e85d5d;--red-dark:#f47a7a;--red-fill:#b32626;--red-fill-hover:#33333c;--red-soft:rgba(232,93,93,0.14);--on-red:#ffffff;--quote-bg:#6b1616;--quote-bg-hover:#7d1c1c;--gold:#d6b166;--nav-bg:rgba(18,18,20,0.88);--nav-border:rgba(255,255,255,0.09);--nav-shadow:0 2px 14px rgba(0,0,0,0.48);--nav-ink:#e2e2ea;--nav-red:#f05e5e;--nav-drawer-bg:#17171a;--nav-sub-mobile-bg:#1f1f24;--nav-blue:#6fb2f7;--nav-blue-hover:#9bcaf9}@media(prefers-color-scheme:dark){html:not([data-theme="light"]),html:not([data-theme="light"]) body{background-color:#121214!important;color:#f1f1f4!important}}html[data-theme="dark"],html[data-theme="dark"] body{background-color:#121214!important;background-image:none!important;color:#f1f1f4!important}html[data-theme="dark"]::view-transition,html[data-theme="dark"]::view-transition-group(root),html[data-theme="dark"]::view-transition-image-pair(root){background-color:#121214}';
async function onRequest2(context) {
  const response = await context.next();
  const url = new URL(context.request.url);
  const contentType = response.headers.get("Content-Type") || "";
  const isComponent = url.pathname.startsWith("/components/");
  if (isComponent) {
    const headers = new Headers(response.headers);
    if (url.searchParams.has("v")) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else {
      headers.set("Cache-Control", "no-cache");
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
  if ((response.status === 200 || response.status === 404) && contentType.includes("text/html")) {
    const cookieHeader = context.request.headers.get("Cookie") || "";
    const themeMatch = cookieHeader.match(/(?:^|;\s*)mlmzy_theme=(dark|light)(?:;|$)/);
    const isCookieDark = Boolean(themeMatch && themeMatch[1] === "dark");
    const userAgent = context.request.headers.get("User-Agent") || "";
    const isAndroidApp = userAgent.includes("MLMZYApp/");
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-cache");
    headers.set("Vary", "Cookie, User-Agent");
    headers.delete("Content-Length");
    const htmlResponse = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
    if (typeof HTMLRewriter === "function") {
      const extraDarkCss = isCookieDark ? 'html:not([data-theme="light"]),html:not([data-theme="light"]) body{background-color:#121214!important;background-image:none!important;color:#f1f1f4!important}' : "";
      const antiFlashSnippet = '<meta name="color-scheme" content="' + (isCookieDark ? "dark" : "light dark") + '"><link rel="preload" as="fetch" crossorigin href="/components/nav.html?v=' + SHARED_VER + '"><link rel="preload" as="fetch" crossorigin href="/components/footer.html?v=' + SHARED_VER + '"><style id="anti-flash-dark">' + DARK_TOKENS_CSS + extraDarkCss + '</style><script>(function(){try{var V="' + SHARED_VER + '";var t=localStorage.getItem("mlmzy-appearance-theme")||"system";var d=t==="dark"||(t!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);var resolved=d?"dark":"light";var r=document.documentElement;if(navigator.userAgent&&navigator.userAgent.indexOf("MLMZYApp/")!==-1){r.setAttribute("data-app","android");}r.setAttribute("data-theme-pref",t);r.setAttribute("data-theme",resolved);r.setAttribute("data-motion","on");try{localStorage.setItem("mlmzy-appearance-motion","on");}catch(e){}try{document.cookie="mlmzy_theme="+resolved+"; path=/; max-age=31536000; SameSite=Lax";}catch(e){}var m=document.querySelector("meta[name=color-scheme]");if(d){r.style.backgroundColor="#121214";r.style.colorScheme="dark";if(m)m.setAttribute("content","dark");}else{r.style.backgroundColor="";r.style.colorScheme="light";if(m)m.setAttribute("content","light");}var f=window.fetch;if(f&&!f.__mlmzyVer){var P="mlmzy-frag:";try{if(localStorage.getItem("mlmzy-frag-ver")!==V){for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k&&k.indexOf(P)===0)localStorage.removeItem(k);}localStorage.setItem("mlmzy-frag-ver",V);}}catch(e){}var fetchRetry=function(u,o,n){return f.call(window,u,o).then(function(res){if(!res.ok&&n>0)throw new Error(res.status);return res;}).catch(function(err){if(n<=0)throw err;return new Promise(function(ok){setTimeout(ok,(4-n)*450);}).then(function(){return fetchRetry(u,o,n-1);});});};var w=function(u,o){if(typeof u==="string"&&u.indexOf("/components/")===0){var base=u.split("?")[0];var verUrl=base+"?v="+V;if(base==="/components/nav.html"||base==="/components/footer.html"){try{var cached=localStorage.getItem(P+verUrl);if(cached){return Promise.resolve(new Response(cached,{status:200,headers:{"Content-Type":"text/html; charset=utf-8"}}));}}catch(e){}return fetchRetry(verUrl,o,3).then(function(res){if(res.ok){res.clone().text().then(function(txt){if(txt&&txt.length>80){try{localStorage.setItem(P+verUrl,txt);}catch(e){}}});}return res;});}return f.call(this,verUrl,o);}return f.call(this,u,o);};w.__mlmzyVer=1;window.fetch=w;}}catch(e){}})();<\/script>';
      let rewriter = new HTMLRewriter().on("head", {
        element(el) {
          el.prepend(antiFlashSnippet, { html: true });
        }
      }).on('link[href^="/components/"]', {
        element(el) {
          const href = el.getAttribute("href");
          if (href) {
            el.setAttribute("href", href.split("?")[0] + "?v=" + SHARED_VER);
          }
        }
      }).on('script[src^="/components/"]', {
        element(el) {
          const src = el.getAttribute("src");
          if (src) {
            el.setAttribute("src", src.split("?")[0] + "?v=" + SHARED_VER);
          }
        }
      });
      if (isCookieDark || isAndroidApp) {
        rewriter = rewriter.on("html", {
          element(el) {
            if (isAndroidApp) {
              el.setAttribute("data-app", "android");
            }
            if (isCookieDark) {
              el.setAttribute("data-theme", "dark");
              const prevStyle = el.getAttribute("style") || "";
              el.setAttribute("style", "background-color:#121214;color-scheme:dark;" + prevStyle);
            }
          }
        });
      }
      if (isAndroidApp) {
        rewriter = rewriter.on('meta[name="viewport"]', {
          element(el) {
            el.setAttribute("content", "width=device-width, initial-scale=" + ANDROID_VIEWPORT_SCALE + ", minimum-scale=" + ANDROID_VIEWPORT_SCALE);
          }
        });
      }
      if (isCookieDark) {
        rewriter = rewriter.on('meta[name="theme-color"]', {
          element(el) {
            const orig = el.getAttribute("content") || "#9e1414";
            if (!el.hasAttribute("data-light-color")) {
              el.setAttribute("data-light-color", orig);
            }
            el.setAttribute("content", "#121214");
          }
        });
      }
      return rewriter.transform(htmlResponse);
    }
    return htmlResponse;
  }
  return response;
}
__name(onRequest2, "onRequest2");
__name2(onRequest2, "onRequest");
var routes = [
  {
    routePath: "/api/admin/feedback",
    mountPath: "/api/admin",
    method: "DELETE",
    middlewares: [],
    modules: [onRequestDelete]
  },
  {
    routePath: "/api/admin/feedback",
    mountPath: "/api/admin",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet]
  },
  {
    routePath: "/api/admin/feedback",
    mountPath: "/api/admin",
    method: "PATCH",
    middlewares: [],
    modules: [onRequestPatch]
  },
  {
    routePath: "/api/art-images",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet2]
  },
  {
    routePath: "/api/article",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet3]
  },
  {
    routePath: "/api/feedback",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet4]
  },
  {
    routePath: "/api/feedback",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost]
  },
  {
    routePath: "/api/site-stats",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet5]
  },
  {
    routePath: "/article/:path*",
    mountPath: "/article",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet6]
  },
  {
    routePath: "/library/:path*",
    mountPath: "/library",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet7]
  },
  {
    routePath: "/:path*",
    mountPath: "/",
    method: "",
    middlewares: [],
    modules: [onRequest]
  },
  {
    routePath: "/",
    mountPath: "/",
    method: "",
    middlewares: [onRequest2],
    modules: []
  }
];
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
__name2(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name2(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name2(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name2(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name2(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name2(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
__name2(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
__name2(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name2(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
__name2(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
__name2(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
__name2(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
__name2(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
__name2(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
__name2(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
__name2(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");
__name2(pathToRegexp, "pathToRegexp");
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult) {
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: mountMatchResult.path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
__name2(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name2(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: () => {
            isFailOpen = true;
          }
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name2((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
var drainBody = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
__name2(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = pages_template_worker_default;
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
__name2(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
__name2(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");
__name2(__facade_invoke__, "__facade_invoke__");
var __Facade_ScheduledController__ = /* @__PURE__ */ __name(class {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof __Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
}, "__Facade_ScheduledController__");
__name2(__Facade_ScheduledController__, "__Facade_ScheduledController__");
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name2(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name2(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
__name2(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = (request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    };
    #dispatcher = (type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    };
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
__name2(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;

// ../→ 本地预览/node_modules/wrangler/templates/pages-dev-util.ts
function isRoutingRuleMatch(pathname, routingRule) {
  if (!pathname) {
    throw new Error("Pathname is undefined.");
  }
  if (!routingRule) {
    throw new Error("Routing rule is undefined.");
  }
  const ruleRegExp = transformRoutingRuleToRegExp(routingRule);
  return pathname.match(ruleRegExp) !== null;
}
__name(isRoutingRuleMatch, "isRoutingRuleMatch");
function transformRoutingRuleToRegExp(rule) {
  let transformedRule;
  if (rule === "/" || rule === "/*") {
    transformedRule = rule;
  } else if (rule.endsWith("/*")) {
    transformedRule = `${rule.substring(0, rule.length - 2)}(/*)?`;
  } else if (rule.endsWith("/")) {
    transformedRule = `${rule.substring(0, rule.length - 1)}(/)?`;
  } else if (rule.endsWith("*")) {
    transformedRule = rule;
  } else {
    transformedRule = `${rule}(/)?`;
  }
  transformedRule = `^${transformedRule.replaceAll(/\./g, "\\.").replaceAll(/\*/g, ".*")}$`;
  return new RegExp(transformedRule);
}
__name(transformRoutingRuleToRegExp, "transformRoutingRuleToRegExp");

// .wrangler/tmp/pages-2x8LDL/orxxg6bfjuq.js
var define_ROUTES_default = {
  version: 1,
  include: [
    "/*"
  ],
  exclude: [
    "/icons/*",
    "/pictures/*",
    "/favicon.ico",
    "/manifest.json",
    "/manifest.webmanifest",
    "/sw.js",
    "/components/katex/*"
  ]
};
var routes2 = define_ROUTES_default;
var pages_dev_pipeline_default = {
  fetch(request, env, context) {
    const { pathname } = new URL(request.url);
    for (const exclude of routes2.exclude) {
      if (isRoutingRuleMatch(pathname, exclude)) {
        return env.ASSETS.fetch(request);
      }
    }
    for (const include of routes2.include) {
      if (isRoutingRuleMatch(pathname, include)) {
        const workerAsHandler = middleware_loader_entry_default;
        if (workerAsHandler.fetch === void 0) {
          throw new TypeError("Entry point missing `fetch` handler");
        }
        return workerAsHandler.fetch(request, env, context);
      }
    }
    return env.ASSETS.fetch(request);
  }
};

// ../→ 本地预览/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default2 = drainBody2;

// ../→ 本地预览/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError2(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError2(e.cause)
  };
}
__name(reduceError2, "reduceError");
var jsonError2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError2(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default2 = jsonError2;

// .wrangler/tmp/bundle-fF6WF1/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__2 = [
  middleware_ensure_req_body_drained_default2,
  middleware_miniflare3_json_error_default2
];
var middleware_insertion_facade_default2 = pages_dev_pipeline_default;

// ../→ 本地预览/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__2 = [];
function __facade_register__2(...args) {
  __facade_middleware__2.push(...args.flat());
}
__name(__facade_register__2, "__facade_register__");
function __facade_invokeChain__2(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__2(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__2, "__facade_invokeChain__");
function __facade_invoke__2(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__2(request, env, ctx, dispatch, [
    ...__facade_middleware__2,
    finalMiddleware
  ]);
}
__name(__facade_invoke__2, "__facade_invoke__");

// .wrangler/tmp/bundle-fF6WF1/middleware-loader.entry.ts
var __Facade_ScheduledController__2 = class {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof __Facade_ScheduledController__2)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
__name(__Facade_ScheduledController__2, "__Facade_ScheduledController__");
function wrapExportedHandler2(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__2(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__2(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler2, "wrapExportedHandler");
function wrapWorkerEntrypoint2(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  return class extends klass {
    #fetchDispatcher = (request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    };
    #dispatcher = (type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__2(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    };
    fetch(request) {
      return __facade_invoke__2(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint2, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY2;
if (typeof middleware_insertion_facade_default2 === "object") {
  WRAPPED_ENTRY2 = wrapExportedHandler2(middleware_insertion_facade_default2);
} else if (typeof middleware_insertion_facade_default2 === "function") {
  WRAPPED_ENTRY2 = wrapWorkerEntrypoint2(middleware_insertion_facade_default2);
}
var middleware_loader_entry_default2 = WRAPPED_ENTRY2;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__2 as __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default2 as default
};
//# sourceMappingURL=orxxg6bfjuq.js.map
