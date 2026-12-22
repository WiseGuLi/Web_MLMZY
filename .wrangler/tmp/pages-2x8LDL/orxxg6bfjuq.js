// <define:__ROUTES__>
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

// ../→ 本地预览/node_modules/wrangler/templates/pages-dev-pipeline.ts
import worker from "E:\\GuLi\u9A6C\u5217\u6BDB\u7F51\u7AD9\\Web_MLM\\.wrangler\\tmp\\pages-2x8LDL\\functionsWorker-0.8014565328178215.mjs";
import { isRoutingRuleMatch } from "E:\\GuLi\u9A6C\u5217\u6BDB\u7F51\u7AD9\\\u2192 \u672C\u5730\u9884\u89C8\\node_modules\\wrangler\\templates\\pages-dev-util.ts";
export * from "E:\\GuLi\u9A6C\u5217\u6BDB\u7F51\u7AD9\\Web_MLM\\.wrangler\\tmp\\pages-2x8LDL\\functionsWorker-0.8014565328178215.mjs";
var routes = define_ROUTES_default;
var pages_dev_pipeline_default = {
  fetch(request, env, context) {
    const { pathname } = new URL(request.url);
    for (const exclude of routes.exclude) {
      if (isRoutingRuleMatch(pathname, exclude)) {
        return env.ASSETS.fetch(request);
      }
    }
    for (const include of routes.include) {
      if (isRoutingRuleMatch(pathname, include)) {
        const workerAsHandler = worker;
        if (workerAsHandler.fetch === void 0) {
          throw new TypeError("Entry point missing `fetch` handler");
        }
        return workerAsHandler.fetch(request, env, context);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
export {
  pages_dev_pipeline_default as default
};
//# sourceMappingURL=orxxg6bfjuq.js.map
