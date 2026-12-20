/* 全站字体模式：读取用户选择，并在页面绘制前设置 html[data-font]。 */
(function () {
    'use strict';

    var THEME_KEY = 'mlmzy-appearance-theme';
    var KEY = 'mlmzy-appearance-font';
    var NAV_KEY = 'mlmzy-appearance-nav-position';
    var MOTION_KEY = 'mlmzy-appearance-motion';
    var DEFAULT_THEME = 'system';
    var darkSchemeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    var DEFAULT_FONT = 'serif';
    var DEFAULT_NAV_POSITION = 'top';
    var DEFAULT_MOTION = 'on';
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

    function writeThemeCookie(resolved) {
        try {
            document.cookie = 'mlmzy_theme=' + resolved + '; path=/; max-age=31536000; SameSite=Lax';
        } catch (error) {}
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
        writeThemeCookie(resolved);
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

    function randomizeLoadingMask() {
        var loadingMask = LOADING_MASKS[Math.floor(Math.random() * LOADING_MASKS.length)];
        document.documentElement.style.setProperty('--loading-mask', 'url("' + loadingMask + '")');
        return loadingMask;
    }

    randomizeLoadingMask();

    var activeLoadingNodes = [];

    function visibleLoadingNodes() {
        return Array.prototype.filter.call(document.querySelectorAll('.is-loading'), function (node) {
            return !node.hidden;
        });
    }

    function syncLoadingNodes(randomizeNew) {
        var current = visibleLoadingNodes();
        var shouldRandomize = false;
        current.forEach(function (node) {
            if (activeLoadingNodes.indexOf(node) === -1) shouldRandomize = true;
        });
        activeLoadingNodes = current;
        if (randomizeNew && shouldRandomize) randomizeLoadingMask();
    }

    function initLoadingRandomizer() {
        /* 初始加载状态使用页面绘制前选中的图案。 */
        syncLoadingNodes(false);
        if (typeof window.MutationObserver !== 'function') return;

        var loadingTimer = 0;
        var observer = new window.MutationObserver(function (mutations) {
            var relevant = false;
            for (var i = 0; i < mutations.length; i++) {
                var m = mutations[i];
                if (m.type === 'attributes') {
                    var t = m.target;
                    if (t && t.classList && t.classList.contains('is-loading')) {
                        relevant = true;
                        break;
                    }
                } else if (m.addedNodes && m.addedNodes.length) {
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
        readTheme: readTheme,
        resolveTheme: resolveTheme,
        applyTheme: applyTheme,
        read: readFont,
        apply: applyFont,
        readNavPosition: readNavPosition,
        applyNavPosition: applyNavPosition,
        readMotion: readMotion,
        applyMotion: applyMotion,
        isMotionOff: function () {
            return document.documentElement.getAttribute('data-motion') === 'off';
        },
        isTouch: function () {
            return document.documentElement.getAttribute('data-input') === 'touch';
        },
        randomizeLoading: randomizeLoadingMask
    };
})();

/* 有框按钮左下角五角星悬停动效。 */
(function () {
    'use strict';

    var STAR_CLASS = 'has-button-star';
    var scanFrame = 0;

    function isBorderedButton(element) {
        if (!element || element.nodeType !== 1) return false;
        if (element.classList.contains(STAR_CLASS)) return false;
        if (element.closest('[data-no-button-star]')) return false;
        if (element.disabled) return false;

        var style = window.getComputedStyle(element);
        if (style.display === 'none' || style.display === 'inline' || style.visibility === 'hidden') return false;
        if (style.pointerEvents === 'none') return false;
        if (style.position === 'fixed' || style.position === 'absolute') return false;

        var sides = ['Top', 'Right', 'Bottom', 'Left'];
        for (var i = 0; i < sides.length; i++) {
            var side = sides[i];
            if (parseFloat(style['border' + side + 'Width']) <= 0) return false;
            if (style['border' + side + 'Style'] === 'none' || style['border' + side + 'Style'] === 'hidden') return false;
        }

        var rect = element.getBoundingClientRect();
        if (rect.width < 24 || rect.height < 16) return false;
        if (rect.height > 120 || rect.width > 680) return false;

        if (element.matches('a.card, .feature-card, .hero-quote, .entry-card, .book-card, .article-card, .reference-card')) return false;
        return true;
    }

    function starSizeFor(element) {
        var height = element.getBoundingClientRect().height;
        return Math.max(14, Math.min(30, Math.round(height * 0.5)));
    }

    function refreshStarSizes() {
        var buttons = document.querySelectorAll('.has-button-star');
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].style.setProperty('--button-star-size', starSizeFor(buttons[i]) + 'px');
        }
    }

    function addStar(element) {
        if (element.dataset.buttonStarChecked === '1') return;
        element.dataset.buttonStarChecked = '1';
        if (!isBorderedButton(element)) return;
        element.classList.add(STAR_CLASS);
        element.style.setProperty('--button-star-size', starSizeFor(element) + 'px');
        if (window.getComputedStyle(element).position === 'static') {
            element.classList.add('is-button-star-static');
        }
        var star = document.createElement('span');
        star.className = 'button-star';
        star.setAttribute('aria-hidden', 'true');
        element.appendChild(star);
    }

    function scan(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var candidates = scope.querySelectorAll('main button:not([data-button-star-checked]), main a:not([data-button-star-checked]), main [role="button"]:not([data-button-star-checked]), main summary.book-btn:not([data-button-star-checked])');
        for (var i = 0; i < candidates.length; i++) addStar(candidates[i]);
    }

    function scheduleScan() {
        if (scanFrame) return;
        scanFrame = window.requestAnimationFrame(function () {
            scanFrame = 0;
            scan(document);
        });
    }

    function initStarObserver() {
        scheduleScan();
        var mainEl = document.querySelector('main');
        if (!mainEl || typeof window.MutationObserver !== 'function') return;
        new window.MutationObserver(function (mutations) {
            for (var i = 0; i < mutations.length; i++) {
                if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
                    scheduleScan();
                    return;
                }
            }
        }).observe(mainEl, {
            childList: true,
            subtree: true
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initStarObserver);
    } else {
        initStarObserver();
    }

    window.addEventListener('resize', refreshStarSizes);
})();
