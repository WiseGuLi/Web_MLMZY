/* 全站字体模式：读取用户选择，并在页面绘制前设置 html[data-font]。 */
(function () {
    'use strict';

    var THEME_KEY = 'mlmzy-appearance-theme';
    var KEY = 'mlmzy-appearance-font';
    var NAV_KEY = 'mlmzy-appearance-nav-position';
    var MOTION_KEY = 'mlmzy-appearance-motion';
    var LANG_KEY = 'mlmzy-appearance-lang';
    var DEFAULT_THEME = 'system';
    var darkSchemeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    var DEFAULT_FONT = 'serif';
    var DEFAULT_NAV_POSITION = 'top';
    var DEFAULT_MOTION = 'on';
    var DEFAULT_LANG = 'zh-CN';
    var SUPPORTED_LANGS = { 'zh-CN': true, 'zh-TW': true, 'zh-HK': true };
    var LOADING_MASKS = [
        '/icons/加载动画/加载1.svg',
        '/icons/加载动画/加载2.svg',
        '/icons/加载动画/加载3.svg'
    ];

    function readFont() {
        try {
            var value = window.localStorage.getItem(KEY);
            return value === 'sans' || value === 'serif' ? value : DEFAULT_FONT;
        } catch (error) {
            return DEFAULT_FONT;
        }
    }

    function applyFont(value) {
        var font = value === 'sans' ? 'sans' : 'serif';
        document.documentElement.setAttribute('data-font', font);
        return font;
    }

    function readNavPosition() {
        try {
            var value = window.localStorage.getItem(NAV_KEY);
            return value === 'bottom' || value === 'top' ? value : DEFAULT_NAV_POSITION;
        } catch (error) {
            return DEFAULT_NAV_POSITION;
        }
    }

    function applyNavPosition(value) {
        var position = value === 'bottom' ? 'bottom' : 'top';
        document.documentElement.setAttribute('data-nav-position', position);
        return position;
    }

    function readMotion() {
        try {
            if (window.localStorage.getItem(MOTION_KEY) === 'off') {
                window.localStorage.setItem(MOTION_KEY, DEFAULT_MOTION);
            }
        } catch (error) {}
        return DEFAULT_MOTION;
    }

    function applyMotion() {
        document.documentElement.setAttribute('data-motion', DEFAULT_MOTION);
        return DEFAULT_MOTION;
    }

    function detectBrowserLang() {
        var list = (navigator.languages && navigator.languages.length)
            ? navigator.languages
            : (navigator.language ? [navigator.language] : []);
        if (!list.length) return DEFAULT_LANG;
        var primary = String(list[0] || '').toLowerCase();
        /* 首选即为简体中文时直接返回简体，零开销 */
        if (primary === 'zh' || primary.indexOf('zh-cn') === 0 || primary.indexOf('zh-sg') === 0 || primary.indexOf('zh-hans') === 0) {
            return 'zh-CN';
        }
        /* 非简体时按优先级匹配受支持语言，无匹配则回退简体中文 */
        for (var i = 0; i < list.length; i++) {
            var code = String(list[i] || '').toLowerCase();
            if (code.indexOf('zh-hk') === 0 || code.indexOf('zh-mo') === 0) {
                return 'zh-HK';
            }
            if (code.indexOf('zh-tw') === 0 || code.indexOf('zh-hant') === 0) {
                return 'zh-TW';
            }
            if (code === 'zh' || code.indexOf('zh-cn') === 0 || code.indexOf('zh-sg') === 0 || code.indexOf('zh-hans') === 0) {
                return 'zh-CN';
            }
        }
        return DEFAULT_LANG;
    }

    function readLang() {
        try {
            var saved = window.localStorage.getItem(LANG_KEY);
            if (saved && SUPPORTED_LANGS[saved]) return saved;
        } catch (error) {}
        return detectBrowserLang();
    }

    function loadI18nScript() {
        if (document.getElementById('mlmzy-i18n-script')) return;
        var script = document.createElement('script');
        script.id = 'mlmzy-i18n-script';
        script.src = '/components/i18n.js?v=152';
        script.defer = true;
        (document.head || document.documentElement).appendChild(script);
    }

    function applyLang(value) {
        var lang = SUPPORTED_LANGS[value] ? value : DEFAULT_LANG;
        document.documentElement.setAttribute('data-lang', lang);
        document.documentElement.lang = lang;
        /* 简体中文绝不加载额外脚本或字典，保持零性能损耗 */
        if (lang === 'zh-CN') return lang;
        if (window.SiteI18n && typeof window.SiteI18n.apply === 'function') {
            window.SiteI18n.apply(lang);
        } else {
            loadI18nScript();
        }
        return lang;
    }

    function setLang(value) {
        var prev = document.documentElement.getAttribute('data-lang') || DEFAULT_LANG;
        var next = SUPPORTED_LANGS[value] ? value : DEFAULT_LANG;
        try {
            window.localStorage.setItem(LANG_KEY, next);
        } catch (error) {}
        if (next === 'zh-CN') {
            document.documentElement.setAttribute('data-lang', 'zh-CN');
            document.documentElement.lang = 'zh-CN';
            if (prev !== 'zh-CN') {
                window.location.reload();
            }
            return next;
        }
        if (prev !== 'zh-CN' && prev !== next) {
            window.location.reload();
            return next;
        }
        return applyLang(next);
    }



    function normalizeThemePref(value) {
        return value === 'dark' || value === 'light' || value === 'system' ? value : DEFAULT_THEME;
    }

    function readTheme() {
        try {
            return normalizeThemePref(window.localStorage.getItem(THEME_KEY));
        } catch (error) {
            return DEFAULT_THEME;
        }
    }

    function resolveTheme(pref) {
        var mode = normalizeThemePref(pref);
        if (mode === 'dark' || mode === 'light') return mode;
        return darkSchemeQuery && darkSchemeQuery.matches ? 'dark' : 'light';
    }

    function syncThemeColor(resolved) {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) return;
        if (resolved === 'dark') {
            if (!meta.hasAttribute('data-light-color')) {
                meta.setAttribute('data-light-color', meta.getAttribute('content') || '#9e1414');
            }
            meta.setAttribute('content', '#121214');
        } else if (meta.hasAttribute('data-light-color')) {
            meta.setAttribute('content', meta.getAttribute('data-light-color'));
        }
    }

    function applyTheme(value) {
        var pref = normalizeThemePref(value);
        var resolved = resolveTheme(pref);
        var root = document.documentElement;
        root.setAttribute('data-theme-pref', pref);
        root.setAttribute('data-theme', resolved);
        if (resolved === 'dark') {
            root.style.backgroundColor = '#121214';
            root.style.colorScheme = 'dark';
        } else {
            root.style.backgroundColor = '';
            root.style.colorScheme = 'light';
        }
        syncThemeColor(resolved);
        return pref;
    }

    if (darkSchemeQuery) {
        var onSchemeChange = function () {
            if (readTheme() === 'system') applyTheme('system');
        };
        if (typeof darkSchemeQuery.addEventListener === 'function') {
            darkSchemeQuery.addEventListener('change', onSchemeChange);
        } else if (typeof darkSchemeQuery.addListener === 'function') {
            darkSchemeQuery.addListener(onSchemeChange);
        }
    }

    /* 触屏/键鼠输入模式混合判定：先用媒体查询初始化，再随 pointerType 动态切换。 */
    var coarseQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: none) and (pointer: coarse)')
        : null;
    var lastTouchAt = 0;

    function setInputMode(mode) {
        var next = mode === 'touch' ? 'touch' : 'mouse';
        if (document.documentElement.getAttribute('data-input') !== next) {
            document.documentElement.setAttribute('data-input', next);
        }
        return next;
    }

    function detectInitialInputMode() {
        if (coarseQuery && coarseQuery.matches) return 'touch';
        if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(hover: hover)').matches) {
            return 'touch';
        }
        return 'mouse';
    }

    setInputMode(detectInitialInputMode());

    if (coarseQuery) {
        var onCoarseChange = function (e) {
            setInputMode(e.matches ? 'touch' : 'mouse');
        };
        if (typeof coarseQuery.addEventListener === 'function') {
            coarseQuery.addEventListener('change', onCoarseChange);
        } else if (typeof coarseQuery.addListener === 'function') {
            coarseQuery.addListener(onCoarseChange);
        }
    }

    document.addEventListener('pointerdown', function (event) {
        if (event.pointerType === 'touch') {
            lastTouchAt = Date.now();
            setInputMode('touch');
        } else if (event.pointerType === 'mouse' && Date.now() - lastTouchAt > 600) {
            setInputMode('mouse');
        }
    }, { passive: true, capture: true });

    document.addEventListener('pointermove', function (event) {
        if (event.pointerType === 'mouse' && Date.now() - lastTouchAt > 600) {
            setInputMode('mouse');
        }
    }, { passive: true, capture: true });

    document.addEventListener('touchstart', function () {
        lastTouchAt = Date.now();
        setInputMode('touch');
    }, { passive: true, capture: true });

    try {
        window.localStorage.removeItem('mlmzy-appearance-background');
    } catch (error) {}
    document.documentElement.removeAttribute('data-bg');

    if (typeof navigator !== 'undefined' && navigator.userAgent && navigator.userAgent.indexOf('MLMZYApp/') !== -1) {
        document.documentElement.setAttribute('data-app', 'android');
    }

    applyTheme(readTheme());
    applyFont(readFont());
    applyNavPosition(readNavPosition());
    applyMotion(readMotion());
    applyLang(readLang());

    var LOADING_WIDTHS = {
        '/icons/加载动画/加载1.svg': '118px',
        '/icons/加载动画/加载2.svg': '110px',
        '/icons/加载动画/加载3.svg': '95px'
    };

    function randomizeLoadingMask() {
        var loadingMask = LOADING_MASKS[Math.floor(Math.random() * LOADING_MASKS.length)];
        document.documentElement.style.setProperty('--loading-mask', 'url("' + loadingMask + '")');
        document.documentElement.style.setProperty('--loading-cal-w', LOADING_WIDTHS[loadingMask] || '110px');
        return loadingMask;
    }

    randomizeLoadingMask();

    var activeLoadingNodes = [];
    var STAR_ANIM_URL = '/icons/图标动画/mlm-anim-3-loop.svg?v=2';
    var starSvgBlob = null;
    var starSvgFetching = false;

    function warmStarSvgBlob() {
        if (starSvgBlob || starSvgFetching || typeof window.fetch !== 'function') return;
        starSvgFetching = true;
        window.fetch(STAR_ANIM_URL, { cache: 'force-cache' })
            .then(function (res) { return res.ok ? res.blob() : null; })
            .then(function (blob) { if (blob) starSvgBlob = blob; })
            .catch(function () {})
            .finally(function () { starSvgFetching = false; });
    }

    function visibleLoadingNodes() {
        return Array.prototype.filter.call(document.querySelectorAll('.is-loading'), function (node) {
            return !node.hidden;
        });
    }

    function revokeBannerStarBlob(banner) {
        if (!banner) return;
        var img = banner.querySelector('.loading-star-anim');
        if (img && img.dataset && img.dataset.blobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            try { URL.revokeObjectURL(img.dataset.blobUrl); } catch (e) {}
            delete img.dataset.blobUrl;
        }
    }

    function ensureLoadingBanner(node) {
        if (!node) return;
        node.classList.add('has-loading-banner');
        if (node.querySelector(':scope > .loading-banner')) return;
        var banner = document.createElement('span');
        banner.className = 'loading-banner';
        banner.setAttribute('aria-hidden', 'true');
        var star = document.createElement('img');
        star.className = 'loading-star-anim';
        if (starSvgBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            var blobUrl = URL.createObjectURL(starSvgBlob);
            star.dataset.blobUrl = blobUrl;
            star.src = blobUrl;
        } else {
            star.src = STAR_ANIM_URL;
            warmStarSvgBlob();
        }
        star.alt = '';
        star.draggable = false;
        var cal = document.createElement('span');
        cal.className = 'loading-calligraphy';
        banner.appendChild(star);
        banner.appendChild(cal);
        node.insertBefore(banner, node.firstChild);
    }

    function cleanupStaleLoadingBanners() {
        var stale = document.querySelectorAll('.has-loading-banner:not(.is-loading)');
        for (var i = 0; i < stale.length; i++) {
            stale[i].classList.remove('has-loading-banner');
            var b = stale[i].querySelector(':scope > .loading-banner');
            if (b) {
                revokeBannerStarBlob(b);
                b.remove();
            }
        }
    }

    function syncLoadingNodes(randomizeNew) {
        cleanupStaleLoadingBanners();
        var current = visibleLoadingNodes();
        var shouldRandomize = false;
        current.forEach(function (node) {
            if (activeLoadingNodes.indexOf(node) === -1) shouldRandomize = true;
            ensureLoadingBanner(node);
        });
        activeLoadingNodes = current;
        if (randomizeNew && shouldRandomize) randomizeLoadingMask();
    }

    function initLoadingRandomizer() {
        syncLoadingNodes(false);
        if (typeof window.MutationObserver !== 'function') return;

        var loadingTimer = 0;
        var observer = new window.MutationObserver(function (mutations) {
            var relevant = false;
            for (var i = 0; i < mutations.length; i++) {
                var m = mutations[i];
                if (m.type === 'attributes') {
                    var t = m.target;
                    if (t && t.classList && (t.classList.contains('is-loading') || t.classList.contains('has-loading-banner'))) {
                        relevant = true;
                        break;
                    }
                } else if ((m.addedNodes && m.addedNodes.length) || (m.removedNodes && m.removedNodes.length)) {
                    relevant = true;
                    break;
                }
            }
            if (!relevant) return;
            if (loadingTimer) return;
            loadingTimer = window.requestAnimationFrame(function () {
                loadingTimer = 0;
                syncLoadingNodes(true);
            });
        });

        observer.observe(document.body || document.documentElement, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class', 'hidden']
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLoadingRandomizer);
    } else {
        initLoadingRandomizer();
    }

    window.addEventListener('storage', function (event) {
        if (event.key === THEME_KEY) {
            applyTheme(normalizeThemePref(event.newValue));
        } else if (event.key === KEY) {
            applyFont(event.newValue === 'sans' ? 'sans' : 'serif');
        } else if (event.key === NAV_KEY) {
            applyNavPosition(event.newValue === 'bottom' ? 'bottom' : 'top');
        } else if (event.key === MOTION_KEY) {
            applyMotion(event.newValue === 'off' ? 'off' : 'on');
        }
    });

    /* 供顶栏脚本调用；即使没有这个对象，nav.js 也会直接设置属性。 */
    window.SiteFont = {
        themeKey: THEME_KEY,
        key: KEY,
        navKey: NAV_KEY,
        motionKey: MOTION_KEY,
        langKey: LANG_KEY,
        readTheme: readTheme,
        resolveTheme: resolveTheme,
        applyTheme: applyTheme,
        read: readFont,
        apply: applyFont,
        readNavPosition: readNavPosition,
        applyNavPosition: applyNavPosition,
        readMotion: readMotion,
        applyMotion: applyMotion,
        readLang: readLang,
        applyLang: applyLang,
        setLang: setLang,
        isMotionOff: function () {
            return document.documentElement.getAttribute('data-motion') === 'off';
        },
        isTouch: function () {
            return document.documentElement.getAttribute('data-input') === 'touch';
        },
        randomizeLoading: randomizeLoadingMask
    };
})();
