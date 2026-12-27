/* 全站独立字典多语言引擎：仅在非简体中文时按需加载，绝不干预简体中文用户。
   只替换网站 UI 静态文字，严格跳过文章正文、文库书目、箴言、资源列表等动态配置内容。 */
(function () {
    'use strict';

    var SUPPORTED = { 'zh-TW': true, 'zh-HK': true };
    var SKIP_SELECTOR = [
        '[data-no-i18n]',
        '#bookList',
        '#articleBody',
        '.article-body',
        '#categoryList',
        '#mobileCategoryList',
        '#articleList',
        '#announcementList',
        '#noticeBannerTitle',
        '.site-banner-run',
        '#quoteTextPrimary',
        '#quoteSourcePrimary',
        '#deskBooksList',
        '#deskArticlesList',
        '#siteSearchResults',
        '#articleSearchResults',
        '#feedbackList',
        '#voteList',
        '#collectList',
        '.resource-list',
        '.video-list',
        '.music-list',
        '.music-track-title',
        '#intlTimeline',
        '#intlGallery',
        'script',
        'style',
        'noscript',
        'textarea',
        'code',
        'pre',
        '.katex'
    ].join(',');

    var dictCache = Object.create(null);
    var activeLang = 'zh-CN';
    var activeDict = null;
    var observer = null;
    var rafId = 0;

    function getAssetVer() {
        var scripts = document.querySelectorAll('script[src*="/components/i18n.js"]');
        for (var i = 0; i < scripts.length; i++) {
            var m = (scripts[i].getAttribute('src') || '').match(/[?&]v=([^&]+)/);
            if (m) return m[1];
        }
        return '132';
    }

    function translateText(raw, dict) {
        if (!raw || !dict) return raw;
        var trimmed = raw.trim();
        if (!trimmed) return raw;

        var normalized = trimmed.replace(/\s+/g, ' ');
        if (dict.strings) {
            if (Object.prototype.hasOwnProperty.call(dict.strings, trimmed)) {
                return raw.replace(trimmed, dict.strings[trimmed]);
            }
            if (normalized !== trimmed && Object.prototype.hasOwnProperty.call(dict.strings, normalized)) {
                return raw.replace(trimmed, dict.strings[normalized]);
            }
        }

        if (dict.phrases && dict.phrases.length) {
            var out = raw;
            for (var i = 0; i < dict.phrases.length; i++) {
                var pair = dict.phrases[i];
                if (out.indexOf(pair[0]) !== -1) {
                    out = out.split(pair[0]).join(pair[1]);
                }
            }
            return out;
        }
        return raw;
    }

    function shouldSkipElement(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.matches && el.matches(SKIP_SELECTOR)) return true;
        if (el.closest && el.closest(SKIP_SELECTOR)) return true;
        return false;
    }

    function translateSubtree(root, dict) {
        if (!root || !dict) return;

        if (root === document || root === document.documentElement) {
            if (document.title) {
                var nextTitle = translateText(document.title, dict);
                if (nextTitle !== document.title) document.title = nextTitle;
            }
        }

        var targetRoot = root === document ? (document.body || document.documentElement) : root;
        if (!targetRoot) return;
        if (targetRoot.nodeType === 1 && shouldSkipElement(targetRoot)) return;

        var walker = document.createTreeWalker(
            targetRoot,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode: function (node) {
                    if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
                    var parent = node.parentElement;
                    if (!parent || shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        var textNode;
        while ((textNode = walker.nextNode())) {
            var cur = textNode.nodeValue;
            var next = translateText(cur, dict);
            if (next !== cur) textNode.nodeValue = next;
        }

        var attrTargets = targetRoot.querySelectorAll
            ? targetRoot.querySelectorAll('[placeholder], [title], [aria-label]')
            : [];
        for (var i = 0; i < attrTargets.length; i++) {
            var el = attrTargets[i];
            if (shouldSkipElement(el)) continue;
            ['placeholder', 'title', 'aria-label'].forEach(function (attr) {
                var val = el.getAttribute(attr);
                if (!val) return;
                var nextVal = translateText(val, dict);
                if (nextVal !== val) el.setAttribute(attr, nextVal);
            });
        }
    }

    function ensureObserver() {
        if (observer || typeof window.MutationObserver !== 'function') return;
        observer = new window.MutationObserver(function (mutations) {
            if (!activeDict || activeLang === 'zh-CN') return;
            var needRun = false;
            for (var i = 0; i < mutations.length; i++) {
                if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
                    needRun = true;
                    break;
                }
            }
            if (!needRun || rafId) return;
            rafId = window.requestAnimationFrame(function () {
                rafId = 0;
                if (activeDict && activeLang !== 'zh-CN') {
                    translateSubtree(document, activeDict);
                }
            });
        });
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });
    }

    function fetchDict(lang) {
        if (dictCache[lang]) return Promise.resolve(dictCache[lang]);
        var ver = getAssetVer();
        var cacheKey = 'mlmzy-i18n:' + lang + ':' + ver;
        try {
            var cached = window.sessionStorage.getItem(cacheKey);
            if (cached) {
                var parsed = JSON.parse(cached);
                if (parsed && parsed.strings) {
                    dictCache[lang] = parsed;
                    return Promise.resolve(parsed);
                }
            }
        } catch (e) {}

        return fetch('/components/i18n/' + encodeURIComponent(lang) + '.json?v=' + encodeURIComponent(ver))
            .then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then(function (data) {
                dictCache[lang] = data;
                try {
                    window.sessionStorage.setItem(cacheKey, JSON.stringify(data));
                } catch (e) {}
                return data;
            });
    }

    function applyLang(lang) {
        if (!SUPPORTED[lang]) return Promise.resolve(false);
        activeLang = lang;
        document.documentElement.setAttribute('data-lang', lang);
        document.documentElement.lang = lang;

        return fetchDict(lang)
            .then(function (dict) {
                activeDict = dict;
                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', function () {
                        translateSubtree(document, dict);
                        ensureObserver();
                    }, { once: true });
                } else {
                    translateSubtree(document, dict);
                    ensureObserver();
                }
                return true;
            })
            .catch(function (err) {
                console.warn('语言字典加载失败:', err);
                return false;
            });
    }

    window.SiteI18n = {
        apply: applyLang,
        getLang: function () { return activeLang; }
    };

    var initial = document.documentElement.getAttribute('data-lang') || 'zh-CN';
    if (SUPPORTED[initial]) {
        applyLang(initial);
    }
})();
