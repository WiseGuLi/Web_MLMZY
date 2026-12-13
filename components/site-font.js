/* 全站字体模式：读取用户选择，并在页面绘制前设置 html[data-font]。 */
(function () {
    'use strict';

    var KEY = 'mlmzy-appearance-font';
    var NAV_KEY = 'mlmzy-appearance-nav-position';
    var BG_KEY = 'mlmzy-appearance-background';
    var DEFAULT_FONT = 'serif';
    var DEFAULT_NAV_POSITION = 'top';
    var DEFAULT_BACKGROUND = 'cream';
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

    function readBackground() {
        try {
            var value = window.localStorage.getItem(BG_KEY);
            return value === 'white' || value === 'cream' ? value : DEFAULT_BACKGROUND;
        } catch (error) {
            return DEFAULT_BACKGROUND;
        }
    }

    function applyBackground(value) {
        var background = value === 'white' ? 'white' : 'cream';
        document.documentElement.setAttribute('data-bg', background);
        return background;
    }

    applyFont(readFont());
    applyNavPosition(readNavPosition());
    applyBackground(readBackground());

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

        var observer = new window.MutationObserver(function () {
            syncLoadingNodes(true);
        });

        observer.observe(document.documentElement, {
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
        if (event.key === KEY) {
            applyFont(event.newValue === 'sans' ? 'sans' : 'serif');
        } else if (event.key === NAV_KEY) {
            applyNavPosition(event.newValue === 'bottom' ? 'bottom' : 'top');
        } else if (event.key === BG_KEY) {
            applyBackground(event.newValue === 'white' ? 'white' : 'cream');
        }
    });

    /* 供顶栏脚本调用；即使没有这个对象，nav.js 也会直接设置属性。 */
    window.SiteFont = {
        key: KEY,
        navKey: NAV_KEY,
        bgKey: BG_KEY,
        read: readFont,
        apply: applyFont,
        readNavPosition: readNavPosition,
        applyNavPosition: applyNavPosition,
        readBackground: readBackground,
        applyBackground: applyBackground,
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
        var candidates = scope.querySelectorAll('main button, main a, main [role="button"], main summary.book-btn');
        for (var i = 0; i < candidates.length; i++) addStar(candidates[i]);
    }

    function scheduleScan() {
        window.cancelAnimationFrame(scanFrame);
        scanFrame = window.requestAnimationFrame(function () {
            scan(document);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', scheduleScan);
    } else {
        scheduleScan();
    }

    if (typeof window.MutationObserver === 'function') {
        new window.MutationObserver(scheduleScan).observe(document.documentElement, {
            childList: true,
            subtree: true
        });
    }

    window.addEventListener('resize', refreshStarSizes);
})();
