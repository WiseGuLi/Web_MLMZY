import { onRequestGet as __api_art_images_js_onRequestGet } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\api\\art-images.js"
import { onRequestGet as __api_article_js_onRequestGet } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\api\\article.js"
import { onRequestGet as __api_site_stats_js_onRequestGet } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\api\\site-stats.js"
import { onRequestGet as __article___path___js_onRequestGet } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\article\\[[path]].js"
import { onRequestGet as __library___path___js_onRequestGet } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\library\\[[path]].js"
import { onRequest as ____path___js_onRequest } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\[[path]].js"
import { onRequest as ___middleware_js_onRequest } from "E:\\GuLi马列毛网站\\Web_MLM\\functions\\_middleware.js"

export const routes = [
    {
      routePath: "/api/art-images",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_art_images_js_onRequestGet],
    },
  {
      routePath: "/api/article",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_article_js_onRequestGet],
    },
  {
      routePath: "/api/site-stats",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_site_stats_js_onRequestGet],
    },
  {
      routePath: "/article/:path*",
      mountPath: "/article",
      method: "GET",
      middlewares: [],
      modules: [__article___path___js_onRequestGet],
    },
  {
      routePath: "/library/:path*",
      mountPath: "/library",
      method: "GET",
      middlewares: [],
      modules: [__library___path___js_onRequestGet],
    },
  {
      routePath: "/:path*",
      mountPath: "/",
      method: "",
      middlewares: [],
      modules: [____path___js_onRequest],
    },
  {
      routePath: "/",
      mountPath: "/",
      method: "",
      middlewares: [___middleware_js_onRequest],
      modules: [],
    },
  ]