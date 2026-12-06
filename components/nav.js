/* 顶栏“更多”下拉：点击外部或页面滚动时关闭。 */
var navCloseSuppressUntil = 0;

(function () {
    'use strict';

    function closeMore() {
        var openMenus = document.querySelectorAll('.nav-more details[open]');
        for (var i = 0; i < openMenus.length; i++) {
            openMenus[i].open = false;
        }
    }

    function isWideScreen() {
        /* 交互判断以顶栏实际状态为准：汉堡按钮隐藏时才是宽屏模式 */
        var toggle = document.getElementById('nav-toggle');
        if (toggle) {
            return window.getComputedStyle(toggle).display === 'none';
        }
        return window.matchMedia('(min-width: 1100px)').matches;
    }

    function isBottomListOpen() {
        return document.documentElement.getAttribute('data-bottom-list') === 'open';
    }

    var wideQuery = window.matchMedia('(min-width: 1100px)');
    var lastMode = wideQuery.matches ? 'wide' : 'narrow';

    function resetModeIfChanged() {
        var mode = wideQuery.matches ? 'wide' : 'narrow';
        if (mode === lastMode) return;

        closeMore();
        var toggle = document.getElementById('nav-toggle');
        if (toggle) toggle.checked = false;
        lastMode = mode;
    }

    if (typeof wideQuery.addEventListener === 'function') {
        wideQuery.addEventListener('change', resetModeIfChanged);
    } else if (typeof wideQuery.addListener === 'function') {
        wideQuery.addListener(resetModeIfChanged);
    }

    window.addEventListener('resize', resetModeIfChanged, { passive: true });

    /* 某些嵌入式/缩放场景下 resize 不触发，用尺寸监听兜底 */
    if (typeof window.ResizeObserver === 'function') {
        new window.ResizeObserver(resetModeIfChanged).observe(document.documentElement);
    }

    document.addEventListener('click', function (event) {
        if (!isWideScreen() || isBottomListOpen()) return;
        var openMenus = document.querySelectorAll('.nav-more details[open]');
        for (var i = 0; i < openMenus.length; i++) {
            if (!openMenus[i].contains(event.target)) {
                openMenus[i].open = false;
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

    /* 收起手机菜单时，同时收起所有下拉列表 */
    document.addEventListener('change', function (event) {
        if (event.target && event.target.id === 'nav-toggle' && !event.target.checked) {
            closeMore();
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

    function showInstallHelp() {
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

        if (window.matchMedia('(display-mode: standalone)').matches) {
            window.alert('本站已经安装到桌面。');
            return;
        }

        if (!deferredInstallPrompt) {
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

    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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
            behavior: reducedMotion.matches ? 'auto' : 'smooth'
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
    var BG_KEY = 'mlmzy-appearance-background';
    var CLICK_KEY = 'mlmzy-appearance-click-effect';
    var THEME_TEXT = { light: '亮色模式', dark: '暗色模式' };
    var FONT_TEXT = { serif: '衬线字体', sans: '默认字体' };
    var NAV_TEXT = { top: '顶栏模式', bottom: '底栏模式' };
    var BG_TEXT = { cream: '米白背景', white: '纯白背景' };
    var CLICK_TEXT = { off: '关闭', stars: '五角星' };
    var theme = null;
    var font = null;
    var navPosition = null;
    var background = null;
    var clickEffect = null;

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
            theme = readValue(THEME_KEY, ['light', 'dark'], 'light');
        }
        if (font === null) {
            font = readValue(FONT_KEY, ['serif', 'sans'], 'serif');
        }
        if (navPosition === null) {
            navPosition = readValue(NAV_KEY, ['top', 'bottom'], 'top');
        }
        if (background === null) {
            background = readValue(BG_KEY, ['cream', 'white'], 'cream');
        }
        if (clickEffect === null) {
            clickEffect = readValue(CLICK_KEY, ['off', 'stars'], 'off');
        }
    }

    function getText(type) {
        if (type === 'theme') return THEME_TEXT[theme];
        if (type === 'nav') return NAV_TEXT[navPosition];
        if (type === 'background') return BG_TEXT[background];
        if (type === 'click') return CLICK_TEXT[clickEffect];
        return FONT_TEXT[font];
    }

    function syncButton(button) {
        if (button.disabled) return;

        var type = button.getAttribute('data-appearance-toggle');
        if (type !== 'theme' && type !== 'font' && type !== 'nav' &&
            type !== 'background' && type !== 'click') return;

        var text = getText(type);
        var displayText = type === 'click' ? '点击效果' : text;
        var value = type === 'theme'
            ? theme
            : (type === 'nav'
                ? navPosition
                : (type === 'background'
                    ? background
                    : (type === 'click' ? clickEffect : font)));
        button.setAttribute('data-value', value);

        if (type === 'click') {
            button.setAttribute('aria-checked', clickEffect === 'stars' ? 'true' : 'false');
        }

        var label = button.querySelector('[data-appearance-label]');
        if (label && label.textContent !== displayText) label.textContent = displayText;

        var hint = type === 'click'
            ? '点击效果，当前' + text + '，点击切换'
            : text + '，单击切换';
        button.setAttribute('aria-label', hint);
        button.setAttribute('title', hint);
    }

    function applyAppearance() {
        document.documentElement.setAttribute('data-font', font);
        document.documentElement.setAttribute('data-nav-position', navPosition);
        document.documentElement.setAttribute('data-bg', background);
        document.documentElement.setAttribute('data-click-effect', clickEffect);
    }

    function syncAll() {
        ensureState();
        applyAppearance();
        var buttons = document.querySelectorAll('[data-appearance-toggle]');
        for (var i = 0; i < buttons.length; i++) {
            syncButton(buttons[i]);
        }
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
                }, 380);
            })(buttons[i]);
        }
    }

    function initAppearance() {
        if (!document.querySelector('[data-appearance-toggle]')) return;
        syncAll();
    }

    document.addEventListener('click', function (event) {
        var trigger = event.target && event.target.closest
            ? event.target.closest('[data-appearance-toggle]')
            : null;
        if (!trigger) return;

        ensureState();
        var type = trigger.getAttribute('data-appearance-toggle');
        if (type === 'theme') {
            theme = theme === 'light' ? 'dark' : 'light';
            saveValue(THEME_KEY, theme);
        } else if (type === 'font') {
            navCloseSuppressUntil = Date.now() + 1200;
            font = font === 'serif' ? 'sans' : 'serif';
            saveValue(FONT_KEY, font);
        } else if (type === 'nav') {
            navCloseSuppressUntil = Date.now() + 1200;
            navPosition = navPosition === 'top' ? 'bottom' : 'top';
            saveValue(NAV_KEY, navPosition);
        } else if (type === 'background') {
            background = background === 'cream' ? 'white' : 'cream';
            saveValue(BG_KEY, background);
        } else if (type === 'click') {
            clickEffect = clickEffect === 'stars' ? 'off' : 'stars';
            saveValue(CLICK_KEY, clickEffect);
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
        if (event.key !== CLICK_KEY) return;
        clickEffect = event.newValue === 'stars' ? 'stars' : 'off';
        syncAll();
    });

    var navPlaceholder = document.getElementById('nav-placeholder');
    if (navPlaceholder && typeof window.MutationObserver === 'function') {
        new window.MutationObserver(initAppearance).observe(navPlaceholder, {
            childList: true,
            subtree: true
        });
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

    function closePanel() {
        var menu = panel();
        var button = trigger();
        if (!menu) return;
        menu.hidden = true;
        menu.classList.remove('is-open');
        if (button) button.setAttribute('aria-expanded', 'false');
    }

    document.addEventListener('click', function (event) {
        var button = event.target.closest ? event.target.closest('.nav-appearance-trigger') : null;
        if (button) {
            var menu = panel();
            if (!menu) return;
            if (menu.hidden) {
                menu.hidden = false;
                menu.classList.add('is-open');
                button.setAttribute('aria-expanded', 'true');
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
        if (window.matchMedia('(min-width: 1100px)').matches) closePanel();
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
            menu.hidden = true;
            menu.classList.remove('is-open');
        }
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
    }

    function closeMoreMenus() {
        var openMenus = document.querySelectorAll('.nav-more details[open]');
        for (var i = 0; i < openMenus.length; i++) {
            openMenus[i].open = false;
        }
    }

    function setListOpen(open) {
        if (open) {
            html.setAttribute('data-bottom-list', 'open');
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
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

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
        if (!enabled() || (reducedMotion && reducedMotion.matches)) return;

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

/* 下拉动画重播：每次重新展开都重新触发，不依赖 [open] 首次渲染。 */
(function () {
    'use strict';

    function replay(details) {
        if (!details || !details.matches('.nav-more details')) return;

        var sub = details.querySelector(':scope > .nav-sub');
        if (!sub) return;

        if (!details.open) {
            if (details.navAnimation) {
                details.navAnimation.cancel();
                details.navAnimation = null;
            }
            details.classList.remove('is-nav-animating');
            delete details.dataset.navAnimating;
            details.dataset.navWasOpen = '0';
            return;
        }

        /* 同一个展开周期内只触发一次，避免重复点击/事件冒泡导致闪烁。 */
        if (details.dataset.navWasOpen === '1') return;
        details.dataset.navWasOpen = '1';

        if (details.navAnimation) details.navAnimation.cancel();

        if (typeof sub.animate === 'function' &&
            !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
            var from = {
                opacity: 0,
                transform: window.matchMedia('(max-width: 900px)').matches || details.closest('[data-nav-position="bottom"]')
                    ? 'translateY(6px) scale(0.98)'
                    : 'translateY(-6px) scale(0.98)'
            };
            details.navAnimation = sub.animate(
                [from, { opacity: 1, transform: 'translateY(0) scale(1)' }],
                {
                    duration: 200,
                    easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
                    fill: 'both'
                }
            );
            return;
        }

        /* Web Animations API 不可用时退回 CSS 动画。 */
        details.classList.remove('is-nav-animating');
        void details.offsetWidth;
        details.classList.add('is-nav-animating');
        window.clearTimeout(details.navAnimationTimer);
        details.navAnimationTimer = window.setTimeout(function () {
            details.classList.remove('is-nav-animating');
        }, 600);
    }

    document.addEventListener('click', function (event) {
        var summary = event.target && event.target.closest
            ? event.target.closest('summary')
            : null;
        if (!summary) return;

        var details = summary.parentElement;
        if (!details || !details.matches('.nav-more details')) return;

        /* 等 details 完成本次展开/收起后再判断并重播。 */
        window.setTimeout(function () {
            replay(details);
        }, 0);
    }, true);

    /* 点击外部关闭后清除展开状态，保证下次重新展开仍会播放一次动画。 */
    document.addEventListener('click', function () {
        window.setTimeout(function () {
            var menus = document.querySelectorAll('.nav-more details');
            for (var i = 0; i < menus.length; i++) {
                if (menus[i].open) continue;
                menus[i].dataset.navWasOpen = '0';
                menus[i].classList.remove('is-nav-animating');
                delete menus[i].dataset.navAnimating;
            }
        }, 0);
    }, true);
})();
