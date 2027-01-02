/* =====================================================================
   Beta 账号系统前端模块（独立按需加载）
   功能：顶栏游客/用户头像按钮、悬停/点击账号信息卡、登录/注册弹窗、
         Cloudflare Turnstile 人机验证、128×128 WebP 头像压缩工具
   ===================================================================== */
(function () {
    'use strict';

    if (window.MlmzyAuth) return;

    var CACHE_KEY = 'mlmzy_auth_cache_v1';
    var REMEMBER_PREF_KEY = 'mlmzy_auth_remember_days_v1';
    var CACHE_TTL_MS = 10 * 60 * 1000; // 10 分钟软缓存，正常浏览不反复消耗 Worker/D1
    var REMEMBER_OPTIONS = [7, 14, 30, 60, 90];

    var state = {
        user: null,
        loaded: false,
        config: null,
        listeners: [],
        popoverOpen: false,
        popoverAnchor: null,
        hoverCloseTimer: 0,
        modalTab: 'login',
        turnstileWidgetId: null,
        turnstileToken: '',
        turnstileLoading: false,
        cooldownSec: 0,
        cooldownTimer: 0,
        resetCooldownSec: 0,
        resetCooldownTimer: 0
    };

    var popoverEl = null;
    var modalEl = null;

    var EYE_OPEN_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"></path>' +
        '<circle cx="12" cy="12" r="3"></circle>' +
        '</svg>';

    var EYE_OFF_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M10.6 5.6A10.6 10.6 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18.2 18.2 0 0 1-3.3 4.1"></path>' +
        '<path d="M6.6 7.5A18.2 18.2 0 0 0 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.1-.9"></path>' +
        '<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"></path>' +
        '<path d="M3 3l18 18"></path>' +
        '</svg>';

    function injectStylesheet() {
        if (document.getElementById('mlmzy-auth-css')) return;
        var link = document.createElement('link');
        link.id = 'mlmzy-auth-css';
        link.rel = 'stylesheet';
        link.href = '/components/auth.css?v=7';
        (document.head || document.documentElement).appendChild(link);
    }

    function readRememberPref() {
        try {
            var n = Number(window.localStorage.getItem(REMEMBER_PREF_KEY));
            if (REMEMBER_OPTIONS.indexOf(n) !== -1) return n;
        } catch (e) {}
        return 30;
    }

    function saveRememberPref(days) {
        if (REMEMBER_OPTIONS.indexOf(days) === -1) return;
        try { window.localStorage.setItem(REMEMBER_PREF_KEY, String(days)); } catch (e) {}
    }

    function readCache() {
        try {
            var raw = window.localStorage.getItem(CACHE_KEY);
            if (!raw) return null;
            var obj = JSON.parse(raw);
            if (!obj || typeof obj.ts !== 'number') return null;
            return obj;
        } catch (e) {
            return null;
        }
    }

    function writeCache(user) {
        try {
            window.localStorage.setItem(CACHE_KEY, JSON.stringify({
                ts: Date.now(),
                user: user || null
            }));
        } catch (e) {}
    }

    function firstCharOf(name) {
        var s = String(name || '').trim();
        if (!s) return '?';
        var chars = Array.from(s);
        return (chars[0] || '?').toUpperCase();
    }

    function createGuestSvg(sizeClass) {
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '20');
        svg.setAttribute('height', '20');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.9');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('class', sizeClass || 'nav-user-guest-svg');

        var head = document.createElementNS(ns, 'circle');
        head.setAttribute('cx', '12');
        head.setAttribute('cy', '8.5');
        head.setAttribute('r', '3.8');
        var body = document.createElementNS(ns, 'path');
        body.setAttribute('d', 'M5 19.5c0-3.4 3.1-5.8 7-5.8s7 2.4 7 5.8');
        svg.appendChild(head);
        svg.appendChild(body);
        return svg;
    }

    function renderAvatarInto(container, user, opts) {
        if (!container) return;
        var imgClass = (opts && opts.imgClass) || 'nav-user-img';
        var initialClass = (opts && opts.initialClass) || 'nav-user-initial';
        var guestClass = (opts && opts.guestClass) || 'nav-user-guest-svg';
        container.innerHTML = '';

        if (!user) {
            container.classList.remove('is-logged-in');
            container.appendChild(createGuestSvg(guestClass));
            return;
        }

        container.classList.add('is-logged-in');
        var showInitial = function () {
            container.innerHTML = '';
            var span = document.createElement('span');
            span.className = initialClass;
            span.setAttribute('data-no-i18n', '');
            span.textContent = firstCharOf(user.username);
            container.appendChild(span);
        };

        if (user.hasAvatar && user.avatarUrl) {
            var img = document.createElement('img');
            img.className = imgClass;
            img.src = user.avatarUrl;
            img.alt = user.username || '用户头像';
            img.width = 34;
            img.height = 34;
            img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:50%;';
            img.draggable = false;
            img.onerror = showInitial;
            container.appendChild(img);
        } else {
            showInitial();
        }
    }

    function notifyListeners() {
        syncTopBarButtons();
        if (state.popoverOpen && popoverEl) renderPopoverContent();
        state.listeners.forEach(function (fn) {
            try { fn(state.user, state.loaded); } catch (e) {}
        });
    }

    function setUser(user, persist) {
        state.user = user || null;
        state.loaded = true;
        if (persist !== false) writeCache(state.user);
        notifyListeners();
    }

    function getNavButtons() {
        return Array.prototype.slice.call(document.querySelectorAll('[data-auth-trigger]'));
    }

    function syncTopBarButtons() {
        var btns = getNavButtons();
        btns.forEach(function (btn) {
            renderAvatarInto(btn, state.user);
            btn.setAttribute('aria-label', state.user ? ('账号：' + state.user.username) : '游客（点击登录或注册）');
            btn.title = state.user ? state.user.username : '登录 / 注册';
            if (!btn.dataset.authBound) {
                btn.dataset.authBound = '1';
                bindTriggerEvents(btn);
            }
        });
        return btns.length > 0;
    }

    function isTouchMode() {
        return document.documentElement.getAttribute('data-input') === 'touch';
    }

    function clearHoverTimer() {
        if (state.hoverCloseTimer) {
            clearTimeout(state.hoverCloseTimer);
            state.hoverCloseTimer = 0;
        }
    }

    function scheduleHoverClose() {
        clearHoverTimer();
        state.hoverCloseTimer = setTimeout(function () {
            closePopover();
        }, 200);
    }

    function bindTriggerEvents(btn) {
        btn.addEventListener('mouseenter', function () {
            if (isTouchMode()) return;
            clearHoverTimer();
            openPopover(btn);
        });
        btn.addEventListener('mouseleave', function () {
            if (isTouchMode()) return;
            scheduleHoverClose();
        });
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (state.popoverOpen && state.popoverAnchor === btn) {
                closePopover();
            } else {
                openPopover(btn);
            }
        });
    }

    function ensurePopover() {
        if (popoverEl) return popoverEl;
        popoverEl = document.createElement('div');
        popoverEl.className = 'mlmzy-auth-popover';
        popoverEl.id = 'mlmzyAuthPopover';
        popoverEl.setAttribute('role', 'dialog');
        popoverEl.setAttribute('aria-label', '账号信息');
        popoverEl.hidden = true;

        popoverEl.addEventListener('mouseenter', function () {
            if (!isTouchMode()) clearHoverTimer();
        });
        popoverEl.addEventListener('mouseleave', function () {
            if (!isTouchMode()) scheduleHoverClose();
        });

        document.body.appendChild(popoverEl);
        return popoverEl;
    }

    function positionPopover(anchor) {
        if (!popoverEl || !anchor) return;
        var rect = anchor.getBoundingClientRect();
        var isBottom = document.documentElement.getAttribute('data-nav-position') === 'bottom';
        var popW = popoverEl.offsetWidth || 292;
        var popH = popoverEl.offsetHeight || 220;
        var left = rect.right - popW;
        if (left < 12) left = 12;
        if (left + popW > window.innerWidth - 12) left = Math.max(12, window.innerWidth - popW - 12);

        var top;
        if (isBottom || (window.innerHeight - rect.bottom < popH + 20 && rect.top > popH + 20)) {
            top = Math.max(12, rect.top - popH - 10);
        } else {
            top = Math.min(window.innerHeight - popH - 12, rect.bottom + 10);
        }

        popoverEl.style.left = Math.round(left) + 'px';
        popoverEl.style.top = Math.round(top) + 'px';
    }

    function renderPopoverContent() {
        var pop = ensurePopover();
        pop.innerHTML = '';

        var head = document.createElement('div');
        head.className = 'mlmzy-auth-pop-head';

        var av = document.createElement('div');
        av.className = 'mlmzy-auth-pop-avatar';
        renderAvatarInto(av, state.user, {
            imgClass: 'nav-user-img',
            initialClass: 'nav-user-initial',
            guestClass: 'nav-user-guest-svg'
        });

        var meta = document.createElement('div');
        meta.className = 'mlmzy-auth-pop-meta';

        var nameEl = document.createElement('div');
        nameEl.className = 'mlmzy-auth-pop-name';
        var subEl = document.createElement('div');
        subEl.className = 'mlmzy-auth-pop-sub';

        if (state.user) {
            nameEl.setAttribute('data-no-i18n', '');
            nameEl.textContent = state.user.username;
            subEl.setAttribute('data-no-i18n', '');
            subEl.textContent = state.user.email;
        } else {
            nameEl.textContent = '游客（未登录）';
            subEl.textContent = '登录后可管理个人账号与头像';
        }

        meta.appendChild(nameEl);
        meta.appendChild(subEl);
        head.appendChild(av);
        head.appendChild(meta);
        pop.appendChild(head);

        var actions = document.createElement('div');
        actions.className = 'mlmzy-auth-pop-actions';

        var favCount = (window.MlmzyCollections && typeof window.MlmzyCollections.count === 'function')
            ? window.MlmzyCollections.count()
            : 0;
        var favLabel = favCount > 0 ? ('我的收藏（' + favCount + '）') : '我的收藏';

        if (state.user) {
            var colLinkUser = document.createElement('a');
            colLinkUser.className = 'mlmzy-auth-btn';
            colLinkUser.href = '/account/collection';
            colLinkUser.textContent = favLabel;
            actions.appendChild(colLinkUser);

            var hisLinkUser = document.createElement('a');
            hisLinkUser.className = 'mlmzy-auth-btn';
            hisLinkUser.href = '/account/history/';
            hisLinkUser.textContent = '最近浏览';
            actions.appendChild(hisLinkUser);

            var pioBtnUser = document.createElement('button');
            pioBtnUser.type = 'button';
            pioBtnUser.className = 'mlmzy-auth-btn';
            pioBtnUser.textContent = '本地数据导入/导出';
            pioBtnUser.addEventListener('click', function () {
                closePopover();
                if (window.MlmzyProfileIO) window.MlmzyProfileIO.openModal();
            });
            actions.appendChild(pioBtnUser);

            var acctLink = document.createElement('a');
            acctLink.className = 'mlmzy-auth-btn is-primary';
            acctLink.href = '/account/';
            acctLink.textContent = '进入账号中心';
            actions.appendChild(acctLink);

            var outBtn = document.createElement('button');
            outBtn.type = 'button';
            outBtn.className = 'mlmzy-auth-btn is-danger';
            outBtn.textContent = '退出登录';
            outBtn.addEventListener('click', function () {
                closePopover();
                confirmLogout();
            });
            actions.appendChild(outBtn);
        } else {
            var row = document.createElement('div');
            row.className = 'mlmzy-auth-pop-row';

            var loginBtn = document.createElement('button');
            loginBtn.type = 'button';
            loginBtn.className = 'mlmzy-auth-btn is-primary';
            loginBtn.textContent = '登录';
            loginBtn.addEventListener('click', function () {
                closePopover();
                openModal('login');
            });

            var regBtn = document.createElement('button');
            regBtn.type = 'button';
            regBtn.className = 'mlmzy-auth-btn';
            regBtn.textContent = '注册';
            regBtn.addEventListener('click', function () {
                closePopover();
                openModal('register');
            });

            row.appendChild(loginBtn);
            row.appendChild(regBtn);
            actions.appendChild(row);

            var colLinkGuest = document.createElement('a');
            colLinkGuest.className = 'mlmzy-auth-btn';
            colLinkGuest.href = '/account/collection';
            colLinkGuest.textContent = favLabel;
            actions.appendChild(colLinkGuest);

            var hisLinkGuest = document.createElement('a');
            hisLinkGuest.className = 'mlmzy-auth-btn';
            hisLinkGuest.href = '/account/history/';
            hisLinkGuest.textContent = '最近浏览';
            actions.appendChild(hisLinkGuest);

            var pioBtnGuest = document.createElement('button');
            pioBtnGuest.type = 'button';
            pioBtnGuest.className = 'mlmzy-auth-btn';
            pioBtnGuest.textContent = '本地数据导入/导出';
            pioBtnGuest.addEventListener('click', function () {
                closePopover();
                if (window.MlmzyProfileIO) window.MlmzyProfileIO.openModal();
            });
            actions.appendChild(pioBtnGuest);

            var centerLink = document.createElement('a');
            centerLink.className = 'mlmzy-auth-btn';
            centerLink.href = '/account/';
            centerLink.textContent = '进入账号中心';
            actions.appendChild(centerLink);
        }

        pop.appendChild(actions);
        if (window.SiteI18n && typeof window.SiteI18n.translateSubtree === 'function') {
            window.SiteI18n.translateSubtree(pop);
        }
    }

    function openPopover(anchor) {
        if (!anchor) return;
        ensurePopover();
        state.popoverAnchor = anchor;
        state.popoverOpen = true;
        renderPopoverContent();
        popoverEl.hidden = false;
        getNavButtons().forEach(function (b) {
            b.setAttribute('aria-expanded', String(b === anchor));
        });
        positionPopover(anchor);
    }

    function closePopover() {
        clearHoverTimer();
        state.popoverOpen = false;
        state.popoverAnchor = null;
        if (popoverEl) popoverEl.hidden = true;
        getNavButtons().forEach(function (b) {
            b.setAttribute('aria-expanded', 'false');
        });
    }

    // ===== API 请求封装 =====
    function apiJson(method, url, body) {
        var opts = {
            method: method,
            credentials: 'same-origin',
            cache: 'no-store',
            headers: {}
        };
        if (body !== undefined) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body);
        }
        return fetch(url, opts).then(function (res) {
            return res.text().then(function (text) {
                var data = null;
                try { data = text ? JSON.parse(text) : null; } catch (e) {}
                return { status: res.status, ok: res.ok, data: data };
            });
        });
    }

    function fetchConfig() {
        if (state.config) return Promise.resolve(state.config);
        return apiJson('GET', '/api/auth/config').then(function (res) {
            if (res.ok && res.data && res.data.ok) {
                state.config = res.data;
                return state.config;
            }
            return { turnstileSiteKey: '', rememberDaysOptions: REMEMBER_OPTIONS, defaultRememberDays: 30 };
        }).catch(function () {
            return { turnstileSiteKey: '', rememberDaysOptions: REMEMBER_OPTIONS, defaultRememberDays: 30 };
        });
    }

    function refresh(force) {
        var cached = readCache();
        if (!force && cached && (Date.now() - cached.ts < CACHE_TTL_MS)) {
            setUser(cached.user, false);
            return Promise.resolve(state.user);
        }
        return apiJson('GET', '/api/auth/me').then(function (res) {
            if (res.ok && res.data && res.data.ok) {
                setUser(res.data.loggedIn ? res.data.user : null, true);
                return state.user;
            }
            if (!state.loaded) setUser(cached ? cached.user : null, false);
            return state.user;
        }).catch(function () {
            if (!state.loaded) setUser(cached ? cached.user : null, false);
            return state.user;
        });
    }

    function logout() {
        return apiJson('POST', '/api/auth/logout', {}).then(function () {
            setUser(null, true);
            return true;
        }).catch(function () {
            setUser(null, true);
            return false;
        });
    }

    function confirmLogout() {
        if (!window.confirm('确定要退出登录吗？退出后当前浏览器将恢复为游客状态。')) {
            return Promise.resolve(false);
        }
        var shouldClearLocalFavs = false;
        if (window.MlmzyCollections && typeof window.MlmzyCollections.count === 'function' && window.MlmzyCollections.count() > 0) {
            shouldClearLocalFavs = window.confirm('是否同时清空本机浏览器中保存的收藏记录？\n（点击“取消”将保留本机收藏，方便离线继续查看）');
        }
        return logout().then(function (ok) {
            if (shouldClearLocalFavs && window.MlmzyCollections && typeof window.MlmzyCollections.clearLocal === 'function') {
                window.MlmzyCollections.clearLocal();
            }
            return ok;
        });
    }

    // ===== Cloudflare Turnstile 按需加载 =====
    function ensureTurnstileScript() {
        if (window.turnstile) return Promise.resolve(window.turnstile);
        return new Promise(function (resolve, reject) {
            var existing = document.getElementById('mlmzy-turnstile-script');
            if (existing) {
                var check = setInterval(function () {
                    if (window.turnstile) { clearInterval(check); resolve(window.turnstile); }
                }, 80);
                setTimeout(function () { clearInterval(check); reject(new Error('Turnstile timeout')); }, 12000);
                return;
            }
            var s = document.createElement('script');
            s.id = 'mlmzy-turnstile-script';
            s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            s.async = true;
            s.defer = true;
            s.onload = function () {
                if (window.turnstile) resolve(window.turnstile);
                else reject(new Error('Turnstile unavailable'));
            };
            s.onerror = function () { reject(new Error('Failed to load Turnstile')); };
            document.head.appendChild(s);
        });
    }

    function mountTurnstile(container, msgEl) {
        if (!container) return;
        state.turnstileToken = '';
        if (state.turnstileWidgetId !== null && window.turnstile) {
            try { window.turnstile.remove(state.turnstileWidgetId); } catch (e) {}
            state.turnstileWidgetId = null;
        }
        container.innerHTML = '<span class="mlmzy-auth-hint">正在加载人机验证…</span>';

        fetchConfig().then(function (cfg) {
            if (!cfg.turnstileSiteKey) {
                container.innerHTML = '<span class="mlmzy-auth-hint">人机验证站点密钥未配置（TURNSTILE_SITE_KEY）。</span>';
                return;
            }
            return ensureTurnstileScript().then(function (ts) {
                if (!modalEl || modalEl.hidden || (state.modalTab !== 'register' && state.modalTab !== 'reset')) return;
                container.innerHTML = '';
                var theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
                state.turnstileWidgetId = ts.render(container, {
                    sitekey: cfg.turnstileSiteKey,
                    theme: theme,
                    callback: function (token) {
                        state.turnstileToken = token || '';
                    },
                    'expired-callback': function () {
                        state.turnstileToken = '';
                    },
                    'error-callback': function () {
                        state.turnstileToken = '';
                        if (msgEl) showModalMsg(msgEl, false, '人机验证加载异常，请刷新重试。');
                    }
                });
            });
        }).catch(function () {
            container.innerHTML = '<span class="mlmzy-auth-hint">人机验证组件加载失败，请检查网络后重试。</span>';
        });
    }

    function resetTurnstile() {
        state.turnstileToken = '';
        if (state.turnstileWidgetId !== null && window.turnstile) {
            try { window.turnstile.reset(state.turnstileWidgetId); } catch (e) {}
        }
    }

    function showModalMsg(el, ok, text) {
        if (!el) return;
        if (!text) {
            el.hidden = true;
            el.textContent = '';
            return;
        }
        el.hidden = false;
        el.className = 'mlmzy-auth-msg ' + (ok ? 'is-ok' : 'is-err');
        el.textContent = text;
    }

    function createRememberPills(initialDays, onSelect) {
        var wrap = document.createElement('div');
        wrap.className = 'mlmzy-auth-remember-row';
        var selected = REMEMBER_OPTIONS.indexOf(initialDays) !== -1 ? initialDays : 30;
        REMEMBER_OPTIONS.forEach(function (d) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mlmzy-auth-day-pill';
            btn.setAttribute('aria-pressed', String(d === selected));
            btn.textContent = d + ' 天';
            btn.addEventListener('click', function () {
                selected = d;
                saveRememberPref(d);
                wrap.querySelectorAll('.mlmzy-auth-day-pill').forEach(function (p) {
                    p.setAttribute('aria-pressed', String(p === btn));
                });
                onSelect(d);
            });
            wrap.appendChild(btn);
        });
        return wrap;
    }

    function ensureModal() {
        if (modalEl) return modalEl;
        modalEl = document.createElement('div');
        modalEl.className = 'mlmzy-auth-modal';
        modalEl.id = 'mlmzyAuthModal';
        modalEl.hidden = true;

        var defaultDays = readRememberPref();

        modalEl.innerHTML =
            '<div class="mlmzy-auth-backdrop" data-auth-modal-close></div>' +
            '<section class="mlmzy-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="mlmzyAuthModalTitle">' +
                '<header class="mlmzy-auth-dialog-head">' +
                    '<div>' +
                        '<p class="mlmzy-auth-kicker">测试版账号系统</p>' +
                        '<h2 class="mlmzy-auth-title" id="mlmzyAuthModalTitle">账号登录</h2>' +
                    '</div>' +
                    '<button class="mlmzy-auth-close" type="button" aria-label="关闭窗口" data-auth-modal-close>×</button>' +
                '</header>' +
                '<div class="mlmzy-auth-tabs" role="tablist">' +
                    '<button class="mlmzy-auth-tab" type="button" role="tab" data-auth-tab="login" aria-selected="true">登录</button>' +
                    '<button class="mlmzy-auth-tab" type="button" role="tab" data-auth-tab="register" aria-selected="false">注册</button>' +
                '</div>' +
                '<form id="mlmzyLoginForm" novalidate>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyLoginId">用户名或邮箱</label>' +
                        '<input class="mlmzy-auth-input" id="mlmzyLoginId" type="text" autocomplete="username" placeholder="请输入用户名或注册邮箱" required />' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyLoginPass">密码</label>' +
                        '<div class="mlmzy-auth-pass-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyLoginPass" type="password" autocomplete="current-password" placeholder="请输入密码" required />' +
                            '<button class="mlmzy-auth-eye-btn" type="button" data-toggle-pass="mlmzyLoginPass" aria-label="显示密码" title="显示密码">' + EYE_OFF_SVG + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-sub-row">' +
                        '<button class="mlmzy-auth-link-btn" type="button" id="mlmzyGoResetBtn">忘记密码？</button>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<span class="mlmzy-auth-label">保持登录时长</span>' +
                        '<div id="mlmzyLoginDaysSlot"></div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-msg" id="mlmzyLoginMsg" role="status" aria-live="polite" hidden></div>' +
                    '<button class="mlmzy-auth-btn is-primary mlmzy-auth-submit" id="mlmzyLoginSubmit" type="submit">登录</button>' +
                '</form>' +
                '<form id="mlmzyResetForm" novalidate hidden>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyResetEmail">注册邮箱</label>' +
                        '<input class="mlmzy-auth-input" id="mlmzyResetEmail" type="email" autocomplete="email" placeholder="请输入注册时绑定的邮箱" required />' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<span class="mlmzy-auth-label">人机验证（发验证码前完成）</span>' +
                        '<div class="mlmzy-auth-turnstile-box" id="mlmzyResetTurnstile"></div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyResetCode">邮箱验证码</label>' +
                        '<div class="mlmzy-auth-input-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyResetCode" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="输入 6 位数字验证码" required />' +
                            '<button class="mlmzy-auth-inline-btn" id="mlmzySendResetCodeBtn" type="button">获取验证码</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyResetPass">新密码</label>' +
                        '<div class="mlmzy-auth-pass-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyResetPass" type="password" maxlength="20" autocomplete="new-password" placeholder="8～20 位，须含数字及字母或符号" required />' +
                            '<button class="mlmzy-auth-eye-btn" type="button" data-toggle-pass="mlmzyResetPass" aria-label="显示密码" title="显示密码">' + EYE_OFF_SVG + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyResetPass2">确认新密码</label>' +
                        '<div class="mlmzy-auth-pass-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyResetPass2" type="password" maxlength="20" autocomplete="new-password" placeholder="再次输入新密码" required />' +
                            '<button class="mlmzy-auth-eye-btn" type="button" data-toggle-pass="mlmzyResetPass2" aria-label="显示密码" title="显示密码">' + EYE_OFF_SVG + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<p class="mlmzy-auth-hint" style="margin-bottom:10px;">重置成功后，该账号所有已登录设备将自动退出登录。</p>' +
                    '<div class="mlmzy-auth-msg" id="mlmzyResetMsg" role="status" aria-live="polite" hidden></div>' +
                    '<button class="mlmzy-auth-btn is-primary mlmzy-auth-submit" id="mlmzyResetSubmit" type="submit">确认重置密码</button>' +
                    '<div class="mlmzy-auth-sub-row" style="margin-top:10px;margin-bottom:0;justify-content:center;">' +
                        '<button class="mlmzy-auth-link-btn" type="button" id="mlmzyBackToLoginBtn">返回登录</button>' +
                    '</div>' +
                '</form>' +
                '<form id="mlmzyRegisterForm" novalidate hidden>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyRegEmail">邮箱地址</label>' +
                        '<input class="mlmzy-auth-input" id="mlmzyRegEmail" type="email" autocomplete="email" placeholder="用于接收 6 位注册验证码" required />' +
                        '<p class="mlmzy-auth-hint" style="margin-top:6px;padding:8px 10px;border:1px dashed rgba(158,20,20,0.35);border-radius:6px;background:rgba(158,20,20,0.06);color:var(--red,#9e1414);line-height:1.6;">安全提醒：如果对网站的安全防护不放心，请尽量不要使用国内实名邮箱（如 QQ、163 邮箱），否则若极端情况下邮箱泄露，可能导致您的现实身份信息被不怀好意的人通过非法手段获取。</p>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<span class="mlmzy-auth-label">人机验证（发验证码前完成）</span>' +
                        '<div class="mlmzy-auth-turnstile-box" id="mlmzyRegTurnstile"></div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyRegCode">邮箱验证码</label>' +
                        '<div class="mlmzy-auth-input-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyRegCode" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="输入 6 位数字验证码" required />' +
                            '<button class="mlmzy-auth-inline-btn" id="mlmzySendCodeBtn" type="button">获取验证码</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyRegUser">用户名</label>' +
                        '<input class="mlmzy-auth-input" id="mlmzyRegUser" type="text" maxlength="16" autocomplete="username" placeholder="2～16 字，中文/字母/数字/下划线" required />' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyRegPass">设置密码</label>' +
                        '<div class="mlmzy-auth-pass-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyRegPass" type="password" maxlength="20" autocomplete="new-password" placeholder="8～20 位，须含数字及字母或符号" required />' +
                            '<button class="mlmzy-auth-eye-btn" type="button" data-toggle-pass="mlmzyRegPass" aria-label="显示密码" title="显示密码">' + EYE_OFF_SVG + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyRegPass2">确认密码</label>' +
                        '<div class="mlmzy-auth-pass-wrap">' +
                            '<input class="mlmzy-auth-input" id="mlmzyRegPass2" type="password" maxlength="20" autocomplete="new-password" placeholder="再次输入密码" required />' +
                            '<button class="mlmzy-auth-eye-btn" type="button" data-toggle-pass="mlmzyRegPass2" aria-label="显示密码" title="显示密码">' + EYE_OFF_SVG + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-field">' +
                        '<span class="mlmzy-auth-label">保持登录时长</span>' +
                        '<div id="mlmzyRegDaysSlot"></div>' +
                    '</div>' +
                    '<div class="mlmzy-auth-msg" id="mlmzyRegMsg" role="status" aria-live="polite" hidden></div>' +
                    '<button class="mlmzy-auth-btn is-primary mlmzy-auth-submit" id="mlmzyRegSubmit" type="submit">完成注册并登录</button>' +
                '</form>' +
                '<form id="mlmzyOAuthCompleteForm" novalidate hidden>' +
                    '<p class="mlmzy-oauth-ask-text" id="mlmzyOAuthCompleteDesc">第三方授权已通过，请设置您在本站的用户名以完成零邮箱注册（无需填写邮箱与密码）：</p>' +
                    '<div class="mlmzy-auth-field">' +
                        '<label class="mlmzy-auth-label" for="mlmzyOAuthUser">用户名</label>' +
                        '<input class="mlmzy-auth-input" id="mlmzyOAuthUser" type="text" maxlength="16" autocomplete="username" placeholder="2～16 字，中文/字母/数字/下划线" required />' +
                    '</div>' +
                    '<label class="mlmzy-auth-label" id="mlmzyOAuthAvWrap" style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:10px;" hidden>' +
                        '<input type="checkbox" id="mlmzyOAuthUseAv" checked /> 同时导入第三方头像（可随时更换）' +
                    '</label>' +
                    '<div class="mlmzy-auth-msg" id="mlmzyOAuthCompleteMsg" role="status" aria-live="polite" hidden></div>' +
                    '<button class="mlmzy-auth-btn is-primary mlmzy-auth-submit" id="mlmzyOAuthCompleteSubmit" type="submit">完成注册并登录</button>' +
                '</form>' +
                '<div class="mlmzy-oauth-sec" id="mlmzyOAuthSection" hidden>' +
                    '<p class="mlmzy-oauth-title">或使用第三方账号快捷登录 / 零邮箱注册</p>' +
                    '<div class="mlmzy-oauth-btns" id="mlmzyOAuthBtns"></div>' +
                    '<div class="mlmzy-oauth-ask" id="mlmzyOAuthAsk" hidden>' +
                        '<p class="mlmzy-oauth-ask-text" id="mlmzyOAuthAskText">即将前往第三方授权（本站不会获取或保存您的邮箱）。若是首次注册，是否允许使用对方返回的昵称与头像？</p>' +
                        '<div class="mlmzy-oauth-ask-actions">' +
                            '<button class="mlmzy-auth-btn is-primary" type="button" id="mlmzyOAuthGoYes">允许使用并继续</button>' +
                            '<button class="mlmzy-auth-btn" type="button" id="mlmzyOAuthGoNo">不使用，自填用户名</button>' +
                            '<button class="mlmzy-auth-btn" type="button" id="mlmzyOAuthGoCancel">取消</button>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<p class="mlmzy-auth-terms-foot">继续登录或注册即表示您已阅读并同意 <a href="#terms" data-terms-open>《使用条款与隐私说明》</a></p>' +
            '</section>';

        document.body.appendChild(modalEl);

        var loginDays = defaultDays;
        var regDays = defaultDays;
        modalEl.querySelector('#mlmzyLoginDaysSlot').appendChild(createRememberPills(loginDays, function (d) { loginDays = d; }));
        modalEl.querySelector('#mlmzyRegDaysSlot').appendChild(createRememberPills(regDays, function (d) { regDays = d; }));

        var pendingOAuthProvider = '';
        var oauthAskEl = modalEl.querySelector('#mlmzyOAuthAsk');
        var oauthBtnsEl = modalEl.querySelector('#mlmzyOAuthBtns');
        var oauthSecEl = modalEl.querySelector('#mlmzyOAuthSection');

        var OAUTH_META = [
            {
                id: 'microsoft',
                label: 'Microsoft',
                svg: '<svg viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#f25022"/><rect x="11" y="1" width="9" height="9" fill="#7fba00"/><rect x="1" y="11" width="9" height="9" fill="#00a4ef"/><rect x="11" y="11" width="9" height="9" fill="#ffb900"/></svg>'
            },
            {
                id: 'github',
                label: 'GitHub',
                svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.96 10.96 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>'
            },
            {
                id: 'google',
                label: 'Google',
                svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.28 14.3a7.21 7.21 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"/></svg>'
            }
        ];

        function startOAuthFlow(provider, mode, useProfile, returnTo) {
            var days = state.modalTab === 'register' ? regDays : loginDays;
            var target = returnTo || (window.location.pathname + window.location.search);
            var qs = '?provider=' + encodeURIComponent(provider) +
                '&mode=' + encodeURIComponent(mode || 'login') +
                '&useProfile=' + (useProfile ? '1' : '0') +
                '&rememberDays=' + encodeURIComponent(days) +
                '&returnTo=' + encodeURIComponent(target);
            window.location.href = '/api/auth/oauth/start' + qs;
        }

        function renderOAuthButtons() {
            fetchConfig().then(function (cfg) {
                var enabled = (cfg && cfg.oauthProviders) || {};
                oauthBtnsEl.innerHTML = '';
                var count = 0;
                OAUTH_META.forEach(function (item) {
                    if (!enabled[item.id]) return;
                    count += 1;
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'mlmzy-oauth-btn';
                    btn.innerHTML = item.svg + '<span>' + item.label + '</span>';
                    btn.addEventListener('click', function () {
                        pendingOAuthProvider = item.id;
                        var askText = modalEl.querySelector('#mlmzyOAuthAskText');
                        if (askText) {
                            askText.textContent = '即将前往 ' + item.label + ' 授权（本站不会获取或保存您的邮箱）。若为首次注册，是否允许使用对方返回的昵称与头像？';
                        }
                        oauthAskEl.hidden = false;
                    });
                    oauthBtnsEl.appendChild(btn);
                });
                oauthSecEl.hidden = count === 0 || state.modalTab === 'reset' || state.modalTab === 'oauth_complete';
            });
        }

        modalEl.querySelector('#mlmzyOAuthGoYes').addEventListener('click', function () {
            if (pendingOAuthProvider) startOAuthFlow(pendingOAuthProvider, 'login', true);
        });
        modalEl.querySelector('#mlmzyOAuthGoNo').addEventListener('click', function () {
            if (pendingOAuthProvider) startOAuthFlow(pendingOAuthProvider, 'login', false);
        });
        modalEl.querySelector('#mlmzyOAuthGoCancel').addEventListener('click', function () {
            pendingOAuthProvider = '';
            oauthAskEl.hidden = true;
        });

        var oauthCompleteForm = modalEl.querySelector('#mlmzyOAuthCompleteForm');
        var oauthCompleteMsg = modalEl.querySelector('#mlmzyOAuthCompleteMsg');
        var oauthCompleteSubmit = modalEl.querySelector('#mlmzyOAuthCompleteSubmit');
        oauthCompleteForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var usernameRaw = modalEl.querySelector('#mlmzyOAuthUser').value || '';
            if (/\s/.test(usernameRaw)) {
                showModalMsg(oauthCompleteMsg, false, '用户名不能包含空格。');
                return;
            }
            var username = usernameRaw;
            var avWrap = modalEl.querySelector('#mlmzyOAuthAvWrap');
            var useAv = !avWrap.hidden && Boolean(modalEl.querySelector('#mlmzyOAuthUseAv').checked);
            if (!username) {
                showModalMsg(oauthCompleteMsg, false, '请输入用户名。');
                return;
            }
            oauthCompleteSubmit.disabled = true;
            oauthCompleteSubmit.textContent = '正在完成注册…';
            showModalMsg(oauthCompleteMsg, false, '');
            apiJson('POST', '/api/auth/oauth/complete', {
                username: username,
                useAvatar: useAv
            }).then(function (res) {
                if (!res.ok || !res.data || !res.data.ok) {
                    showModalMsg(oauthCompleteMsg, false, (res.data && res.data.error) || '完成注册失败，请检查用户名。');
                    return;
                }
                setUser(res.data.user, true);
                showModalMsg(oauthCompleteMsg, true, '注册成功，已自动登录！');
                setTimeout(function () { closeModal(); }, 550);
            }).catch(function () {
                showModalMsg(oauthCompleteMsg, false, '网络异常，请稍后重试。');
            }).finally(function () {
                oauthCompleteSubmit.disabled = false;
                oauthCompleteSubmit.textContent = '完成注册并登录';
            });
        });

        modalEl._renderOAuthButtons = renderOAuthButtons;
        modalEl._startOAuthFlow = startOAuthFlow;

        modalEl.querySelectorAll('[data-auth-modal-close]').forEach(function (el) {
            el.addEventListener('click', closeModal);
        });

        modalEl.querySelectorAll('[data-toggle-pass]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var target = document.getElementById(btn.getAttribute('data-toggle-pass'));
                if (!target) return;
                var show = target.type === 'password';
                target.type = show ? 'text' : 'password';
                btn.innerHTML = show ? EYE_OPEN_SVG : EYE_OFF_SVG;
                var tip = show ? '隐藏密码' : '显示密码';
                btn.setAttribute('aria-label', tip);
                btn.title = tip;
            });
        });

        modalEl.querySelectorAll('[data-auth-tab]').forEach(function (tabBtn) {
            tabBtn.addEventListener('click', function () {
                switchModalTab(tabBtn.getAttribute('data-auth-tab'));
            });
        });

        modalEl.querySelector('#mlmzyGoResetBtn').addEventListener('click', function () {
            switchModalTab('reset');
        });

        modalEl.querySelector('#mlmzyBackToLoginBtn').addEventListener('click', function () {
            switchModalTab('login');
        });

        // 忘记密码：发送验证码
        var sendResetBtn = modalEl.querySelector('#mlmzySendResetCodeBtn');
        var resetMsg = modalEl.querySelector('#mlmzyResetMsg');
        sendResetBtn.addEventListener('click', function () {
            if (state.resetCooldownSec > 0) return;
            var email = (modalEl.querySelector('#mlmzyResetEmail').value || '').trim();
            if (!email) { showModalMsg(resetMsg, false, '请先输入注册邮箱。'); return; }
            if (!state.turnstileToken) { showModalMsg(resetMsg, false, '请先完成上方人机验证后再获取验证码。'); return; }
            sendResetBtn.disabled = true;
            sendResetBtn.textContent = '发送中…';
            showModalMsg(resetMsg, false, '');

            apiJson('POST', '/api/auth/send-code', {
                email: email,
                purpose: 'reset_password',
                turnstileToken: state.turnstileToken
            }).then(function (res) {
                resetTurnstile();
                if (!res.ok || !res.data || !res.data.ok) {
                    var retry = res.data && res.data.retryAfter ? Number(res.data.retryAfter) : 0;
                    showModalMsg(resetMsg, false, (res.data && res.data.error) || '发送验证码失败，请稍后重试。');
                    if (retry > 0) startResetCooldown(sendResetBtn, retry);
                    else { sendResetBtn.disabled = false; sendResetBtn.textContent = '获取验证码'; }
                    return;
                }
                showModalMsg(resetMsg, true, res.data.message || '验证码已发送，请查收邮箱。');
                startResetCooldown(sendResetBtn, Number(res.data.cooldown || 60));
            }).catch(function () {
                resetTurnstile();
                showModalMsg(resetMsg, false, '网络异常，无法连接验证码服务。');
                sendResetBtn.disabled = false;
                sendResetBtn.textContent = '获取验证码';
            });
        });

        // 忘记密码：提交重置
        var resetForm = modalEl.querySelector('#mlmzyResetForm');
        var resetSubmit = modalEl.querySelector('#mlmzyResetSubmit');
        resetForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var email = (modalEl.querySelector('#mlmzyResetEmail').value || '').trim();
            var code = (modalEl.querySelector('#mlmzyResetCode').value || '').trim();
            var newPassword = modalEl.querySelector('#mlmzyResetPass').value || '';
            var newPassword2 = modalEl.querySelector('#mlmzyResetPass2').value || '';

            if (!email) { showModalMsg(resetMsg, false, '请输入注册邮箱。'); return; }
            if (!/^\d{6}$/.test(code)) { showModalMsg(resetMsg, false, '请输入 6 位数字邮箱验证码。'); return; }
            if (newPassword !== newPassword2) { showModalMsg(resetMsg, false, '两次输入的新密码不一致。'); return; }

            resetSubmit.disabled = true;
            resetSubmit.textContent = '正在重置…';
            showModalMsg(resetMsg, false, '');

            apiJson('POST', '/api/auth/reset-password', {
                email: email,
                code: code,
                newPassword: newPassword
            }).then(function (res) {
                if (!res.ok || !res.data || !res.data.ok) {
                    showModalMsg(resetMsg, false, (res.data && res.data.error) || '重置密码失败。');
                    return;
                }
                setUser(null, true);
                modalEl.querySelector('#mlmzyLoginId').value = email;
                modalEl.querySelector('#mlmzyLoginPass').value = '';
                modalEl.querySelector('#mlmzyResetCode').value = '';
                modalEl.querySelector('#mlmzyResetPass').value = '';
                modalEl.querySelector('#mlmzyResetPass2').value = '';
                switchModalTab('login');
                showModalMsg(modalEl.querySelector('#mlmzyLoginMsg'), true, res.data.message || '密码已重置，请使用新密码登录。');
            }).catch(function () {
                showModalMsg(resetMsg, false, '网络异常，请稍后重试。');
            }).finally(function () {
                resetSubmit.disabled = false;
                resetSubmit.textContent = '确认重置密码';
            });
        });

        // 发送验证码按钮
        var sendBtn = modalEl.querySelector('#mlmzySendCodeBtn');
        var regMsg = modalEl.querySelector('#mlmzyRegMsg');
        sendBtn.addEventListener('click', function () {
            if (state.cooldownSec > 0) return;
            var email = (modalEl.querySelector('#mlmzyRegEmail').value || '').trim();
            if (!email) {
                showModalMsg(regMsg, false, '请先输入邮箱地址。');
                return;
            }
            if (!state.turnstileToken) {
                showModalMsg(regMsg, false, '请先完成上方人机验证后再获取验证码。');
                return;
            }
            sendBtn.disabled = true;
            sendBtn.textContent = '发送中…';
            showModalMsg(regMsg, false, '');

            apiJson('POST', '/api/auth/send-code', {
                email: email,
                turnstileToken: state.turnstileToken
            }).then(function (res) {
                resetTurnstile();
                if (!res.ok || !res.data || !res.data.ok) {
                    var retry = res.data && res.data.retryAfter ? Number(res.data.retryAfter) : 0;
                    showModalMsg(regMsg, false, (res.data && res.data.error) || '发送验证码失败，请稍后重试。');
                    if (retry > 0) {
                        startCooldown(sendBtn, retry);
                    } else {
                        sendBtn.disabled = false;
                        sendBtn.textContent = '获取验证码';
                    }
                    return;
                }
                showModalMsg(regMsg, true, res.data.message || '验证码已发送，请查收邮箱。');
                startCooldown(sendBtn, Number(res.data.cooldown || 60));
            }).catch(function () {
                resetTurnstile();
                showModalMsg(regMsg, false, '网络异常，无法连接验证码服务。');
                sendBtn.disabled = false;
                sendBtn.textContent = '获取验证码';
            });
        });

        // 登录提交
        var loginForm = modalEl.querySelector('#mlmzyLoginForm');
        var loginMsg = modalEl.querySelector('#mlmzyLoginMsg');
        var loginSubmit = modalEl.querySelector('#mlmzyLoginSubmit');
        loginForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var identifier = (modalEl.querySelector('#mlmzyLoginId').value || '').trim();
            var password = modalEl.querySelector('#mlmzyLoginPass').value || '';
            if (!identifier || !password) {
                showModalMsg(loginMsg, false, '请输入用户名（或邮箱）和密码。');
                return;
            }
            loginSubmit.disabled = true;
            loginSubmit.textContent = '登录中…';
            showModalMsg(loginMsg, false, '');

            apiJson('POST', '/api/auth/login', {
                identifier: identifier,
                password: password,
                rememberDays: loginDays
            }).then(function (res) {
                if (!res.ok || !res.data || !res.data.ok) {
                    showModalMsg(loginMsg, false, (res.data && res.data.error) || '登录失败，请重试。');
                    return;
                }
                setUser(res.data.user, true);
                showModalMsg(loginMsg, true, res.data.message || '登录成功！');
                setTimeout(function () { closeModal(); }, 650);
            }).catch(function () {
                showModalMsg(loginMsg, false, '网络异常，请稍后重试。');
            }).finally(function () {
                loginSubmit.disabled = false;
                loginSubmit.textContent = '登录';
            });
        });

        // 注册提交
        var regForm = modalEl.querySelector('#mlmzyRegisterForm');
        var regSubmit = modalEl.querySelector('#mlmzyRegSubmit');
        regForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var email = (modalEl.querySelector('#mlmzyRegEmail').value || '').trim();
            var code = (modalEl.querySelector('#mlmzyRegCode').value || '').trim();
            var usernameRaw = modalEl.querySelector('#mlmzyRegUser').value || '';
            var password = modalEl.querySelector('#mlmzyRegPass').value || '';
            var password2 = modalEl.querySelector('#mlmzyRegPass2').value || '';

            if (!email) { showModalMsg(regMsg, false, '请输入邮箱地址。'); return; }
            if (!/^\d{6}$/.test(code)) { showModalMsg(regMsg, false, '请输入 6 位数字邮箱验证码。'); return; }
            if (/\s/.test(usernameRaw)) { showModalMsg(regMsg, false, '用户名不能包含空格。'); return; }
            var username = usernameRaw;
            if (!username) { showModalMsg(regMsg, false, '请输入用户名。'); return; }
            if (password !== password2) { showModalMsg(regMsg, false, '两次输入的密码不一致，请核对。'); return; }

            regSubmit.disabled = true;
            regSubmit.textContent = '正在注册…';
            showModalMsg(regMsg, false, '');

            apiJson('POST', '/api/auth/register', {
                email: email,
                code: code,
                username: username,
                password: password,
                rememberDays: regDays
            }).then(function (res) {
                if (!res.ok || !res.data || !res.data.ok) {
                    showModalMsg(regMsg, false, (res.data && res.data.error) || '注册失败，请检查填写内容。');
                    return;
                }
                setUser(res.data.user, true);
                showModalMsg(regMsg, true, '注册成功，已自动登录！');
                setTimeout(function () { closeModal(); }, 550);
            }).catch(function () {
                showModalMsg(regMsg, false, '网络异常，请稍后重试。');
            }).finally(function () {
                regSubmit.disabled = false;
                regSubmit.textContent = '完成注册并登录';
            });
        });

        if (window.SiteI18n && typeof window.SiteI18n.translateSubtree === 'function') {
            window.SiteI18n.translateSubtree(modalEl);
        }

        return modalEl;
    }

    function startCooldown(btn, seconds) {
        if (state.cooldownTimer) clearInterval(state.cooldownTimer);
        state.cooldownSec = Math.max(1, Math.floor(seconds));
        btn.disabled = true;
        btn.textContent = state.cooldownSec + ' 秒后重试';
        state.cooldownTimer = setInterval(function () {
            state.cooldownSec -= 1;
            if (state.cooldownSec <= 0) {
                clearInterval(state.cooldownTimer);
                state.cooldownTimer = 0;
                state.cooldownSec = 0;
                btn.disabled = false;
                btn.textContent = '获取验证码';
            } else {
                btn.textContent = state.cooldownSec + ' 秒后重试';
            }
        }, 1000);
    }

    function startResetCooldown(btn, seconds) {
        if (state.resetCooldownTimer) clearInterval(state.resetCooldownTimer);
        state.resetCooldownSec = Math.max(1, Math.floor(seconds));
        btn.disabled = true;
        btn.textContent = state.resetCooldownSec + ' 秒后重试';
        state.resetCooldownTimer = setInterval(function () {
            state.resetCooldownSec -= 1;
            if (state.resetCooldownSec <= 0) {
                clearInterval(state.resetCooldownTimer);
                state.resetCooldownTimer = 0;
                state.resetCooldownSec = 0;
                btn.disabled = false;
                btn.textContent = '获取验证码';
            } else {
                btn.textContent = state.resetCooldownSec + ' 秒后重试';
            }
        }, 1000);
    }

    function switchModalTab(tab) {
        if (!modalEl) return;
        state.modalTab = tab === 'register'
            ? 'register'
            : (tab === 'reset' ? 'reset' : (tab === 'oauth_complete' ? 'oauth_complete' : 'login'));
        var isReg = state.modalTab === 'register';
        var isReset = state.modalTab === 'reset';
        var isOAuthComplete = state.modalTab === 'oauth_complete';
        modalEl.querySelector('#mlmzyAuthModalTitle').textContent = isOAuthComplete
            ? '完成第三方注册'
            : (isReset ? '重置登录密码' : (isReg ? '注册新账号' : '账号登录'));
        modalEl.querySelector('.mlmzy-auth-tabs').hidden = isOAuthComplete;
        modalEl.querySelector('#mlmzyLoginForm').hidden = isReg || isReset || isOAuthComplete;
        modalEl.querySelector('#mlmzyRegisterForm').hidden = !isReg;
        modalEl.querySelector('#mlmzyResetForm').hidden = !isReset;
        modalEl.querySelector('#mlmzyOAuthCompleteForm').hidden = !isOAuthComplete;
        var oauthAsk = modalEl.querySelector('#mlmzyOAuthAsk');
        if (oauthAsk) oauthAsk.hidden = true;
        if (typeof modalEl._renderOAuthButtons === 'function') modalEl._renderOAuthButtons();
        modalEl.querySelectorAll('[data-auth-tab]').forEach(function (b) {
            b.setAttribute('aria-selected', String(b.getAttribute('data-auth-tab') === state.modalTab));
        });
        showModalMsg(modalEl.querySelector('#mlmzyLoginMsg'), false, '');
        showModalMsg(modalEl.querySelector('#mlmzyRegMsg'), false, '');
        showModalMsg(modalEl.querySelector('#mlmzyResetMsg'), false, '');
        showModalMsg(modalEl.querySelector('#mlmzyOAuthCompleteMsg'), false, '');
        if (isReg) {
            mountTurnstile(modalEl.querySelector('#mlmzyRegTurnstile'), modalEl.querySelector('#mlmzyRegMsg'));
        } else if (isReset) {
            mountTurnstile(modalEl.querySelector('#mlmzyResetTurnstile'), modalEl.querySelector('#mlmzyResetMsg'));
        } else if (state.turnstileWidgetId !== null && window.turnstile) {
            try { window.turnstile.remove(state.turnstileWidgetId); } catch (e) {}
            state.turnstileWidgetId = null;
            state.turnstileToken = '';
        }
    }

    var authModalLastFocus = null;

    function openModal(tab) {
        closePopover();
        ensureModal();
        authModalLastFocus = document.activeElement;
        modalEl.hidden = false;
        document.documentElement.classList.add('mlmzy-auth-modal-open');
        if (window.MlmzyModalLock) window.MlmzyModalLock.lock('auth', modalEl);
        switchModalTab(tab || 'login');
        var closeBtn = modalEl.querySelector('.mlmzy-auth-close');
        if (closeBtn) closeBtn.focus({ preventScroll: true });
    }

    function closeModal() {
        if (!modalEl || modalEl.hidden) return;
        modalEl.hidden = true;
        document.documentElement.classList.remove('mlmzy-auth-modal-open');
        if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('auth');
        if (state.turnstileWidgetId !== null && window.turnstile) {
            try { window.turnstile.remove(state.turnstileWidgetId); } catch (e) {}
            state.turnstileWidgetId = null;
            state.turnstileToken = '';
        }
        if (authModalLastFocus && document.contains(authModalLastFocus) && typeof authModalLastFocus.focus === 'function') {
            authModalLastFocus.focus({ preventScroll: true });
        }
        authModalLastFocus = null;
    }

    // ===== 128×128 WebP 居中正方形头像压缩工具 =====
    function compressAvatarTo128Webp(file) {
        return new Promise(function (resolve, reject) {
            var isImageMime = file && file.type && file.type.indexOf('image/') === 0;
            var isImageExt = file && !file.type && /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '');
            if (!file || (!isImageMime && !isImageExt)) {
                reject(new Error('请选择图片文件（JPG / PNG / WebP 等）。'));
                return;
            }
            if (file.size > 15 * 1024 * 1024) {
                reject(new Error('原图不能超过 15 MB。'));
                return;
            }
            var objUrl = URL.createObjectURL(file);
            var img = new Image();
            img.onload = function () {
                try {
                    var w = img.naturalWidth || img.width;
                    var h = img.naturalHeight || img.height;
                    if (!w || !h) throw new Error('无法读取图片尺寸。');
                    var side = Math.min(w, h);
                    var sx = Math.floor((w - side) / 2);
                    var sy = Math.floor((h - side) / 2);

                    var canvas = document.createElement('canvas');
                    canvas.width = 128;
                    canvas.height = 128;
                    var ctx = canvas.getContext('2d');
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, sx, sy, side, side, 0, 0, 128, 128);

                    var tryEncode = function (mime, quality, fallback) {
                        canvas.toBlob(function (blob) {
                            if (!blob) {
                                if (fallback) fallback();
                                else reject(new Error('头像压缩失败，请更换图片或浏览器重试。'));
                                return;
                            }
                            if (blob.size > 58000 && quality > 0.55) {
                                tryEncode(mime, quality - 0.14, fallback);
                                return;
                            }
                            var previewUrl = URL.createObjectURL(blob);
                            resolve({
                                blob: blob,
                                previewUrl: previewUrl,
                                sizeBytes: blob.size,
                                width: 128,
                                height: 128,
                                mime: blob.type || mime
                            });
                        }, mime, quality);
                    };

                    tryEncode('image/webp', 0.86, function () {
                        tryEncode('image/jpeg', 0.84, null);
                    });
                } catch (err) {
                    reject(err);
                } finally {
                    URL.revokeObjectURL(objUrl);
                }
            };
            img.onerror = function () {
                URL.revokeObjectURL(objUrl);
                reject(new Error('图片解析失败，请确认文件未损坏。'));
            };
            img.src = objUrl;
        });
    }

    function uploadAvatarBlob(blob) {
        return fetch('/api/auth/avatar', {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Content-Type': blob.type || 'image/webp' },
            body: blob
        }).then(function (res) {
            return res.json().then(function (data) {
                if (!res.ok || !data || !data.ok) {
                    throw new Error((data && data.error) || '上传头像失败。');
                }
                setUser(data.user, true);
                return data.user;
            });
        });
    }

    function deleteAvatar() {
        return apiJson('DELETE', '/api/auth/avatar').then(function (res) {
            if (!res.ok || !res.data || !res.data.ok) {
                throw new Error((res.data && res.data.error) || '恢复默认头像失败。');
            }
            setUser(res.data.user, true);
            return res.data.user;
        });
    }

    // 全局点击外部与 ESC 关闭
    document.addEventListener('click', function (e) {
        if (!state.popoverOpen || !popoverEl) return;
        if (popoverEl.contains(e.target)) return;
        if (e.target.closest && e.target.closest('[data-auth-trigger]')) return;
        closePopover();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            if (modalEl && !modalEl.hidden) closeModal();
            else if (state.popoverOpen) closePopover();
        }
    });

    window.addEventListener('scroll', function () {
        if (state.popoverOpen) closePopover();
    }, { passive: true });

    window.addEventListener('resize', function () {
        if (state.popoverOpen) closePopover();
    });

    window.addEventListener('storage', function (e) {
        if (e.key === CACHE_KEY) {
            var cached = readCache();
            setUser(cached ? cached.user : null, false);
        }
    });

    // 初始化
    injectStylesheet();
    var initCache = readCache();
    if (initCache) {
        state.user = initCache.user || null;
        state.loaded = true;
    }

    if (!syncTopBarButtons() && typeof window.MutationObserver === 'function') {
        var obs = new window.MutationObserver(function () {
            if (syncTopBarButtons()) obs.disconnect();
        });
        obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }

    refresh(false);

    var SYNC_PREFS_KEY = 'mlmzy-cloud-sync-prefs-v1';
    var DEFAULT_SYNC_PREFS = { collections: true, aiChats: true, history: true, aiConfig: false };

    function getSyncPrefs() {
        try {
            var raw = window.localStorage.getItem(SYNC_PREFS_KEY);
            if (!raw) return Object.assign({}, DEFAULT_SYNC_PREFS);
            var p = JSON.parse(raw);
            return {
                collections: p && p.collections !== false,
                aiChats: p && p.aiChats !== false,
                history: p && p.history !== false,
                aiConfig: Boolean(p && p.aiConfig === true)
            };
        } catch (e) {
            return Object.assign({}, DEFAULT_SYNC_PREFS);
        }
    }

    function saveLocalSyncPrefs(next) {
        var clean = {
            collections: next && next.collections !== false,
            aiChats: next && next.aiChats !== false,
            history: next && next.history !== false,
            aiConfig: Boolean(next && next.aiConfig === true)
        };
        try { window.localStorage.setItem(SYNC_PREFS_KEY, JSON.stringify(clean)); } catch (e) {}
        return clean;
    }

    var historyDirty = false;
    var HISTORY_BATCH_INTERVAL_MS = 60 * 1000; // 每 60 秒检测一次，有变更才批量上传 D1，减少额度消耗

    function readLocalAiConfigForCloud() {
        try {
            var cfgRaw = window.localStorage.getItem('mlmzy-ai-config-v1');
            var uiRaw = window.localStorage.getItem('mlmzy-ai-ui-v1');
            return {
                cfg: cfgRaw ? JSON.parse(cfgRaw) : null,
                ui: uiRaw ? JSON.parse(uiRaw) : null
            };
        } catch (e) {
            return null;
        }
    }

    function buildSyncPayload(overridePrefs) {
        var prefs = overridePrefs ? saveLocalSyncPrefs(overridePrefs) : getSyncPrefs();
        var body = { prefs: prefs };
        if (prefs.history && window.MlmzyHistory && typeof window.MlmzyHistory.list === 'function') {
            body.history = window.MlmzyHistory.list().slice(0, 50);
        }
        if (prefs.aiConfig) {
            var aiCfg = readLocalAiConfigForCloud();
            if (aiCfg && (aiCfg.cfg || aiCfg.ui)) body.aiConfig = aiCfg;
        }
        return body;
    }

    function pushSyncState(overridePrefs, opts) {
        if (!state.user) return Promise.resolve({ ok: false });
        var body = buildSyncPayload(overridePrefs);
        historyDirty = false;
        if (opts && opts.keepalive) {
            try {
                fetch('/api/auth/sync-state', {
                    method: 'PUT',
                    credentials: 'same-origin',
                    keepalive: true,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                }).catch(function () {});
            } catch (e) {}
            return Promise.resolve({ ok: true });
        }
        return apiJson('PUT', '/api/auth/sync-state', body);
    }

    function flushHistoryIfDirty(useKeepalive) {
        if (!historyDirty || !state.user || !getSyncPrefs().history) return;
        pushSyncState(null, { keepalive: Boolean(useKeepalive) });
    }

    function pullSyncState() {
        if (!state.user) return Promise.resolve(null);
        return apiJson('GET', '/api/auth/sync-state').then(function (res) {
            if (!res.ok || !res.data || !res.data.ok) return null;
            var prefs = saveLocalSyncPrefs(res.data.prefs || DEFAULT_SYNC_PREFS);
            if (prefs.history && Array.isArray(res.data.history) && res.data.history.length && window.MlmzyHistory) {
                window.MlmzyHistory.merge(res.data.history, true);
            }
            return res.data;
        }).catch(function () { return null; });
    }

    function importCloudAiConfig() {
        if (!state.user) return Promise.resolve({ ok: false, error: '请先登录。' });
        return pullSyncState().then(function (data) {
            if (!data || !data.aiConfig || (!data.aiConfig.cfg && !data.aiConfig.ui)) {
                return { ok: false, error: '云端暂未保存 AI 设置与密钥，请先在原设备开启「AI 设置与 API Key 云同步」并保存。' };
            }
            try {
                if (data.aiConfig.cfg) {
                    window.localStorage.setItem('mlmzy-ai-config-v1', JSON.stringify(data.aiConfig.cfg));
                }
                if (data.aiConfig.ui) {
                    window.localStorage.setItem('mlmzy-ai-ui-v1', JSON.stringify(data.aiConfig.ui));
                }
                return { ok: true };
            } catch (e) {
                return { ok: false, error: '写入本机浏览器存储失败。' };
            }
        });
    }

    window.addEventListener('mlmzy:history-change', function (ev) {
        if (ev && ev.detail && ev.detail.silentCloud) return;
        if (!state.user || !getSyncPrefs().history) return;
        // 仅标记本地有变更，由 60 秒定时器或切页/关闭时统一批量上传 D1，不每次点击都写库
        historyDirty = true;
    });

    window.setInterval(function () {
        flushHistoryIfDirty(false);
    }, HISTORY_BATCH_INTERVAL_MS);

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') flushHistoryIfDirty(true);
    });

    window.addEventListener('pagehide', function () {
        flushHistoryIfDirty(true);
    });

    function showOAuthToast(ok, text) {
        if (!text || !document.body) return;
        var el = document.getElementById('mlmzyOAuthToast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'mlmzyOAuthToast';
            el.setAttribute('role', 'status');
            el.style.cssText = 'position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:2147483000;max-width:min(92vw,420px);padding:11px 18px;border-radius:8px;font-size:15px;font-weight:600;box-shadow:0 8px 28px rgba(0,0,0,.18);line-height:1.5;text-align:center;';
            document.body.appendChild(el);
        }
        el.style.background = ok ? '#1e7a43' : '#9e1414';
        el.style.color = '#fffaf2';
        el.textContent = text;
        el.hidden = false;
        window.clearTimeout(el._t);
        el._t = window.setTimeout(function () { el.hidden = true; }, 4200);
    }

    function handleOAuthReturnParams() {
        try {
            var sp = new URLSearchParams(window.location.search || '');
            var oauthOk = sp.get('oauth_ok');
            var oauthErr = sp.get('oauth_err');
            var oauthComplete = sp.get('oauth_complete');
            if (!oauthOk && !oauthErr && !oauthComplete) return;

            sp.delete('oauth_ok');
            sp.delete('oauth_err');
            sp.delete('oauth_complete');
            var cleanSearch = sp.toString();
            var cleanUrl = window.location.pathname + (cleanSearch ? '?' + cleanSearch : '') + window.location.hash;
            if (window.history && typeof window.history.replaceState === 'function') {
                window.history.replaceState(null, '', cleanUrl);
            }

            var run = function () {
                if (oauthOk) {
                    refresh(true);
                    var okText = oauthOk === 'registered'
                        ? '第三方零邮箱注册并登录成功！'
                        : (oauthOk.indexOf('bound_') === 0 ? '第三方账号绑定成功！' : '第三方账号登录成功！');
                    showOAuthToast(true, okText);
                } else if (oauthErr) {
                    showOAuthToast(false, oauthErr);
                    if (!state.user) {
                        openModal('login');
                        showModalMsg(modalEl.querySelector('#mlmzyLoginMsg'), false, oauthErr);
                    }
                } else if (oauthComplete === '1') {
                    apiJson('GET', '/api/auth/oauth/complete').then(function (res) {
                        if (!res.ok || !res.data || !res.data.ok) {
                            var errMsg = (res.data && res.data.error) || '注册会话已过期，请重新点击第三方登录。';
                            showOAuthToast(false, errMsg);
                            openModal('login');
                            showModalMsg(modalEl.querySelector('#mlmzyLoginMsg'), false, errMsg);
                            return;
                        }
                        openModal('oauth_complete');
                        var userInp = modalEl.querySelector('#mlmzyOAuthUser');
                        var avWrap = modalEl.querySelector('#mlmzyOAuthAvWrap');
                        var descEl = modalEl.querySelector('#mlmzyOAuthCompleteDesc');
                        if (descEl) {
                            descEl.textContent = (res.data.providerLabel || '第三方') + ' 授权已通过，请设置您在本站的用户名以完成零邮箱注册（无需填写邮箱与密码）：';
                        }
                        if (userInp) {
                            userInp.value = res.data.suggestedName || '';
                            userInp.focus();
                        }
                        if (avWrap) {
                            avWrap.hidden = !res.data.hasRemoteAvatar;
                        }
                    }).catch(function () {
                        showOAuthToast(false, '网络异常，无法读取第三方注册状态，请重试。');
                    });
                }
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', function () { window.setTimeout(run, 80); });
            } else {
                window.setTimeout(run, 80);
            }
        } catch (e) {}
    }

    function startOAuthBind(provider, returnTo) {
        var qs = '?provider=' + encodeURIComponent(provider) +
            '&mode=bind&useProfile=0&returnTo=' + encodeURIComponent(returnTo || '/account/');
        window.location.href = '/api/auth/oauth/start' + qs;
    }

    function unbindOAuth(provider) {
        return apiJson('POST', '/api/auth/oauth/unbind', { provider: provider }).then(function (res) {
            if (res.ok && res.data && res.data.ok && res.data.user) {
                setUser(res.data.user, true);
            }
            return res;
        });
    }

    handleOAuthReturnParams();

    window.MlmzyAuth = {
        getUser: function () { return state.user; },
        getSyncPrefs: getSyncPrefs,
        setSyncPrefs: function (next) { return pushSyncState(next); },
        pullSyncState: pullSyncState,
        pushSyncState: pushSyncState,
        importCloudAiConfig: importCloudAiConfig,
        startOAuthBind: startOAuthBind,
        unbindOAuth: unbindOAuth,
        isLoaded: function () { return state.loaded; },
        refresh: refresh,
        setUser: setUser,
        apiJson: apiJson,
        fetchConfig: fetchConfig,
        ensureTurnstileScript: ensureTurnstileScript,
        eyeOpenSvg: EYE_OPEN_SVG,
        eyeOffSvg: EYE_OFF_SVG,
        openModal: openModal,
        closeModal: closeModal,
        logout: logout,
        confirmLogout: confirmLogout,
        renderAvatarInto: renderAvatarInto,
        compressAvatarTo128Webp: compressAvatarTo128Webp,
        uploadAvatarBlob: uploadAvatarBlob,
        deleteAvatar: deleteAvatar,
        onChange: function (fn) {
            if (typeof fn === 'function') state.listeners.push(fn);
        }
    };
})();
