/* 顶栏“更多”下拉：点击外部或页面滚动时关闭。 */
var navCloseSuppressUntil = 0;
var closeNavDetailsAnimated = null;

(function () {
    'use strict';

    function closeDetails(details) {
        if (typeof closeNavDetailsAnimated === 'function') {
            closeNavDetailsAnimated(details);
        } else {
            details.open = false;
        }
    }

    function closeMore() {
        var openMenus = document.querySelectorAll('.nav-more details[open]');
        for (var i = 0; i < openMenus.length; i++) {
            closeDetails(openMenus[i]);
        }
    }

    function getTopBarWidth() {
        var tb = document.querySelector('.top-bar');
        return tb && tb.clientWidth ? tb.clientWidth : window.innerWidth;
    }

    function isWideScreen() {
        return getTopBarWidth() >= 1120;
    }

    function isBottomListOpen() {
        return document.documentElement.getAttribute('data-bottom-list') === 'open';
    }

    var wideQuery = window.matchMedia('(min-width: 1120px)');
    var lastMode = isWideScreen() ? 'wide' : 'narrow';

    function syncTopBarWidthClasses() {
        var w = getTopBarWidth();
        document.documentElement.classList.toggle('ai-topbar-narrow', w < 1120);
        document.documentElement.classList.toggle('ai-topbar-medium', w >= 1120 && w <= 1365);
    }

    function resetModeIfChanged() {
        syncTopBarWidthClasses();
        var mode = isWideScreen() ? 'wide' : 'narrow';
        if (mode === lastMode) return;

        closeMore();
        var toggle = document.getElementById('nav-toggle');
        if (toggle) toggle.checked = false;
        document.documentElement.removeAttribute('data-mobile-nav');
        lastMode = mode;
    }

    if (typeof wideQuery.addEventListener === 'function') {
        wideQuery.addEventListener('change', resetModeIfChanged);
    } else if (typeof wideQuery.addListener === 'function') {
        wideQuery.addListener(resetModeIfChanged);
    }

    window.addEventListener('resize', resetModeIfChanged, { passive: true });

    /* 监听页面及顶栏实际宽度（包含 AI 侧栏挤压宽度），自动按已有顶栏断点响应 */
    if (typeof window.ResizeObserver === 'function') {
        var topBarResizeObs = new window.ResizeObserver(resetModeIfChanged);
        topBarResizeObs.observe(document.documentElement);
        var bindTopBarObs = function () {
            var tb = document.querySelector('.top-bar');
            if (tb) {
                topBarResizeObs.observe(tb);
                resetModeIfChanged();
                return true;
            }
            return false;
        };
        if (!bindTopBarObs() && typeof window.MutationObserver === 'function') {
            var tbWait = new window.MutationObserver(function () {
                if (bindTopBarObs()) tbWait.disconnect();
            });
            tbWait.observe(document.body || document.documentElement, { childList: true, subtree: true });
        }
    }

    document.addEventListener('click', function (event) {
        if (!isWideScreen() || isBottomListOpen()) return;
        var openMenus = document.querySelectorAll('.nav-more details[open]');
        for (var i = 0; i < openMenus.length; i++) {
            if (!openMenus[i].contains(event.target)) {
                closeDetails(openMenus[i]);
            }
        }
    });

    window.addEventListener('scroll', function () {
        if (isBottomListOpen()) return;
        /* 切换字体可能引起页面轻微回流滚动，此时不要关闭已经打开的外观菜单。 */
        if (navCloseSuppressUntil && Date.now() < navCloseSuppressUntil) return;
        if (isWideScreen()) closeMore();
    }, { passive: true });

    window.addEventListener('wheel', function () {
        if (isBottomListOpen()) return;
        if (isWideScreen()) closeMore();
    }, { passive: true });

    window.addEventListener('touchmove', function () {
        if (isBottomListOpen()) return;
        if (isWideScreen()) closeMore();
    }, { passive: true });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            closeMore();
        }
    });

    /* 禁用尚未开放的功能：阻止下拉展开和链接跳转 */
    document.addEventListener('click', function (event) {
        var disabled = event.target.closest
            ? event.target.closest('.nav-disabled, .nav-disabled-link')
            : null;
        if (!disabled) return;
        event.preventDefault();
        event.stopPropagation();
    }, true);

    /* 阻止 sticky 顶栏内 checkbox 获焦时触发浏览器滚回顶部，并同步锁定状态 */
    var savedScrollYBeforeToggle = null;
    document.addEventListener('mousedown', function (event) {
        var hit = event.target && event.target.closest
            ? event.target.closest('#nav-toggle, label[for="nav-toggle"]')
            : null;
        if (!hit) return;
        savedScrollYBeforeToggle = window.scrollY;
        event.preventDefault();
    });

    document.addEventListener('pointerdown', function (event) {
        var hit = event.target && event.target.closest
            ? event.target.closest('#nav-toggle, label[for="nav-toggle"]')
            : null;
        if (!hit) return;
        savedScrollYBeforeToggle = window.scrollY;
    }, { passive: true });

    document.addEventListener('pointercancel', function () {
        savedScrollYBeforeToggle = null;
    }, { passive: true });

    document.addEventListener('pointerup', function () {
        window.setTimeout(function () {
            savedScrollYBeforeToggle = null;
        }, 80);
    }, { passive: true });

    function dismissTextSelectionForNav() {
        try {
            var sel = window.getSelection && window.getSelection();
            if (sel && sel.removeAllRanges) sel.removeAllRanges();
        } catch (e) {}
        try {
            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }
        } catch (e) {}
        if (window.MlmzyAI && typeof window.MlmzyAI.hideSelectionPop === 'function') {
            window.MlmzyAI.hideSelectionPop();
        }
    }

    /* 收起手机菜单时，同时收起所有下拉列表；展开时清除页面文字选区，收起系统复制胶囊与「问 AI」浮条 */
    document.addEventListener('change', function (event) {
        if (!event.target || event.target.id !== 'nav-toggle') return;
        if (event.target.checked) {
            document.documentElement.setAttribute('data-mobile-nav', 'open');
            dismissTextSelectionForNav();
        } else {
            document.documentElement.removeAttribute('data-mobile-nav');
            closeMore();
        }
        if (savedScrollYBeforeToggle !== null) {
            var targetY = savedScrollYBeforeToggle;
            savedScrollYBeforeToggle = null;
            if (Math.abs(window.scrollY - targetY) > 4) {
                window.scrollTo(0, targetY);
            }
            window.requestAnimationFrame(function () {
                if (Math.abs(window.scrollY - targetY) > 4) {
                    window.scrollTo(0, targetY);
                }
            });
        }
    });
})();

/* PWA：注册 Service Worker，并接管“安装到电脑桌面”入口。 */
(function () {
    'use strict';

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(function (error) {
            console.warn('Service Worker 注册失败:', error);
        });
    }

    var deferredInstallPrompt = null;

    window.addEventListener('beforeinstallprompt', function (event) {
        /* 不调用 preventDefault，保留 Chrome 地址栏右侧的原生安装图标。 */
        deferredInstallPrompt = event;
    });

    window.addEventListener('appinstalled', function () {
        deferredInstallPrompt = null;
    });

    function getApplePlatform() {
        var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
        var isIOS = /iPhone|iPod|iPad/i.test(ua)
            || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (isIOS) return 'ios';
        var isMacSafari = /Macintosh/i.test(ua)
            && /Safari/i.test(ua)
            && !/Chrome|Chromium|Edg|OPR|Firefox|CriOS|FxiOS/i.test(ua);
        if (isMacSafari) return 'mac-safari';
        return '';
    }

    function showInstallHelp() {
        var apple = getApplePlatform();
        if (apple === 'ios') {
            window.alert('苹果手机 / iPad 安装方法：请用 Safari 浏览器打开本站，点击底部（或右上角）的「分享」图标，再选择「添加到主屏幕」即可像普通应用一样打开。');
            return;
        }
        if (apple === 'mac-safari') {
            window.alert('Mac Safari 安装方法：点击顶部菜单栏「文件 → 添加到程序坞…」（或地址栏右侧「分享 → 添加到程序坞」），即可在程序坞中独立打开本站。');
            return;
        }
        window.alert('当前浏览器没有给出安装提示。请使用 Chrome、Edge 等 Chromium 内核的浏览器，并确认本站尚未安装到桌面。你也可以点击浏览器地址栏右侧的“安装应用程序”图标，或使用浏览器菜单中的“保存和共享 → 安装页面为应用”。');
    }

    document.addEventListener('click', function (event) {
        var trigger = event.target && event.target.closest
            ? event.target.closest('[data-install-app]')
            : null;
        if (!trigger) return;

        event.preventDefault();

        var details = trigger.closest('details');
        if (details) details.open = false;

        var isStandalone = window.matchMedia('(display-mode: standalone)').matches
            || (typeof window.navigator !== 'undefined' && window.navigator.standalone === true);
        if (isStandalone) {
            var modalInDom = trigger.closest('#downloadModal');
            var statusInDom = modalInDom ? modalInDom.querySelector('#downloadStatus') : null;
            if (statusInDom) {
                statusInDom.hidden = false;
                statusInDom.textContent = '本站已经安装到桌面。';
            } else {
                window.alert('本站已经安装到桌面。');
            }
            return;
        }

        if (!deferredInstallPrompt) {
            var apple = getApplePlatform();
            var dm = trigger.closest('#downloadModal');
            var statusEl = dm ? dm.querySelector('#downloadStatus') : null;
            if (apple && statusEl) {
                var confirmEl = dm.querySelector('#downloadApkConfirm');
                if (confirmEl) confirmEl.hidden = true;
                statusEl.hidden = false;
                statusEl.textContent = apple === 'ios'
                    ? '苹果手机 / iPad 安装方法：请用 Safari 打开本站，点击底部（或右上角）的「分享」图标，选择「添加到主屏幕」即可像应用一样使用。'
                    : 'Mac Safari 安装方法：点击顶部菜单栏「文件 → 添加到程序坞…」（或地址栏「分享 → 添加到程序坞」），即可在程序坞中独立打开本站。';
                return;
            }
            showInstallHelp();
            return;
        }

        var promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;

        try {
            var promptResult = promptEvent.prompt();
            if (promptResult && typeof promptResult.catch === 'function') {
                promptResult.catch(function () {
                    showInstallHelp();
                });
            }
        } catch (error) {
            console.warn('网站安装提示不可用:', error);
            showInstallHelp();
            return;
        }

        promptEvent.userChoice.then(function (choice) {
            if (choice.outcome !== 'accepted') {
                console.info('用户取消了网站安装。');
            }
        }).catch(function (error) {
            console.warn('网站安装失败:', error);
        });
    });
})();

/* 全站回到顶部按钮 */
(function () {
    'use strict';

    function isMotionOff() {
        return document.documentElement.getAttribute('data-motion') === 'off';
    }

    function updateBackToTop() {
        var button = document.querySelector('.site-back-to-top');
        if (!button) return;
        button.classList.toggle('is-visible', window.scrollY > 360);
    }

    document.addEventListener('click', function (event) {
        var trigger = event.target && event.target.closest
            ? event.target.closest('[data-back-to-top]')
            : null;
        if (!trigger) return;

        window.scrollTo({
            top: 0,
            behavior: isMotionOff() ? 'auto' : 'smooth'
        });
    });

    window.addEventListener('scroll', updateBackToTop, { passive: true });
    window.addEventListener('load', updateBackToTop);

    var placeholder = document.getElementById('nav-placeholder');
    if (placeholder && typeof window.MutationObserver === 'function') {
        new window.MutationObserver(updateBackToTop).observe(placeholder, {
            childList: true,
            subtree: true
        });
    }

    updateBackToTop();
})();

/* 外观：仅保存并显示当前选择，暂不真正切换页面主题或字体。 */
(function () {
    'use strict';

    var THEME_KEY = 'mlmzy-appearance-theme';
    var FONT_KEY = 'mlmzy-appearance-font';
    var NAV_KEY = 'mlmzy-appearance-nav-position';
    var CLICK_KEY = 'mlmzy-appearance-click-effect';
    var MOTION_KEY = 'mlmzy-appearance-motion';
    var AI_ENTRY_KEY = 'mlmzy-appearance-ai-entry';
    var THEME_TEXT = { system: '跟随系统', light: '亮色模式', dark: '暗色模式' };
    var FONT_TEXT = { serif: '衬线字体', sans: '默认字体' };
    var NAV_TEXT = { top: '顶栏模式', bottom: '底栏模式' };
    var CLICK_TEXT = { off: '关闭', stars: '五角星' };
    var MOTION_TEXT = { on: '开启', off: '关闭' };
    var AI_ENTRY_TEXT = { nav: 'AI：顶栏按钮', ball: 'AI：贴边圆球', off: 'AI：关闭隐藏' };
    var theme = null;
    var font = null;
    var navPosition = null;
    var clickEffect = null;
    var motion = null;
    var aiEntry = null;

    function readValue(key, allowed, fallback) {
        try {
            var value = window.localStorage.getItem(key);
            return allowed.indexOf(value) !== -1 ? value : fallback;
        } catch (error) {
            return fallback;
        }
    }

    function saveValue(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch (error) {
            /* 隐私模式下无法写入时，保留本次页面内的选择 */
        }
    }

    function ensureState() {
        if (theme === null) {
            theme = readValue(THEME_KEY, ['system', 'light', 'dark'], 'system');
        }
        if (font === null) {
            font = readValue(FONT_KEY, ['serif', 'sans'], 'serif');
        }
        if (navPosition === null) {
            navPosition = readValue(NAV_KEY, ['top', 'bottom'], 'top');
        }
        if (clickEffect === null) {
            clickEffect = readValue(CLICK_KEY, ['off', 'stars'], 'off');
        }
        if (aiEntry === null) {
            aiEntry = readValue(AI_ENTRY_KEY, ['nav', 'ball', 'off'], 'off');
        }
        motion = 'on';
        saveValue(MOTION_KEY, 'on');
    }

    function getText(type) {
        if (type === 'theme') return THEME_TEXT[theme];
        if (type === 'nav') return NAV_TEXT[navPosition];
        if (type === 'click') return CLICK_TEXT[clickEffect];
        if (type === 'motion') return MOTION_TEXT[motion];
        if (type === 'ai-entry') return AI_ENTRY_TEXT[aiEntry];
        return FONT_TEXT[font];
    }

    function syncButton(button) {
        if (button.disabled) return;

        var type = button.getAttribute('data-appearance-toggle');
        if (type !== 'theme' && type !== 'font' && type !== 'nav' &&
            type !== 'click' && type !== 'motion' && type !== 'ai-entry') return;

        var text = getText(type);
        var displayText = type === 'click' ? '点击效果' : (type === 'motion' ? '动画效果' : text);
        var value = type === 'theme'
            ? theme
            : (type === 'nav'
                ? navPosition
                : (type === 'click'
                    ? clickEffect
                    : (type === 'motion'
                        ? motion
                        : (type === 'ai-entry' ? aiEntry : font))));
        button.setAttribute('data-value', value);

        if (type === 'click') {
            button.setAttribute('aria-checked', clickEffect === 'stars' ? 'true' : 'false');
        } else if (type === 'motion') {
            button.setAttribute('aria-checked', motion === 'on' ? 'true' : 'false');
        }

        var label = button.querySelector('[data-appearance-label]');
        if (label && label.textContent !== displayText) label.textContent = displayText;

        var hint = type === 'click'
            ? '点击效果，当前' + text + '，点击切换'
            : (type === 'motion'
                ? '动画效果，当前' + text + '，点击切换'
                : text + '，单击切换');
        button.setAttribute('aria-label', hint);
        button.setAttribute('title', hint);
    }

    function applyAppearance() {
        if (window.SiteFont && typeof window.SiteFont.applyTheme === 'function') {
            window.SiteFont.applyTheme(theme);
        } else {
            var resolved = theme === 'system'
                ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
                : theme;
            document.documentElement.setAttribute('data-theme-pref', theme);
            document.documentElement.setAttribute('data-theme', resolved);
        }
        document.documentElement.setAttribute('data-font', font);
        document.documentElement.setAttribute('data-nav-position', navPosition);
        document.documentElement.setAttribute('data-click-effect', clickEffect);
        document.documentElement.setAttribute('data-ai-entry', aiEntry);
        if (window.SiteFont && typeof window.SiteFont.applyMotion === 'function') {
            window.SiteFont.applyMotion(motion);
        } else {
            document.documentElement.setAttribute('data-motion', motion);
        }
    }

    function syncFooterThemeButtons() {
        var footerButtons = document.querySelectorAll('[data-footer-theme]');
        for (var i = 0; i < footerButtons.length; i++) {
            var value = footerButtons[i].getAttribute('data-footer-theme');
            var active = value === theme;
            footerButtons[i].classList.toggle('is-active', active);
            footerButtons[i].setAttribute('aria-pressed', active ? 'true' : 'false');
        }
    }

    function syncAll() {
        ensureState();
        applyAppearance();
        var buttons = document.querySelectorAll('[data-appearance-toggle]');
        for (var i = 0; i < buttons.length; i++) {
            syncButton(buttons[i]);
        }
        syncFooterThemeButtons();
    }

    function flashButtons(type) {
        var buttons = document.querySelectorAll('[data-appearance-toggle="' + type + '"]');
        for (var i = 0; i < buttons.length; i++) {
            (function (button) {
                button.classList.remove('is-switching');
                /* 强制回流，保证连续点击也能重新播放动画 */
                void button.offsetWidth;
                button.classList.add('is-switching');
                window.clearTimeout(button.appearanceTimer);
                button.appearanceTimer = window.setTimeout(function () {
                    button.classList.remove('is-switching');
                }, 460);
            })(buttons[i]);
        }
    }

    function initAppearance() {
        if (!document.querySelector('[data-appearance-toggle]') && !document.querySelector('[data-footer-theme]')) return;
        syncAll();
    }

    document.addEventListener('click', function (event) {
        var footerTrigger = event.target && event.target.closest
            ? event.target.closest('[data-footer-theme]')
            : null;
        if (footerTrigger) {
            var nextTheme = footerTrigger.getAttribute('data-footer-theme');
            if (nextTheme === 'light' || nextTheme === 'dark' || nextTheme === 'system') {
                ensureState();
                theme = nextTheme;
                saveValue(THEME_KEY, theme);
                syncAll();
                flashButtons('theme');
            }
            return;
        }

        var trigger = event.target && event.target.closest
            ? event.target.closest('[data-appearance-toggle]')
            : null;
        if (!trigger) return;

        ensureState();
        var type = trigger.getAttribute('data-appearance-toggle');
        if (type === 'theme') {
            theme = theme === 'system' ? 'light' : (theme === 'light' ? 'dark' : 'system');
            saveValue(THEME_KEY, theme);
        } else if (type === 'font') {
            navCloseSuppressUntil = Date.now() + 1200;
            font = font === 'serif' ? 'sans' : 'serif';
            saveValue(FONT_KEY, font);
        } else if (type === 'nav') {
            navCloseSuppressUntil = Date.now() + 1200;
            navPosition = navPosition === 'top' ? 'bottom' : 'top';
            saveValue(NAV_KEY, navPosition);
        } else if (type === 'click') {
            clickEffect = clickEffect === 'stars' ? 'off' : 'stars';
            saveValue(CLICK_KEY, clickEffect);
        } else if (type === 'ai-entry') {
            aiEntry = aiEntry === 'nav' ? 'ball' : (aiEntry === 'ball' ? 'off' : 'nav');
            saveValue(AI_ENTRY_KEY, aiEntry);
        } else if (type === 'motion') {
            return;
        } else {
            return;
        }

        syncAll();
        flashButtons(type);
    });

    initAppearance();
    document.addEventListener('DOMContentLoaded', initAppearance);
    window.addEventListener('load', initAppearance);

    window.addEventListener('storage', function (event) {
        if (event.key === THEME_KEY) {
            theme = readValue(THEME_KEY, ['system', 'light', 'dark'], 'system');
            syncAll();
        } else if (event.key === FONT_KEY) {
            font = readValue(FONT_KEY, ['serif', 'sans'], 'serif');
            syncAll();
        } else if (event.key === NAV_KEY) {
            navPosition = readValue(NAV_KEY, ['top', 'bottom'], 'top');
            syncAll();
        } else if (event.key === CLICK_KEY) {
            clickEffect = event.newValue === 'stars' ? 'stars' : 'off';
            syncAll();
        } else if (event.key === MOTION_KEY) {
            motion = 'on';
            syncAll();
        }
    });

    if (typeof window.MutationObserver === 'function') {
        var navPlaceholder = document.getElementById('nav-placeholder');
        if (navPlaceholder) {
            new window.MutationObserver(initAppearance).observe(navPlaceholder, {
                childList: true,
                subtree: true
            });
        }
        var footerPlaceholder = document.getElementById('footer-placeholder');
        if (footerPlaceholder) {
            new window.MutationObserver(initAppearance).observe(footerPlaceholder, {
                childList: true,
                subtree: true
            });
        }
    }
})();

/* 手机端外观按钮：展开/收起外观面板。 */
(function () {
    'use strict';

    function panel() {
        return document.getElementById('mobileAppearanceMenu');
    }

    function trigger() {
        return document.querySelector('.nav-appearance-trigger');
    }

    function cancelPanelAnim(menu) {
        if (menu && menu.navPanelAnim) {
            menu.navPanelAnim.cancel();
            menu.navPanelAnim = null;
        }
    }

    function openPanel() {
        var menu = panel();
        var button = trigger();
        if (!menu) return;
        cancelPanelAnim(menu);
        menu.dataset.navPanelClosing = '';
        menu.hidden = false;
        menu.classList.add('is-open');
        if (button) button.setAttribute('aria-expanded', 'true');
        if (document.documentElement.getAttribute('data-motion') === 'off' || typeof menu.animate !== 'function') return;
        var isBottom = document.documentElement.getAttribute('data-nav-position') === 'bottom';
        var fromY = isBottom ? 'translateY(6px)' : 'translateY(-6px)';
        menu.navPanelAnim = menu.animate(
            [
                { opacity: 0, transform: fromY + ' scale(0.98)' },
                { opacity: 1, transform: 'translateY(0) scale(1)' }
            ],
            { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' }
        );
    }

    function closePanel(immediate) {
        var menu = panel();
        var button = trigger();
        if (!menu) return;
        if (button) button.setAttribute('aria-expanded', 'false');
        if (menu.hidden || menu.dataset.navPanelClosing === '1') {
            if (immediate) {
                cancelPanelAnim(menu);
                menu.dataset.navPanelClosing = '';
                menu.hidden = true;
                menu.classList.remove('is-open');
            }
            return;
        }
        cancelPanelAnim(menu);
        if (immediate || document.documentElement.getAttribute('data-motion') === 'off' || typeof menu.animate !== 'function') {
            menu.dataset.navPanelClosing = '';
            menu.hidden = true;
            menu.classList.remove('is-open');
            return;
        }
        menu.dataset.navPanelClosing = '1';
        var isBottom = document.documentElement.getAttribute('data-nav-position') === 'bottom';
        var toY = isBottom ? 'translateY(6px)' : 'translateY(-6px)';
        var anim = menu.animate(
            [
                { opacity: 1, transform: 'translateY(0) scale(1)' },
                { opacity: 0, transform: toY + ' scale(0.98)' }
            ],
            { duration: 140, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
        );
        menu.navPanelAnim = anim;
        anim.onfinish = function () {
            if (menu.navPanelAnim !== anim) return;
            menu.navPanelAnim = null;
            menu.dataset.navPanelClosing = '';
            menu.hidden = true;
            menu.classList.remove('is-open');
        };
    }

    document.addEventListener('click', function (event) {
        var button = event.target.closest ? event.target.closest('.nav-appearance-trigger') : null;
        if (button) {
            var menu = panel();
            if (!menu) return;
            if (menu.hidden || menu.dataset.navPanelClosing === '1') {
                openPanel();
            } else {
                closePanel();
            }
            return;
        }

        if (event.target.closest && event.target.closest('#mobileAppearanceMenu')) return;
        closePanel();
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closePanel();
    });

    window.addEventListener('scroll', function () {
        if (navCloseSuppressUntil && Date.now() < navCloseSuppressUntil) return;
        closePanel();
    }, { passive: true });

    window.addEventListener('resize', function () {
        if (document.documentElement.getAttribute('data-nav-position') !== 'bottom' &&
            window.matchMedia('(min-width: 1120px)').matches) {
            closePanel();
        }
    });
})();

/* 底栏模式：纯文字快捷栏，三横线打开与顶栏模式相同的导航列表。 */
(function () {
    'use strict';

    var html = document.documentElement;
    var button = null;

    function isListOpen() {
        return html.getAttribute('data-bottom-list') === 'open';
    }

    function closeAppearancePanel() {
        var menu = document.getElementById('mobileAppearanceMenu');
        var trigger = document.querySelector('.nav-appearance-trigger');
        if (menu) {
            if (menu.navPanelAnim) {
                menu.navPanelAnim.cancel();
                menu.navPanelAnim = null;
            }
            menu.dataset.navPanelClosing = '';
            menu.hidden = true;
            menu.classList.remove('is-open');
        }
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
    }

    function closeMoreMenus() {
        var openMenus = document.querySelectorAll('.nav-more details[open]');
        for (var i = 0; i < openMenus.length; i++) {
            if (openMenus[i].navAnimations) {
                openMenus[i].navAnimations.forEach(function (a) { a.cancel(); });
                openMenus[i].navAnimations = [];
            }
            openMenus[i].dataset.navClosing = '';
            openMenus[i].open = false;
        }
    }

    function setListOpen(open) {
        if (open) {
            html.setAttribute('data-bottom-list', 'open');
            try {
                var sel = window.getSelection && window.getSelection();
                if (sel && sel.removeAllRanges) sel.removeAllRanges();
            } catch (e) {}
            if (window.MlmzyAI && typeof window.MlmzyAI.hideSelectionPop === 'function') {
                window.MlmzyAI.hideSelectionPop();
            }
            if (button) {
                button.setAttribute('aria-expanded', 'true');
                button.setAttribute('aria-label', '收起导航列表');
            }
            closeAppearancePanel();
            closeMoreMenus();
            window.requestAnimationFrame(function () {
                var first = document.querySelector('.nav-links > li > a, .nav-links > li > details > summary');
                if (first) first.focus({ preventScroll: true });
            });
        } else {
            html.removeAttribute('data-bottom-list');
            if (button) {
                button.setAttribute('aria-expanded', 'false');
                button.setAttribute('aria-label', '展开导航列表');
            }
            closeMoreMenus();
        }
    }

    function bind() {
        var nextButton = document.getElementById('bottomMenuBtn');
        if (!nextButton) return;
        if (nextButton === button) return;

        button = nextButton;
        button.addEventListener('click', function () {
            setListOpen(!isListOpen());
        });
    }

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && isListOpen()) {
            setListOpen(false);
            if (button) button.focus({ preventScroll: true });
        }
    });

    /* 切换顶栏/底栏模式时，自动收起已展开的导航、下拉和外观面板。 */
    if (typeof window.MutationObserver === 'function') {
        var lastNavPosition = html.getAttribute('data-nav-position');
        new window.MutationObserver(function () {
            var currentNavPosition = html.getAttribute('data-nav-position');
            if (currentNavPosition === lastNavPosition) return;
            lastNavPosition = currentNavPosition;

            if (isListOpen()) setListOpen(false);

            var topToggle = document.getElementById('nav-toggle');
            if (topToggle && topToggle.checked) topToggle.checked = false;
            html.removeAttribute('data-mobile-nav');

            closeAppearancePanel();
            closeMoreMenus();
        }).observe(html, { attributes: true, attributeFilter: ['data-nav-position'] });
    }

    bind();
    document.addEventListener('DOMContentLoaded', bind);
    window.addEventListener('load', bind);

    var placeholder = document.getElementById('nav-placeholder');
    if (placeholder && typeof window.MutationObserver === 'function') {
        new window.MutationObserver(bind).observe(placeholder, {
            childList: true,
            subtree: true
        });
    }
})();

/* 点击五角星效果：全局事件委托，不为任何按钮单独绑定。 */
(function () {
    'use strict';

    var KEY = 'mlmzy-appearance-click-effect';
    var MAX_STARS = 60;
    var layer = null;

    function isMotionOff() {
        return document.documentElement.getAttribute('data-motion') === 'off';
    }

    function enabled() {
        try {
            return window.localStorage.getItem(KEY) === 'stars';
        } catch (error) {
            return false;
        }
    }

    function getLayer() {
        if (layer && document.documentElement.contains(layer)) return layer;
        layer = document.createElement('div');
        layer.id = 'click-effect-layer';
        layer.setAttribute('aria-hidden', 'true');
        document.body.appendChild(layer);
        return layer;
    }

    function spawn(x, y) {
        if (!enabled() || isMotionOff()) return;

        var host = getLayer();
        var colors = ['#ffd86b', '#ffb020', '#ff6b5a', '#fff3b0'];

        for (var i = 0; i < 7; i++) {
            var angle = (Math.PI * 2 * i / 7) + (Math.random() - 0.5) * 0.55;
            var distance = 26 + Math.random() * 38;
            var star = document.createElement('span');
            star.className = 'click-effect-star';
            star.style.left = x + 'px';
            star.style.top = y + 'px';
            star.style.setProperty('--star-size', (11 + Math.random() * 9).toFixed(1) + 'px');
            star.style.setProperty('--star-color', colors[i % colors.length]);
            star.style.setProperty('--star-dx', (Math.cos(angle) * distance).toFixed(1) + 'px');
            star.style.setProperty('--star-dy', (Math.sin(angle) * distance).toFixed(1) + 'px');
            star.style.setProperty('--star-rotation', Math.round(Math.random() * 360) + 'deg');
            star.style.setProperty('--star-duration', Math.round(620 + Math.random() * 260) + 'ms');
            star.style.setProperty('--star-delay', Math.round(Math.random() * 55) + 'ms');

            (function (node) {
                node.addEventListener('animationend', function () {
                    node.remove();
                }, { once: true });
                window.setTimeout(function () {
                    if (node.parentNode) node.remove();
                }, 1300);
            })(star);

            host.appendChild(star);        }

        while (host.children.length > MAX_STARS) {
            host.firstElementChild.remove();
        }
    }

    function pointForEvent(event) {
        if (event.clientX || event.clientY) {
            return { x: event.clientX, y: event.clientY };
        }

        var target = event.target && event.target.closest
            ? event.target.closest('a, button, input, textarea, select, summary, [role="button"]')
            : null;
        if (!target) target = event.target;
        if (!target || !target.getBoundingClientRect) {
            return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        }

        var rect = target.getBoundingClientRect();
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
        };
    }

    document.addEventListener('pointerdown', function (event) {
        if (event.button !== 0 || event.isPrimary === false) return;
        spawn(event.clientX, event.clientY);
    }, { capture: true, passive: true });

    /* 键盘触发的 click 没有指针坐标，使用目标元素中心。 */
    document.addEventListener('click', function (event) {
        if (event.detail !== 0) return;
        var point = pointForEvent(event);
        spawn(point.x, point.y);
    }, true);
})();

/* 下拉展开与折叠动画：每个 details 展开与收起统一由轻量 WAAPI 控制。 */
(function () {
    'use strict';

    function cancelDetailsAnimations(details) {
        if (details.navAnimations) {
            details.navAnimations.forEach(function (animation) {
                animation.cancel();
            });
        }
        details.navAnimations = [];
        details.dataset.navClosing = '';
    }

    function animateDetails(details) {
        var sub = details.querySelector(':scope > .nav-sub');
        if (!sub) return;

        cancelDetailsAnimations(details);

        if (!details.open || document.documentElement.getAttribute('data-motion') === 'off') return;
        if (typeof sub.animate !== 'function') {
            details.classList.remove('nav-anim-ready');
            return;
        }

        var isBottom = document.documentElement.getAttribute('data-nav-position') === 'bottom';
        var fromY = isBottom ? 'translateY(6px)' : 'translateY(-6px)';

        details.navAnimations.push(sub.animate(
            [
                { opacity: 0, transform: fromY + ' scale(0.98)' },
                { opacity: 1, transform: 'translateY(0) scale(1)' }
            ],
            {
                duration: 200,
                easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
                fill: 'both'
            }
        ));

        var items = Array.prototype.slice.call(sub.children);
        items.forEach(function (item, index) {
            details.navAnimations.push(item.animate(
                [
                    { opacity: 0, transform: 'translateX(-4px)' },
                    { opacity: 1, transform: 'translateX(0)' }
                ],
                {
                    duration: 220,
                    delay: Math.min(index, 6) * 30,
                    easing: 'ease',
                    fill: 'both'
                }
            ));
        });
    }

    function closeDetailsAnimated(details) {
        if (!details || !details.open) return;
        var sub = details.querySelector(':scope > .nav-sub');
        if (!sub || document.documentElement.getAttribute('data-motion') === 'off' || typeof sub.animate !== 'function') {
            cancelDetailsAnimations(details);
            details.open = false;
            return;
        }
        if (details.dataset.navClosing === '1') return;
        cancelDetailsAnimations(details);
        details.dataset.navClosing = '1';

        var isBottom = document.documentElement.getAttribute('data-nav-position') === 'bottom';
        var isStaticSub = window.getComputedStyle(sub).position === 'static';
        var toTransform = isStaticSub
            ? 'translateY(-4px)'
            : ((isBottom ? 'translateY(6px)' : 'translateY(-6px)') + ' scale(0.98)');
        var anim = sub.animate(
            [
                { opacity: 1, transform: 'translateY(0) scale(1)' },
                { opacity: 0, transform: toTransform }
            ],
            {
                duration: 140,
                easing: 'cubic-bezier(0.4, 0, 1, 1)',
                fill: 'forwards'
            }
        );
        details.navAnimations = [anim];
        anim.onfinish = function () {
            if (details.dataset.navClosing !== '1') return;
            details.dataset.navClosing = '';
            details.open = false;
            cancelDetailsAnimations(details);
        };
    }

    closeNavDetailsAnimated = closeDetailsAnimated;

    function bindDropdownAnimations() {
        var menus = document.querySelectorAll('.nav-more details');
        for (var i = 0; i < menus.length; i++) {
            var details = menus[i];
            if (details.dataset.navAnimBound === '1') continue;
            details.dataset.navAnimBound = '1';
            details.classList.add('nav-anim-ready');
            details.addEventListener('toggle', function () {
                animateDetails(this);
            });
            var summary = details.querySelector(':scope > summary');
            if (summary) {
                summary.addEventListener('click', function (event) {
                    var parent = this.parentNode;
                    if (!parent || !parent.open) return;
                    if (parent.classList.contains('nav-disabled') || this.classList.contains('nav-disabled')) return;
                    if (document.documentElement.getAttribute('data-motion') === 'off') return;
                    event.preventDefault();
                    if (parent.dataset.navClosing === '1') {
                        animateDetails(parent);
                        return;
                    }
                    closeDetailsAnimated(parent);
                });
            }
        }
    }

    bindDropdownAnimations();
    document.addEventListener('DOMContentLoaded', bindDropdownAnimations);
    window.addEventListener('load', bindDropdownAnimations);

    var placeholder = document.getElementById('nav-placeholder');
    if (placeholder && typeof window.MutationObserver === 'function') {
        new window.MutationObserver(bindDropdownAnimations).observe(placeholder, {
            childList: true,
            subtree: true
        });
    }
})();

/* 下载弹窗：从“更多 → 下载”打开，选择桌面安装或安卓版。 */
(function () {
    'use strict';

    var modal = null;
    var lastFocus = null;
    var autoCloseTimer = 0;

    function getModal() {
        return document.getElementById('downloadModal');
    }

    function getStatus() {
        var current = getModal();
        return current ? current.querySelector('#downloadStatus') : null;
    }

    function getConfirmBox() {
        var current = getModal();
        return current ? current.querySelector('#downloadApkConfirm') : null;
    }

    function getConfirmText() {
        var current = getModal();
        return current ? current.querySelector('#downloadApkConfirmText') : null;
    }

    function getAndroidAppVersion() {
        var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
        var match = ua.match(/MLMZYApp\/(\d+(?:\.\d+)*)/i);
        if (match && match[1]) return match[1];
        if (document.documentElement.getAttribute('data-app') === 'android') return '0';
        return '';
    }

    function compareVersions(a, b) {
        var pa = String(a || '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
        var pb = String(b || '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
        var len = Math.max(pa.length, pb.length);
        for (var i = 0; i < len; i++) {
            var va = i < pa.length ? pa[i] : 0;
            var vb = i < pb.length ? pb[i] : 0;
            if (va < vb) return -1;
            if (va > vb) return 1;
        }
        return 0;
    }

    function triggerApkDownload(url) {
        var link = document.createElement('a');
        link.href = url;
        link.download = url.split('/').pop() || 'web_mlmzy.apk';
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    /* ===== 统一弹窗背景锁屏工具（支持多层嵌套弹窗，彻底禁止滚动/点击/键盘操作后方内容） ===== */
    var MlmzyModalLock = (function () {
        var stack = [];
        var touchStartY = 0;

        function ensureLockStyle() {
            if (document.getElementById('mlmzy-modal-lock-style')) return;
            var st = document.createElement('style');
            st.id = 'mlmzy-modal-lock-style';
            /* 仅锁定 html 滚动（禁止给 body 设 overflow:hidden，否则 sticky 顶栏会在滚屏后跳出视口）；
               触控与滚轮穿透已由下方捕获阶段监听器统一拦截。 */
            st.textContent =
                'html.mlmzy-modal-lock{' +
                'overflow:hidden!important;overscroll-behavior:none!important;' +
                '}';
            (document.head || document.documentElement).appendChild(st);
        }

        function getTop() {
            for (var i = stack.length - 1; i >= 0; i--) {
                var item = stack[i];
                if (item && item.el && !item.el.hidden && document.contains(item.el)) {
                    return item.el;
                }
            }
            return null;
        }

        function syncClass() {
            var active = Boolean(getTop());
            document.documentElement.classList.toggle('mlmzy-modal-lock', active);
        }

        function findScrollable(target, boundary) {
            var node = target;
            while (node && node !== boundary && node !== document.body && node !== document.documentElement) {
                if (node.nodeType === 1) {
                    var cs = window.getComputedStyle(node);
                    var oy = cs ? cs.overflowY : '';
                    if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && node.scrollHeight > node.clientHeight + 1) {
                        return node;
                    }
                }
                node = node.parentNode;
            }
            return null;
        }

        document.addEventListener('wheel', function (e) {
            var topEl = getTop();
            if (!topEl) return;
            if (!topEl.contains(e.target)) {
                e.preventDefault();
                return;
            }
            var scroller = findScrollable(e.target, topEl);
            if (!scroller) {
                e.preventDefault();
                return;
            }
            if ((e.deltaY < 0 && scroller.scrollTop <= 0) ||
                (e.deltaY > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1)) {
                e.preventDefault();
            }
        }, { capture: true, passive: false });

        document.addEventListener('touchstart', function (e) {
            if (e.touches && e.touches.length === 1) {
                touchStartY = e.touches[0].clientY;
            }
        }, { capture: true, passive: true });

        document.addEventListener('touchmove', function (e) {
            var topEl = getTop();
            if (!topEl) return;
            if (!topEl.contains(e.target)) {
                e.preventDefault();
                return;
            }
            var scroller = findScrollable(e.target, topEl);
            if (!scroller) {
                e.preventDefault();
                return;
            }
            if (e.touches && e.touches.length === 1) {
                var dy = e.touches[0].clientY - touchStartY;
                if ((dy > 0 && scroller.scrollTop <= 0) ||
                    (dy < 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1)) {
                    e.preventDefault();
                }
            }
        }, { capture: true, passive: false });

        document.addEventListener('keydown', function (e) {
            var topEl = getTop();
            if (!topEl) return;
            if (e.key === 'Tab') {
                var focusables = Array.prototype.slice.call(
                    topEl.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')
                ).filter(function (el) {
                    return el.offsetParent !== null || el === document.activeElement;
                });
                if (!focusables.length) {
                    e.preventDefault();
                    return;
                }
                var first = focusables[0];
                var last = focusables[focusables.length - 1];
                if (e.shiftKey) {
                    if (!topEl.contains(document.activeElement) || document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                    }
                } else if (!topEl.contains(document.activeElement) || document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
                return;
            }
            if (!topEl.contains(document.activeElement) &&
                (e.key === ' ' || e.key === 'PageUp' || e.key === 'PageDown' || e.key === 'Home' || e.key === 'End' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
            }
        }, true);

        return {
            lock: function (id, el) {
                ensureLockStyle();
                stack = stack.filter(function (item) { return item.id !== id; });
                stack.push({ id: id, el: el });
                syncClass();
            },
            unlock: function (id) {
                stack = stack.filter(function (item) { return item.id !== id; });
                syncClass();
            }
        };
    })();
    window.MlmzyModalLock = MlmzyModalLock;

    function openModal() {
        var current = getModal();
        if (!current) return;
        if (autoCloseTimer) {
            clearTimeout(autoCloseTimer);
            autoCloseTimer = 0;
        }
        lastFocus = document.activeElement;
        document.querySelectorAll('.nav-more details[open]').forEach(function (details) {
            if (details.navAnimations) {
                details.navAnimations.forEach(function (a) { a.cancel(); });
                details.navAnimations = [];
            }
            details.dataset.navClosing = '';
            details.open = false;
        });
        current.hidden = false;
        document.documentElement.classList.add('download-modal-open');
        MlmzyModalLock.lock('download', current);
        var status = getStatus();
        if (status) status.hidden = true;
        var confirmBox = getConfirmBox();
        if (confirmBox) confirmBox.hidden = true;
        var closeButton = current.querySelector('.download-modal-close');
        if (closeButton) closeButton.focus({ preventScroll: true });
    }

    function closeModal() {
        var current = getModal();
        if (!current || current.hidden) return;
        if (autoCloseTimer) {
            clearTimeout(autoCloseTimer);
            autoCloseTimer = 0;
        }
        current.hidden = true;
        document.documentElement.classList.remove('download-modal-open');
        MlmzyModalLock.unlock('download');
        var confirmBox = getConfirmBox();
        if (confirmBox) confirmBox.hidden = true;
        if (lastFocus && typeof lastFocus.focus === 'function') {
            lastFocus.focus({ preventScroll: true });
        }
    }

    document.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('[data-download-menu]')) {
            event.preventDefault();
            openModal();
            return;
        }

        if (event.target.closest && event.target.closest('[data-download-close]')) {
            closeModal();
            return;
        }

        var current = getModal();
        if (!current) return;

        if (event.target.closest && event.target.closest('[data-install-app]') && current.contains(event.target)) {
            var uaInstall = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
            var isAppleInstall = /iPhone|iPod|iPad/i.test(uaInstall)
                || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
                || (/Macintosh/i.test(uaInstall) && /Safari/i.test(uaInstall) && !/Chrome|Chromium|Edg|OPR|Firefox|CriOS|FxiOS/i.test(uaInstall));
            if (!isAppleInstall) {
                closeModal();
            }
            return;
        }

        if (event.target.closest && event.target.closest('[data-download-confirm-cancel]') && current.contains(event.target)) {
            var cancelBox = getConfirmBox();
            if (cancelBox) cancelBox.hidden = true;
            return;
        }

        if (event.target.closest && event.target.closest('[data-download-confirm-ok]') && current.contains(event.target)) {
            var confirmUrl = current.getAttribute('data-android-url') || '';
            if (confirmUrl) {
                triggerApkDownload(confirmUrl);
                closeModal();
            }
            return;
        }

        if (event.target.closest && event.target.closest('[data-download-android]')) {
            var url = current.getAttribute('data-android-url') || '';
            var status = getStatus();
            var confirmBox = getConfirmBox();
            var confirmText = getConfirmText();
            var uaApk = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
            var isIOSDevice = /iPhone|iPod|iPad/i.test(uaApk)
                || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            if (isIOSDevice) {
                if (confirmBox) confirmBox.hidden = true;
                if (status) {
                    status.hidden = false;
                    status.textContent = '安卓安装包（.apk）仅适用于安卓设备，苹果手机 / iPad 无法直接安装。请点击上方「安装到桌面」，按提示通过 Safari「添加到主屏幕」即可使用。';
                }
                return;
            }
            if (!url) {
                if (confirmBox) confirmBox.hidden = true;
                if (status) {
                    status.hidden = false;
                    status.textContent = '安卓版安装包正在整理中，暂未提供下载。可以先选择“安装到桌面”，或到关于页面联系本站。';
                }
                return;
            }

            var currentVer = getAndroidAppVersion();
            var latestVer = (current.getAttribute('data-android-version') || '').trim();
            var latestLabel = (current.getAttribute('data-android-version-label') || (latestVer ? 'v' + latestVer : '')).trim();

            if (!currentVer) {
                triggerApkDownload(url);
                closeModal();
                return;
            }

            if (latestVer && compareVersions(currentVer, latestVer) < 0) {
                if (confirmBox) confirmBox.hidden = true;
                if (status) {
                    status.hidden = false;
                    status.textContent = '检测到更新版本（' + latestLabel + '，当前 v' + currentVer + '），正在开始下载…';
                }
                triggerApkDownload(url);
                autoCloseTimer = setTimeout(function () {
                    autoCloseTimer = 0;
                    closeModal();
                }, 1800);
                return;
            }

            if (status) status.hidden = true;
            if (confirmBox && confirmText) {
                confirmText.textContent = '您当前已是最新版本（' + (latestLabel || ('v' + currentVer)) + '），是否仍要重新下载安装包？';
                confirmBox.hidden = false;
            } else {
                triggerApkDownload(url);
                closeModal();
            }
        }
    });

    /* ===== 仅面向安卓 APK 客户端：进入首页自动检查新版本并弹出更新提示 ===== */
    var APK_SKIP_KEY = 'mlmzy-apk-skipped-version';
    var apkUpdateInfo = null;
    var apkUpdateChecked = false;

    function getApkUpdateModal() {
        return document.getElementById('apkUpdateModal');
    }

    function closeApkUpdateModal() {
        var m = getApkUpdateModal();
        if (!m || m.hidden) return;
        m.hidden = true;
        document.documentElement.classList.remove('download-modal-open');
        MlmzyModalLock.unlock('apk-update');
    }

    function openApkUpdateModal(info, currentVer) {
        var m = getApkUpdateModal();
        if (!m || !info) return;
        apkUpdateInfo = info;
        var titleEl = m.querySelector('#apkUpdateModalTitle');
        var metaEl = m.querySelector('#apkUpdateMeta');
        var notesEl = m.querySelector('#apkUpdateNotes');
        var label = info.label || ('v' + info.version);
        if (titleEl) titleEl.textContent = '发现新版本 ' + label;
        if (metaEl) {
            metaEl.textContent = '当前版本：v' + currentVer + ' → 最新版本：' + label + (info.size ? '（' + info.size + '）' : '');
        }
        if (notesEl) {
            notesEl.innerHTML = '';
            var list = Array.isArray(info.notes) && info.notes.length ? info.notes : ['修复已知问题并优化使用体验'];
            list.forEach(function (line) {
                var li = document.createElement('li');
                li.textContent = String(line || '');
                notesEl.appendChild(li);
            });
        }
        m.hidden = false;
        document.documentElement.classList.add('download-modal-open');
        MlmzyModalLock.lock('apk-update', m);
        var closeBtn = m.querySelector('.download-modal-close');
        if (closeBtn) closeBtn.focus({ preventScroll: true });
    }

    function syncDownloadModalFromInfo(info) {
        var dm = getModal();
        if (!dm || !info) return;
        if (info.url) dm.setAttribute('data-android-url', info.url);
        if (info.version) dm.setAttribute('data-android-version', info.version);
        if (info.label) dm.setAttribute('data-android-version-label', info.label);
        var small = dm.querySelector('[data-download-android] small');
        if (small && info.label) {
            small.textContent = '下载官方安卓安装包（' + info.label + (info.size ? '，' + info.size : '') + '）';
        }
    }

    function checkApkUpdateOnHomepage() {
        if (apkUpdateChecked) return;
        var currentVer = getAndroidAppVersion();
        if (!currentVer) return;
        var path = (window.location && window.location.pathname) || '/';
        if (path !== '/' && path !== '/index.html') return;
        if (!getApkUpdateModal()) return;
        apkUpdateChecked = true;

        fetch('/data/apk-version.json?t=' + Date.now(), { cache: 'no-store' })
            .then(function (res) { return res.ok ? res.json() : null; })
            .catch(function () { return null; })
            .then(function (data) {
                var dm = getModal();
                var info = (data && data.version && data.url) ? data : (dm ? {
                    version: (dm.getAttribute('data-android-version') || '').trim(),
                    label: (dm.getAttribute('data-android-version-label') || '').trim(),
                    url: (dm.getAttribute('data-android-url') || '').trim(),
                    size: '',
                    notes: []
                } : null);
                if (!info || !info.version || !info.url) return;
                syncDownloadModalFromInfo(info);
                if (compareVersions(currentVer, info.version) >= 0) return;
                var skipped = '';
                try { skipped = window.localStorage.getItem(APK_SKIP_KEY) || ''; } catch (e) {}
                if (skipped === info.version) return;
                openApkUpdateModal(info, currentVer);
            });
    }

    document.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('[data-apk-update-close]')) {
            closeApkUpdateModal();
            return;
        }
        if (event.target.closest && event.target.closest('[data-apk-update-skip]')) {
            if (apkUpdateInfo && apkUpdateInfo.version) {
                try { window.localStorage.setItem(APK_SKIP_KEY, apkUpdateInfo.version); } catch (e) {}
            }
            closeApkUpdateModal();
            return;
        }
        if (event.target.closest && event.target.closest('[data-apk-update-download]')) {
            if (apkUpdateInfo && apkUpdateInfo.url) {
                triggerApkDownload(apkUpdateInfo.url);
            }
            closeApkUpdateModal();
        }
    });

    document.addEventListener('keydown', function (event) {
        var m = getApkUpdateModal();
        if (event.key === 'Escape' && m && !m.hidden) closeApkUpdateModal();
    });

    checkApkUpdateOnHomepage();
    if (!apkUpdateChecked && typeof window.MutationObserver === 'function') {
        var navPh = document.getElementById('nav-placeholder');
        if (navPh) {
            var apkObs = new window.MutationObserver(function () {
                checkApkUpdateOnHomepage();
                if (apkUpdateChecked) apkObs.disconnect();
            });
            apkObs.observe(navPh, { childList: true, subtree: true });
        }
    }

    document.addEventListener('keydown', function (event) {
        var current = getModal();
        if (event.key === 'Escape' && current && !current.hidden) closeModal();
    });

    /* ===== 语言切换弹窗（复用下载弹窗视觉体系） ===== */
    var langLastFocus = null;

    function getLangModal() {
        return document.getElementById('langModal');
    }

    function getCurrentLang() {
        if (window.SiteFont && typeof window.SiteFont.readLang === 'function') {
            return document.documentElement.getAttribute('data-lang') || window.SiteFont.readLang();
        }
        return document.documentElement.getAttribute('data-lang') || 'zh-CN';
    }

    function syncLangUI() {
        var lang = getCurrentLang();
        var LABELS = {
            'zh-CN': { nav: '简体中文', footer: '语言：简体中文' },
            'zh-TW': { nav: '繁體中文（中國臺灣）', footer: '語言：繁體中文（中國臺灣）' },
            'zh-HK': { nav: '繁體中文（中國香港）', footer: '語言：繁體中文（中國香港）' }
        };
        var item = LABELS[lang] || LABELS['zh-CN'];
        var navLabels = document.querySelectorAll('[data-lang-label]');
        var footerLabels = document.querySelectorAll('[data-footer-lang-label]');
        navLabels.forEach(function (el) {
            if (el.textContent !== item.nav) el.textContent = item.nav;
        });
        footerLabels.forEach(function (el) {
            if (el.textContent !== item.footer) el.textContent = item.footer;
        });
        document.querySelectorAll('[data-select-lang]').forEach(function (btn) {
            var val = String(btn.getAttribute('data-select-lang') === lang);
            if (btn.getAttribute('aria-checked') !== val) btn.setAttribute('aria-checked', val);
        });
        return navLabels.length > 0 && footerLabels.length > 0;
    }

    function openLangModal() {
        var current = getLangModal();
        if (!current) return;
        langLastFocus = document.activeElement;
        document.querySelectorAll('.nav-more details[open]').forEach(function (details) {
            if (details.navAnimations) {
                details.navAnimations.forEach(function (a) { a.cancel(); });
                details.navAnimations = [];
            }
            details.dataset.navClosing = '';
            details.open = false;
        });
        var mobileMenu = document.getElementById('mobileAppearanceMenu');
        if (mobileMenu && !mobileMenu.hidden) mobileMenu.hidden = true;
        syncLangUI();
        current.hidden = false;
        document.documentElement.classList.add('download-modal-open');
        if (window.MlmzyModalLock) window.MlmzyModalLock.lock('lang', current);
        var closeButton = current.querySelector('.download-modal-close');
        if (closeButton) closeButton.focus({ preventScroll: true });
    }

    function closeLangModal() {
        var current = getLangModal();
        if (!current || current.hidden) return;
        current.hidden = true;
        document.documentElement.classList.remove('download-modal-open');
        if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('lang');
        if (langLastFocus && typeof langLastFocus.focus === 'function') {
            langLastFocus.focus({ preventScroll: true });
        }
    }

    document.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('[data-lang-menu]')) {
            event.preventDefault();
            openLangModal();
            return;
        }

        if (event.target.closest && event.target.closest('[data-lang-close]')) {
            closeLangModal();
            return;
        }

        var pick = event.target.closest && event.target.closest('[data-select-lang]');
        if (pick) {
            var nextLang = pick.getAttribute('data-select-lang') || 'zh-CN';
            closeLangModal();
            if (window.SiteFont && typeof window.SiteFont.setLang === 'function') {
                window.SiteFont.setLang(nextLang);
            } else {
                try { window.localStorage.setItem('mlmzy-appearance-lang', nextLang); } catch (e) {}
                window.location.reload();
            }
            syncLangUI();
        }
    });

    document.addEventListener('keydown', function (event) {
        var current = getLangModal();
        if (event.key === 'Escape' && current && !current.hidden) closeLangModal();
    });

    if (!syncLangUI() && typeof window.MutationObserver === 'function') {
        var langSyncObserver = new window.MutationObserver(function () {
            if (syncLangUI()) langSyncObserver.disconnect();
        });
        langSyncObserver.observe(document.body || document.documentElement, {
            childList: true,
            subtree: true
        });
    }
})();

/* 页脚「测试版网站 / 返回正式站」自动识别：身处 beta 站点或本地 8789 预览时改为返回正式站 */
(function () {
    'use strict';

    function isBetaHost() {
        var h = (window.location && window.location.hostname) ? window.location.hostname.toLowerCase() : '';
        var p = (window.location && window.location.port) ? String(window.location.port) : '';
        return h === 'beta.mlmzy.org' || h.indexOf('beta.') === 0 || p === '8789';
    }

    function syncFooterEnvLink() {
        var link = document.querySelector('[data-site-env-link]');
        if (!link) return false;
        if (isBetaHost()) {
            link.href = 'https://mlmzy.org/';
            link.removeAttribute('target');
            link.removeAttribute('rel');
            link.textContent = '返回正式站';
        } else {
            link.href = 'https://beta.mlmzy.org/';
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = '测试版网站';
        }
        return true;
    }

    if (!syncFooterEnvLink() && typeof window.MutationObserver === 'function') {
        var envObserver = new window.MutationObserver(function () {
            if (syncFooterEnvLink()) envObserver.disconnect();
        });
        envObserver.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }
})();

/* 全站「使用条款与隐私说明」弹窗（正文读取自 /data/terms.yaml，无目录） */
(function () {
    'use strict';

    var TERMS_YAML_URL = '/data/terms.yaml?v=2';
    var termsModalEl = null;
    var termsCache = null;
    var termsLoading = false;
    var termsLastFocus = null;

    function injectTermsStyles() {
        if (document.getElementById('mlmzy-terms-modal-style')) return;
        var st = document.createElement('style');
        st.id = 'mlmzy-terms-modal-style';
        st.textContent =
            '.mlmzy-terms-modal{position:fixed;inset:0;z-index:1650;display:flex;align-items:center;justify-content:center;padding:16px;overscroll-behavior:none;font-family:var(--sans,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);}' +
            '.mlmzy-terms-modal[hidden]{display:none!important;}' +
            '.mlmzy-terms-backdrop{position:absolute;inset:0;background:rgba(14,14,16,0.58);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);touch-action:none;}' +
            '.mlmzy-terms-panel{position:relative;z-index:1;width:min(620px,100%);max-height:min(82dvh,720px);display:flex;flex-direction:column;border:1px solid var(--line,#e2ddd2);border-top:3px solid var(--red-fill,#9e1414);border-radius:10px;background:var(--card,#fffefb);color:var(--ink,#1d1b19);box-shadow:0 22px 54px rgba(0,0,0,0.28);overflow:hidden;}' +
            '.mlmzy-terms-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 14px;border-bottom:1px solid var(--line,#e2ddd2);flex-shrink:0;touch-action:none;}' +
            '.mlmzy-terms-kicker{margin:0 0 2px;color:var(--red,#9e1414);font-size:14px;font-weight:700;letter-spacing:0.05em;}' +
            '.mlmzy-terms-title{margin:0;font-family:var(--serif,serif);font-size:21px;font-weight:700;line-height:1.3;}' +
            '.mlmzy-terms-meta{margin:4px 0 0;color:var(--muted,#68625b);font-size:14px;line-height:1.45;}' +
            '.mlmzy-terms-close{width:34px;height:34px;border:1px solid var(--line,#e2ddd2);border-radius:6px;background:var(--paper,#faf9f5);color:var(--ink-soft,#302d2a);font-size:20px;line-height:1;cursor:pointer;flex-shrink:0;}' +
            '.mlmzy-terms-close:hover{border-color:var(--red,#9e1414);color:var(--red,#9e1414);}' +
            '.mlmzy-terms-body{padding:16px 20px 20px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;font-size:15px;line-height:1.75;color:var(--ink-soft,#302d2a);}' +
            '.mlmzy-terms-sec{margin-bottom:18px;}' +
            '.mlmzy-terms-sec:last-child{margin-bottom:0;}' +
            '.mlmzy-terms-sec h3{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-family:var(--serif,serif);font-size:17px;font-weight:700;color:var(--ink,#1d1b19);line-height:1.4;}' +
            '.mlmzy-terms-sec h3::before{content:"";width:4px;height:16px;border-radius:1px;background:var(--red,#9e1414);flex-shrink:0;}' +
            '.mlmzy-terms-sec ul{margin:0 0 0 1.2rem;padding:0;}' +
            '.mlmzy-terms-sec li{margin-bottom:7px;font-size:15px;line-height:1.7;}' +
            '.mlmzy-terms-sec li:last-child{margin-bottom:0;}' +
            '.mlmzy-terms-sec strong{color:var(--ink,#1d1b19);}' +
            '.mlmzy-terms-note{margin-top:16px;padding:11px 14px;border-left:3px solid var(--red,#9e1414);border-radius:4px;background:var(--paper-deep,#f1efe9);color:var(--ink-soft,#302d2a);font-size:14px;line-height:1.65;}' +
            '.mlmzy-terms-foot{display:flex;justify-content:flex-end;padding:12px 20px;border-top:1px solid var(--line,#e2ddd2);background:var(--paper,#faf9f5);flex-shrink:0;touch-action:none;}' +
            '.mlmzy-terms-ok{min-height:38px;padding:6px 20px;border:1px solid var(--red-fill,#9e1414);border-radius:6px;background:var(--red-fill,#9e1414);color:var(--on-red,#fffaf2);font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;}' +
            '.mlmzy-terms-ok:hover{background:var(--red-fill-hover,#1d1b19);border-color:var(--red-fill-hover,#1d1b19);}' +
            '@media(max-width:520px){.mlmzy-terms-head{padding:14px 16px 12px;}.mlmzy-terms-body{padding:14px 16px 16px;}.mlmzy-terms-foot{padding:10px 16px;}}';
        (document.head || document.documentElement).appendChild(st);
    }

    function escapeHtml(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatInline(s) {
        return escapeHtml(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    }

    function parseTermsYaml(text) {
        var doc = { title: '使用条款与隐私说明', subtitle: '', updated: '', note: '', sections: [] };
        var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
        var curSec = null;
        var inItems = false;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            var trim = line.trim();
            if (!trim || trim.charAt(0) === '#') continue;

            if (/^title:\s*/.test(line)) { doc.title = line.replace(/^title:\s*/, '').trim(); continue; }
            if (/^subtitle:\s*/.test(line)) { doc.subtitle = line.replace(/^subtitle:\s*/, '').trim(); continue; }
            if (/^updated:\s*/.test(line)) { doc.updated = line.replace(/^updated:\s*/, '').trim(); continue; }
            if (/^note:\s*/.test(line)) { doc.note = line.replace(/^note:\s*/, '').trim(); continue; }
            if (/^sections:\s*$/.test(line)) { curSec = null; inItems = false; continue; }

            var headMatch = line.match(/^\s*-\s+heading:\s*(.+)$/);
            if (headMatch) {
                curSec = { heading: headMatch[1].trim(), items: [] };
                doc.sections.push(curSec);
                inItems = false;
                continue;
            }
            if (/^\s*items:\s*$/.test(line)) {
                inItems = true;
                continue;
            }
            var itemMatch = line.match(/^\s{4,}-\s+(.+)$/);
            if (itemMatch && curSec && inItems) {
                curSec.items.push(itemMatch[1].trim());
            }
        }
        return doc;
    }

    function renderTermsDoc(doc) {
        if (!termsModalEl) return;
        var titleEl = termsModalEl.querySelector('#mlmzyTermsTitle');
        var metaEl = termsModalEl.querySelector('#mlmzyTermsMeta');
        var bodyEl = termsModalEl.querySelector('#mlmzyTermsBody');

        titleEl.textContent = doc.title || '使用条款与隐私说明';
        var metaParts = [];
        if (doc.subtitle) metaParts.push(doc.subtitle);
        if (doc.updated) metaParts.push('最后更新：' + doc.updated);
        metaEl.textContent = metaParts.join(' · ');

        var html = '';
        for (var i = 0; i < doc.sections.length; i++) {
            var sec = doc.sections[i];
            html += '<section class="mlmzy-terms-sec">';
            html += '<h3>' + escapeHtml(sec.heading) + '</h3>';
            if (sec.items && sec.items.length) {
                html += '<ul>';
                for (var j = 0; j < sec.items.length; j++) {
                    html += '<li>' + formatInline(sec.items[j]) + '</li>';
                }
                html += '</ul>';
            }
            html += '</section>';
        }
        if (doc.note) {
            html += '<p class="mlmzy-terms-note">' + formatInline(doc.note) + '</p>';
        }
        bodyEl.innerHTML = html;
    }

    function ensureTermsModal() {
        if (termsModalEl) return termsModalEl;
        injectTermsStyles();
        termsModalEl = document.createElement('div');
        termsModalEl.className = 'mlmzy-terms-modal';
        termsModalEl.id = 'mlmzyTermsModal';
        termsModalEl.hidden = true;
        termsModalEl.innerHTML =
            '<div class="mlmzy-terms-backdrop" data-terms-close></div>' +
            '<section class="mlmzy-terms-panel" role="dialog" aria-modal="true" aria-labelledby="mlmzyTermsTitle">' +
                '<header class="mlmzy-terms-head">' +
                    '<div>' +
                        '<p class="mlmzy-terms-kicker">条款与隐私</p>' +
                        '<h2 class="mlmzy-terms-title" id="mlmzyTermsTitle">使用条款与隐私说明</h2>' +
                        '<p class="mlmzy-terms-meta" id="mlmzyTermsMeta" data-no-i18n></p>' +
                    '</div>' +
                    '<button class="mlmzy-terms-close" type="button" aria-label="关闭条款弹窗" data-terms-close>×</button>' +
                '</header>' +
                '<div class="mlmzy-terms-body" id="mlmzyTermsBody" data-no-i18n>正在加载条款内容…</div>' +
                '<footer class="mlmzy-terms-foot">' +
                    '<button class="mlmzy-terms-ok" type="button" data-terms-close>我知道了</button>' +
                '</footer>' +
            '</section>';
        document.body.appendChild(termsModalEl);

        termsModalEl.querySelectorAll('[data-terms-close]').forEach(function (el) {
            el.addEventListener('click', closeTermsModal);
        });
        if (window.SiteI18n && typeof window.SiteI18n.translateSubtree === 'function') {
            window.SiteI18n.translateSubtree(termsModalEl);
        }
        return termsModalEl;
    }

    function openTermsModal() {
        var modal = ensureTermsModal();
        termsLastFocus = document.activeElement;
        modal.hidden = false;
        if (window.MlmzyModalLock) window.MlmzyModalLock.lock('terms', modal);
        var closeBtn = modal.querySelector('.mlmzy-terms-close');
        if (closeBtn) closeBtn.focus({ preventScroll: true });
        if (termsCache) {
            renderTermsDoc(termsCache);
            return;
        }
        if (termsLoading) return;
        termsLoading = true;
        fetch(TERMS_YAML_URL, { cache: 'no-cache' })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.text();
            })
            .then(function (txt) {
                termsCache = parseTermsYaml(txt);
                renderTermsDoc(termsCache);
            })
            .catch(function () {
                var bodyEl = modal.querySelector('#mlmzyTermsBody');
                if (bodyEl) bodyEl.textContent = '条款内容加载失败，请刷新页面后重试。';
            })
            .finally(function () {
                termsLoading = false;
            });
    }

    function closeTermsModal() {
        if (!termsModalEl || termsModalEl.hidden) return;
        termsModalEl.hidden = true;
        if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('terms');
        if (termsLastFocus && document.contains(termsLastFocus) && typeof termsLastFocus.focus === 'function') {
            termsLastFocus.focus({ preventScroll: true });
        }
        termsLastFocus = null;
    }

    document.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('[data-terms-open]')) {
            e.preventDefault();
            openTermsModal();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && termsModalEl && !termsModalEl.hidden) {
            closeTermsModal();
        }
    });

    function shouldOpenTermsFromUrl() {
        try {
            var sp = new URLSearchParams(window.location.search || '');
            if (sp.has('terms') || sp.has('privacy')) return true;
            var h = String(window.location.hash || '').toLowerCase();
            return h === '#terms' || h === '#privacy';
        } catch (e) {
            return false;
        }
    }

    function maybeOpenTermsFromUrl() {
        if (shouldOpenTermsFromUrl()) openTermsModal();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', maybeOpenTermsFromUrl);
    } else {
        maybeOpenTermsFromUrl();
    }
    window.addEventListener('hashchange', maybeOpenTermsFromUrl);

    window.openTermsModal = openTermsModal;
})();

/* 按需加载 Beta AI 理论学习助手（独立模块） */
(function () {
    'use strict';
    if (document.getElementById('mlmzy-ai-script')) return;
    var s = document.createElement('script');
    s.id = 'mlmzy-ai-script';
    s.src = '/components/ai-assistant.js?v=10';
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);
})();

/* 按需加载 Beta 注册登录与账号头像模块（独立模块） */
(function () {
    'use strict';
    if (document.getElementById('mlmzy-auth-script')) return;
    var s = document.createElement('script');
    s.id = 'mlmzy-auth-script';
    s.src = '/components/auth.js?v=13';
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);
})();

/* 按需加载 Beta 收藏夹与云同步模块（独立模块） */
(function () {
    'use strict';
    if (document.getElementById('mlmzy-collections-script')) return;
    var s = document.createElement('script');
    s.id = 'mlmzy-collections-script';
    s.src = '/components/collections.js?v=2';
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);
})();

/* 按需加载「最近浏览」与「本地配置导入/导出」独立模块 */
(function () {
    'use strict';
    if (!document.getElementById('mlmzy-history-script')) {
        var hs = document.createElement('script');
        hs.id = 'mlmzy-history-script';
        hs.src = '/components/history.js?v=1';
        hs.defer = true;
        (document.head || document.documentElement).appendChild(hs);
    }
    if (!document.getElementById('mlmzy-profile-io-script')) {
        var ps = document.createElement('script');
        ps.id = 'mlmzy-profile-io-script';
        ps.src = '/components/profile-io.js?v=2';
        ps.defer = true;
        (document.head || document.documentElement).appendChild(ps);
    }
    document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-profile-io-open]') : null;
        if (!btn) return;
        e.preventDefault();
        if (window.MlmzyProfileIO && typeof window.MlmzyProfileIO.openModal === 'function') {
            window.MlmzyProfileIO.openModal();
        }
    });
})();
