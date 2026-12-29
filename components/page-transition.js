/* =====================================================================
   马列毛主义学习站 · 页面切换加载动画（试运行：文库 ↔ 文章，使用动画 3）
   不强制等动画播完，点击即刻触发跳转；加载期间自然播放图标动画，无文字说明。
   ===================================================================== */
(function () {
    'use strict';

    if (window.__MLMZY_PAGE_TRANS__) return;
    window.__MLMZY_PAGE_TRANS__ = true;

    var STORAGE_KEY = 'mlmzy-page-trans-v1';
    var ANIM_SVG = '/icons/图标动画/mlm-anim-3.svg';
    var navigating = false;

    function isLibraryPath(pathname) {
        return pathname === '/library' || pathname.indexOf('/library/') === 0;
    }

    function isArticlePath(pathname) {
        return pathname === '/article' || pathname.indexOf('/article/') === 0;
    }

    function isPilotPair(fromPath, toPath) {
        return (isLibraryPath(fromPath) && isArticlePath(toPath)) ||
               (isArticlePath(fromPath) && isLibraryPath(toPath));
    }

    function injectStyles() {
        if (document.getElementById('mlmzy-page-trans-style')) return;
        var style = document.createElement('style');
        style.id = 'mlmzy-page-trans-style';
        style.textContent =
            '.mlmzy-page-trans{' +
                'position:fixed;inset:0;z-index:99999;' +
                'display:flex;align-items:center;justify-content:center;' +
                'background:var(--paper,#faf9f5);' +
                'opacity:0;transition:opacity 0.14s ease;pointer-events:auto;' +
            '}' +
            'html[data-theme="dark"] .mlmzy-page-trans{background:#121214;}' +
            '.mlmzy-page-trans.is-visible{opacity:1;}' +
            '.mlmzy-page-trans-logo{width:68px;height:65px;display:block;object-fit:contain;}';
        (document.head || document.documentElement).appendChild(style);
    }

    function removeExistingOverlay() {
        navigating = false;
        var old = document.getElementById('mlmzyPageTransOverlay');
        if (old) old.remove();
    }

    function handleArrivalFade() {
        var raw = null;
        try {
            raw = window.sessionStorage.getItem(STORAGE_KEY);
            if (raw) window.sessionStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        if (!raw) return;

        var info = null;
        try { info = JSON.parse(raw); } catch (e) {}
        if (!info || !info.ts || Date.now() - info.ts > 6000) return;

        injectStyles();
        var veil = document.createElement('div');
        veil.id = 'mlmzyPageTransOverlay';
        veil.className = 'mlmzy-page-trans is-visible';
        veil.style.transition = 'opacity 0.18s ease';
        (document.body || document.documentElement).appendChild(veil);

        window.requestAnimationFrame(function () {
            window.requestAnimationFrame(function () {
                veil.classList.remove('is-visible');
                window.setTimeout(function () {
                    if (veil.parentNode) veil.remove();
                }, 200);
            });
        });
    }

    function playAndNavigate(targetUrl, toPath) {
        if (navigating) return;
        injectStyles();
        removeExistingOverlay();
        navigating = true;

        var overlay = document.createElement('div');
        overlay.id = 'mlmzyPageTransOverlay';
        overlay.className = 'mlmzy-page-trans';
        overlay.setAttribute('aria-hidden', 'true');

        var img = document.createElement('img');
        img.className = 'mlmzy-page-trans-logo';
        img.src = ANIM_SVG + '?t=' + Date.now();
        img.alt = '';
        img.draggable = false;

        overlay.appendChild(img);
        (document.body || document.documentElement).appendChild(overlay);

        try {
            window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                to: toPath,
                ts: Date.now()
            }));
        } catch (e) {}

        /* 不强制等待动画播完：绘制出加载图标后立即发起页面跳转 */
        window.requestAnimationFrame(function () {
            overlay.classList.add('is-visible');
            window.setTimeout(function () {
                window.location.href = targetUrl;
            }, 40);
        });
    }

    document.addEventListener('click', function (event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
        if (!link) return;
        if (link.hasAttribute('download')) return;
        var targetAttr = (link.getAttribute('target') || '').trim();
        if (targetAttr && targetAttr !== '_self') return;

        var parsed;
        try {
            parsed = new URL(link.href, window.location.href);
        } catch (e) {
            return;
        }
        if (parsed.origin !== window.location.origin) return;

        var fromPath = window.location.pathname || '/';
        var toPath = parsed.pathname || '/';
        if (!isPilotPair(fromPath, toPath)) return;

        event.preventDefault();
        playAndNavigate(parsed.href, toPath);
    });

    window.addEventListener('pageshow', function (event) {
        if (event.persisted) removeExistingOverlay();
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', handleArrivalFade);
    } else {
        handleArrivalFade();
    }
})();
