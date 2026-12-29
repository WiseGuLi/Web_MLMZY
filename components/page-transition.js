/* =====================================================================
   马列毛主义学习站 · 页面切换加载动画（试运行：文库 ↔ 文章，使用动画 3）
   点击即刻显示动画并跳转；目标页由 site-font.js 同步无缝接管直至加载完成，
   且最长只播放完整一遍（约 2.0s），播完无论是否加载完都自动关闭。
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
                'opacity:1;transition:opacity 0.22s ease;pointer-events:auto;' +
            '}' +
            'html[data-theme="dark"] .mlmzy-page-trans{background:#121214;}' +
            '.mlmzy-page-trans.is-hiding{opacity:0;pointer-events:none;}' +
            '.mlmzy-page-trans-logo{width:68px;height:65px;display:block;object-fit:contain;}';
        (document.head || document.documentElement).appendChild(style);
    }

    function removeExistingOverlay() {
        navigating = false;
        var old = document.getElementById('mlmzyPageTransOverlay');
        if (old) old.remove();
    }

    function playAndNavigate(targetUrl, toPath) {
        if (navigating) return;
        injectStyles();
        removeExistingOverlay();
        navigating = true;

        var startedAt = Date.now();
        var overlay = document.createElement('div');
        overlay.id = 'mlmzyPageTransOverlay';
        overlay.className = 'mlmzy-page-trans';
        overlay.setAttribute('aria-hidden', 'true');

        var img = document.createElement('img');
        img.className = 'mlmzy-page-trans-logo';
        img.src = ANIM_SVG + '?t=' + startedAt;
        img.alt = '';
        img.draggable = false;

        overlay.appendChild(img);
        (document.body || document.documentElement).appendChild(overlay);

        try {
            window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                to: toPath,
                startedAt: startedAt
            }));
        } catch (e) {}

        /* 下一帧立即发起真实跳转，由目标页 head 同步接管过渡直至加载完毕（或播完一遍自动关闭） */
        window.requestAnimationFrame(function () {
            window.setTimeout(function () {
                window.location.href = targetUrl;
            }, 30);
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
})();
