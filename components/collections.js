/* =====================================================================
   Beta 收藏功能核心模块（离线可用 + 登录后云同步 + 冲突自主选择）
   支持收藏类型：article（文章）、book（文库书籍）、quote（箴言）
   ===================================================================== */
(function () {
    'use strict';

    if (window.MlmzyCollections) return;

    var STORAGE_KEY = 'mlmzy_collections_v1';
    var MAX_ITEMS = 300;
    var ALLOWED_TYPES = { article: true, book: true, quote: true };
    var TYPE_LABELS = { article: '文章', book: '文库书籍', quote: '箴言' };

    var STAR_SVG =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polygon points="12 2.6 14.9 8.5 21.4 9.4 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.4 9.1 8.5 12 2.6"></polygon>' +
        '</svg>';

    var state = {
        items: [],
        listeners: [],
        pushTimer: 0,
        syncedUid: 0,
        pendingConflict: false,
        syncing: false,
        lastSyncOk: true,
        lastSyncNote: ''
    };

    var conflictModalEl = null;

    function injectStylesheet() {
        if (document.getElementById('mlmzy-collections-css')) return;
        var link = document.createElement('link');
        link.id = 'mlmzy-collections-css';
        link.rel = 'stylesheet';
        link.href = '/components/collections.css?v=2';
        (document.head || document.documentElement).appendChild(link);
    }

    function cleanStr(v, max) {
        return String(v == null ? '' : v).trim().slice(0, max);
    }

    function makeId(type, a, b) {
        var t = cleanStr(type, 16);
        var p1 = cleanStr(a, 140).replace(/\s+/g, ' ');
        var p2 = cleanStr(b, 140).replace(/\s+/g, ' ');
        return p2 ? (t + '::' + p1 + '::' + p2) : (t + '::' + p1);
    }

    function normalizeItem(raw) {
        if (!raw || typeof raw !== 'object') return null;
        var type = cleanStr(raw.type, 16);
        if (!ALLOWED_TYPES[type]) return null;
        var title = cleanStr(raw.title, 360);
        var id = cleanStr(raw.id, 240);
        if (!id && title) id = makeId(type, raw.meta || raw.source || '', title);
        if (!id || !title) return null;
        var url = cleanStr(raw.url, 400);
        if (url && url.charAt(0) !== '/') url = '';
        var ts = Number(raw.createdAt);
        return {
            id: id,
            type: type,
            title: title,
            url: url,
            author: cleanStr(raw.author, 120),
            meta: cleanStr(raw.meta, 120),
            source: cleanStr(raw.source, 200),
            createdAt: isFinite(ts) && ts > 0 ? Math.floor(ts) : Date.now()
        };
    }

    function normalizeList(list) {
        if (!Array.isArray(list)) return [];
        var seen = Object.create(null);
        var out = [];
        for (var i = 0; i < list.length && out.length < MAX_ITEMS; i++) {
            var item = normalizeItem(list[i]);
            if (!item || seen[item.id]) continue;
            seen[item.id] = true;
            out.push(item);
        }
        out.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
        return out;
    }

    function loadLocal() {
        try {
            var raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            var parsed = JSON.parse(raw);
            return normalizeList(Array.isArray(parsed) ? parsed : (parsed && parsed.items));
        } catch (e) {
            return [];
        }
    }

    function saveLocal(items) {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                items: items,
                updatedAt: Date.now()
            }));
        } catch (e) {}
    }

    function isLoggedIn() {
        if (!window.MlmzyAuth || typeof window.MlmzyAuth.getUser !== 'function' || !window.MlmzyAuth.getUser()) {
            return false;
        }
        if (typeof window.MlmzyAuth.getSyncPrefs === 'function' && !window.MlmzyAuth.getSyncPrefs().collections) {
            return false;
        }
        return true;
    }

    function getCurrentUid() {
        var u = window.MlmzyAuth && typeof window.MlmzyAuth.getUser === 'function' ? window.MlmzyAuth.getUser() : null;
        return u && u.id ? Number(u.id) : 0;
    }

    function hasId(id) {
        for (var i = 0; i < state.items.length; i++) {
            if (state.items[i].id === id) return true;
        }
        return false;
    }

    function syncAllDomButtons() {
        var btns = document.querySelectorAll('[data-fav-id]');
        for (var i = 0; i < btns.length; i++) {
            var btn = btns[i];
            var id = btn.getAttribute('data-fav-id') || '';
            var active = Boolean(id && hasId(id));
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
            var baseLabel = btn.getAttribute('data-fav-label') || '收藏';
            btn.title = active ? ('取消收藏：' + baseLabel) : ('收藏：' + baseLabel);
            btn.setAttribute('aria-label', btn.title);
        }
    }

    function notifyChange() {
        syncAllDomButtons();
        state.listeners.forEach(function (fn) {
            try { fn(state.items.slice()); } catch (e) {}
        });
    }

    function scheduleCloudPush() {
        if (!isLoggedIn() || state.pendingConflict) return;
        if (state.pushTimer) window.clearTimeout(state.pushTimer);
        state.pushTimer = window.setTimeout(function () {
            state.pushTimer = 0;
            pushCloud();
        }, 1200);
    }

    function pushCloud() {
        if (!isLoggedIn()) return Promise.resolve(false);
        state.syncing = true;
        return fetch('/api/auth/collections', {
            method: 'PUT',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: state.items })
        })
            .then(function (res) { return res.json().catch(function () { return null; }); })
            .then(function (data) {
                state.syncing = false;
                if (data && data.ok) {
                    state.lastSyncOk = true;
                    state.lastSyncNote = '已同步云端（' + state.items.length + ' / ' + MAX_ITEMS + ' 条）';
                    notifyChange();
                    return true;
                }
                state.lastSyncOk = false;
                state.lastSyncNote = (data && data.error) || '云端同步失败';
                notifyChange();
                return false;
            })
            .catch(function () {
                state.syncing = false;
                state.lastSyncOk = false;
                state.lastSyncNote = '网络异常，已暂存本机';
                notifyChange();
                return false;
            });
    }

    function sameItemSet(a, b) {
        if (a.length !== b.length) return false;
        var map = Object.create(null);
        for (var i = 0; i < a.length; i++) map[a[i].id] = true;
        for (var j = 0; j < b.length; j++) {
            if (!map[b[j].id]) return false;
        }
        return true;
    }

    function mergeLists(localList, cloudList) {
        var map = Object.create(null);
        var combined = [];
        var all = cloudList.concat(localList);
        for (var i = 0; i < all.length; i++) {
            var it = all[i];
            if (!map[it.id]) {
                map[it.id] = it;
                combined.push(it);
            } else if ((it.createdAt || 0) > (map[it.id].createdAt || 0)) {
                map[it.id] = it;
            }
        }
        var dedup = Object.keys(map).map(function (k) { return map[k]; });
        return normalizeList(dedup);
    }

    function countByType(list) {
        var c = { article: 0, book: 0, quote: 0 };
        for (var i = 0; i < list.length; i++) {
            if (c[list[i].type] !== undefined) c[list[i].type] += 1;
        }
        return c;
    }

    function openConflictModal(localItems, cloudItems) {
        state.pendingConflict = true;
        if (!conflictModalEl) {
            conflictModalEl = document.createElement('div');
            conflictModalEl.className = 'mlmzy-fav-modal';
            conflictModalEl.id = 'mlmzyFavConflictModal';
            conflictModalEl.hidden = true;
            document.body.appendChild(conflictModalEl);
        }

        var lc = countByType(localItems);
        var cc = countByType(cloudItems);

        conflictModalEl.innerHTML =
            '<div class="mlmzy-fav-backdrop"></div>' +
            '<section class="mlmzy-fav-panel" role="dialog" aria-modal="true" aria-labelledby="mlmzyFavConflictTitle">' +
                '<p class="mlmzy-fav-kicker">收藏同步确认</p>' +
                '<h2 class="mlmzy-fav-title" id="mlmzyFavConflictTitle">检测到本机与云端收藏不一致</h2>' +
                '<p class="mlmzy-fav-desc">你当前设备已有离线收藏，账号云端也存有收藏记录。请选择保留方式：</p>' +
                '<div class="mlmzy-fav-compare">' +
                    '<div class="mlmzy-fav-stat-box">' +
                        '<div class="mlmzy-fav-stat-label">本机离线收藏</div>' +
                        '<div class="mlmzy-fav-stat-num">' + localItems.length + ' 条</div>' +
                        '<div class="mlmzy-fav-stat-sub">文章 ' + lc.article + ' · 书籍 ' + lc.book + ' · 箴言 ' + lc.quote + '</div>' +
                    '</div>' +
                    '<div class="mlmzy-fav-stat-box">' +
                        '<div class="mlmzy-fav-stat-label">账号云端收藏</div>' +
                        '<div class="mlmzy-fav-stat-num">' + cloudItems.length + ' 条</div>' +
                        '<div class="mlmzy-fav-stat-sub">文章 ' + cc.article + ' · 书籍 ' + cc.book + ' · 箴言 ' + cc.quote + '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="mlmzy-fav-actions">' +
                    '<button type="button" class="mlmzy-fav-choice is-primary" data-fav-resolve="merge">' +
                        '<span>合并两者（推荐）</span>' +
                        '<small>保留本机与云端的全部收藏并自动去重，同时同步到云端</small>' +
                    '</button>' +
                    '<button type="button" class="mlmzy-fav-choice" data-fav-resolve="cloud">' +
                        '<span>以云端为准</span>' +
                        '<small>使用账号云端收藏覆盖当前本机离线收藏</small>' +
                    '</button>' +
                    '<button type="button" class="mlmzy-fav-choice" data-fav-resolve="local">' +
                        '<span>以本机为准</span>' +
                        '<small>使用当前本机收藏覆盖账号云端收藏</small>' +
                    '</button>' +
                '</div>' +
            '</section>';

        var closeConflict = function () {
            conflictModalEl.hidden = true;
            if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('fav-conflict');
        };

        conflictModalEl.querySelectorAll('[data-fav-resolve]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var mode = btn.getAttribute('data-fav-resolve');
                state.pendingConflict = false;
                closeConflict();
                if (mode === 'merge') {
                    state.items = mergeLists(localItems, cloudItems);
                    saveLocal(state.items);
                    notifyChange();
                    pushCloud();
                } else if (mode === 'cloud') {
                    state.items = normalizeList(cloudItems);
                    saveLocal(state.items);
                    state.lastSyncNote = '已按云端同步（' + state.items.length + ' / ' + MAX_ITEMS + ' 条）';
                    notifyChange();
                } else if (mode === 'local') {
                    state.items = normalizeList(localItems);
                    saveLocal(state.items);
                    notifyChange();
                    pushCloud();
                }
            });
        });

        conflictModalEl.hidden = false;
        if (window.MlmzyModalLock) window.MlmzyModalLock.lock('fav-conflict', conflictModalEl);
        if (window.SiteI18n && typeof window.SiteI18n.translateSubtree === 'function') {
            window.SiteI18n.translateSubtree(conflictModalEl);
        }
        var firstBtn = conflictModalEl.querySelector('[data-fav-resolve="merge"]');
        if (firstBtn) firstBtn.focus({ preventScroll: true });
    }

    function syncOnLogin(force) {
        var uid = getCurrentUid();
        if (!uid) {
            state.syncedUid = 0;
            state.pendingConflict = false;
            state.lastSyncNote = '';
            notifyChange();
            return Promise.resolve(false);
        }
        if (!force && state.syncedUid === uid) return Promise.resolve(true);
        state.syncedUid = uid;
        state.syncing = true;

        return fetch('/api/auth/collections', {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store'
        })
            .then(function (res) { return res.json().catch(function () { return null; }); })
            .then(function (data) {
                state.syncing = false;
                if (!data || !data.ok) {
                    state.lastSyncNote = (data && data.error) || '读取云端收藏失败';
                    notifyChange();
                    return false;
                }
                var cloudItems = normalizeList(data.items || []);
                var localItems = state.items.slice();

                if (!localItems.length && cloudItems.length) {
                    state.items = cloudItems;
                    saveLocal(state.items);
                    state.lastSyncNote = '已从云端恢复（' + state.items.length + ' / ' + MAX_ITEMS + ' 条）';
                    notifyChange();
                    return true;
                }
                if (localItems.length && !cloudItems.length) {
                    return pushCloud();
                }
                if (!localItems.length && !cloudItems.length) {
                    state.lastSyncNote = '已同步云端（0 / ' + MAX_ITEMS + ' 条）';
                    notifyChange();
                    return true;
                }
                if (sameItemSet(localItems, cloudItems)) {
                    state.items = mergeLists(localItems, cloudItems);
                    saveLocal(state.items);
                    state.lastSyncNote = '已同步云端（' + state.items.length + ' / ' + MAX_ITEMS + ' 条）';
                    notifyChange();
                    return true;
                }

                openConflictModal(localItems, cloudItems);
                return true;
            })
            .catch(function () {
                state.syncing = false;
                state.lastSyncNote = '云端连接异常，当前显示本机收藏';
                notifyChange();
                return false;
            });
    }

    function toggle(rawItem) {
        var item = normalizeItem(rawItem);
        if (!item) return false;
        var idx = -1;
        for (var i = 0; i < state.items.length; i++) {
            if (state.items[i].id === item.id) { idx = i; break; }
        }
        var added = false;
        if (idx !== -1) {
            state.items.splice(idx, 1);
            added = false;
        } else {
            if (state.items.length >= MAX_ITEMS) {
                window.alert('收藏数量已达上限（' + MAX_ITEMS + ' 条），请先清理部分旧收藏后再添加。');
                return false;
            }
            item.createdAt = Date.now();
            state.items.unshift(item);
            added = true;
        }
        saveLocal(state.items);
        notifyChange();
        scheduleCloudPush();
        return added;
    }

    function removeById(id) {
        var before = state.items.length;
        state.items = state.items.filter(function (it) { return it.id !== id; });
        if (state.items.length === before) return false;
        saveLocal(state.items);
        notifyChange();
        scheduleCloudPush();
        return true;
    }

    function clearLocal() {
        state.items = [];
        saveLocal([]);
        notifyChange();
    }

    function clearAll() {
        clearLocal();
        if (isLoggedIn()) {
            return fetch('/api/auth/collections', {
                method: 'DELETE',
                credentials: 'same-origin',
                cache: 'no-store'
            }).then(function () {
                state.lastSyncNote = '已清空本机与云端收藏';
                notifyChange();
                return true;
            }).catch(function () { return false; });
        }
        return Promise.resolve(true);
    }

    function createButton(rawItem, opts) {
        var item = normalizeItem(rawItem);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mlmzy-fav-btn' + (opts && opts.variant ? (' mlmzy-fav-btn--' + opts.variant) : '');
        btn.innerHTML = STAR_SVG;
        if (item) {
            btn.setAttribute('data-fav-id', item.id);
            btn.setAttribute('data-fav-label', item.title);
            var active = hasId(item.id);
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
            btn.title = active ? ('取消收藏：' + item.title) : ('收藏：' + item.title);
            btn.setAttribute('aria-label', btn.title);
        }
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var currentItem = (opts && typeof opts.getItem === 'function') ? opts.getItem() : item;
            if (!currentItem) return;
            var norm = normalizeItem(currentItem);
            if (!norm) return;
            btn.setAttribute('data-fav-id', norm.id);
            btn.setAttribute('data-fav-label', norm.title);
            toggle(norm);
        });
        return btn;
    }

    function copyText(text, onOk) {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(onOk, function () {
                fallbackCopy(text, onOk);
            });
        } else {
            fallbackCopy(text, onOk);
        }
    }

    function fallbackCopy(text, onOk) {
        try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;opacity:0;left:-9999px;';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            if (onOk) onOk();
        } catch (e) {
            window.prompt('请复制内容：', text);
        }
    }

    function formatDate(ts) {
        if (!ts) return '';
        var d = new Date(ts);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function escapeHtml(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /* ===== 共享收藏管理界面（/account/collection 与 /account/ 共用） ===== */
    function mountManager(container) {
        if (!container) return null;
        var activeType = 'all';
        var query = '';

        container.innerHTML =
            '<div class="mlmzy-col-wrap">' +
                '<div class="mlmzy-col-bar">' +
                    '<span class="mlmzy-col-sync" data-col-sync></span>' +
                    '<div class="mlmzy-col-bar-btns">' +
                        '<button type="button" class="mlmzy-col-btn" data-col-sync-btn hidden>立即同步</button>' +
                        '<button type="button" class="mlmzy-col-btn is-danger" data-col-clear-btn>清空收藏</button>' +
                    '</div>' +
                '</div>' +
                '<div class="mlmzy-col-filters" role="tablist" aria-label="收藏分类筛选">' +
                    '<button type="button" class="mlmzy-col-tab" role="tab" data-col-tab="all" aria-selected="true">全部</button>' +
                    '<button type="button" class="mlmzy-col-tab" role="tab" data-col-tab="article" aria-selected="false">文章</button>' +
                    '<button type="button" class="mlmzy-col-tab" role="tab" data-col-tab="book" aria-selected="false">文库书籍</button>' +
                    '<button type="button" class="mlmzy-col-tab" role="tab" data-col-tab="quote" aria-selected="false">箴言</button>' +
                '</div>' +
                '<input type="search" class="mlmzy-col-search" data-col-search placeholder="搜索已收藏的标题、作者或箴言内容…" />' +
                '<div class="mlmzy-col-status" data-col-status hidden></div>' +
                '<ul class="mlmzy-col-list" data-col-list></ul>' +
            '</div>';

        var syncEl = container.querySelector('[data-col-sync]');
        var syncBtn = container.querySelector('[data-col-sync-btn]');
        var clearBtn = container.querySelector('[data-col-clear-btn]');
        var searchEl = container.querySelector('[data-col-search]');
        var statusEl = container.querySelector('[data-col-status]');
        var listEl = container.querySelector('[data-col-list]');
        var tabBtns = Array.prototype.slice.call(container.querySelectorAll('[data-col-tab]'));

        function render() {
            var items = state.items;
            var counts = countByType(items);
            var logged = isLoggedIn();

            if (logged) {
                syncEl.textContent = state.lastSyncNote || ('已登录云同步（' + items.length + ' / ' + MAX_ITEMS + ' 条）');
                syncBtn.hidden = false;
            } else {
                syncEl.textContent = '仅存本机浏览器（' + items.length + ' / ' + MAX_ITEMS + ' 条），登录后可跨设备云同步';
                syncBtn.hidden = true;
            }
            clearBtn.disabled = items.length === 0;

            tabBtns.forEach(function (btn) {
                var t = btn.getAttribute('data-col-tab');
                var n = t === 'all' ? items.length : (counts[t] || 0);
                var base = t === 'all' ? '全部' : TYPE_LABELS[t];
                btn.textContent = base + '（' + n + '）';
                btn.setAttribute('aria-selected', String(t === activeType));
            });

            var q = query.trim().toLowerCase();
            var filtered = items.filter(function (it) {
                if (activeType !== 'all' && it.type !== activeType) return false;
                if (!q) return true;
                var hay = (it.title + ' ' + it.author + ' ' + it.meta + ' ' + it.source).toLowerCase();
                return hay.indexOf(q) !== -1;
            });

            listEl.innerHTML = '';
            if (!filtered.length) {
                var liEmpty = document.createElement('li');
                liEmpty.className = 'mlmzy-col-empty';
                liEmpty.textContent = items.length
                    ? '当前筛选条件下没有匹配的收藏。'
                    : '暂无收藏记录。在文章、文库书目或首页箴言卡片上点击黄色五角星即可收藏。';
                listEl.appendChild(liEmpty);
                return;
            }

            filtered.forEach(function (it) {
                var li = document.createElement('li');
                li.className = 'mlmzy-col-item';

                var main = document.createElement('div');
                main.className = 'mlmzy-col-main';

                var head = document.createElement('div');
                head.className = 'mlmzy-col-head';
                var typeTag = document.createElement('span');
                typeTag.className = 'mlmzy-col-type';
                typeTag.textContent = TYPE_LABELS[it.type] || '收藏';
                head.appendChild(typeTag);

                var metaParts = [];
                if (it.meta) metaParts.push(it.meta);
                if (it.author) metaParts.push(it.author);
                if (it.createdAt) metaParts.push('收藏于 ' + formatDate(it.createdAt));
                if (metaParts.length) {
                    var metaSpan = document.createElement('span');
                    metaSpan.className = 'mlmzy-col-meta';
                    metaSpan.setAttribute('data-no-i18n', '');
                    metaSpan.textContent = metaParts.join(' · ');
                    head.appendChild(metaSpan);
                }
                main.appendChild(head);

                var titleEl = document.createElement('p');
                titleEl.className = 'mlmzy-col-title';
                titleEl.setAttribute('data-no-i18n', '');
                if (it.type === 'quote') {
                    titleEl.textContent = '“' + it.title + '”';
                } else if (it.url) {
                    var a = document.createElement('a');
                    a.href = it.url;
                    a.textContent = it.type === 'book' ? ('《' + it.title + '》') : it.title;
                    titleEl.appendChild(a);
                } else {
                    titleEl.textContent = it.type === 'book' ? ('《' + it.title + '》') : it.title;
                }
                main.appendChild(titleEl);

                if (it.type === 'quote' && it.source) {
                    var srcEl = document.createElement('p');
                    srcEl.className = 'mlmzy-col-quote-src';
                    srcEl.setAttribute('data-no-i18n', '');
                    srcEl.textContent = '—— ' + it.source;
                    main.appendChild(srcEl);
                }

                var ops = document.createElement('div');
                ops.className = 'mlmzy-col-ops';

                if (it.type === 'quote') {
                    var copyBtn = document.createElement('button');
                    copyBtn.type = 'button';
                    copyBtn.className = 'mlmzy-col-btn';
                    copyBtn.textContent = '复制箴言';
                    copyBtn.addEventListener('click', function () {
                        var full = '“' + it.title + '”' + (it.source ? (' —— ' + it.source) : '');
                        copyText(full, function () {
                            copyBtn.textContent = '已复制 ✓';
                            window.setTimeout(function () { copyBtn.textContent = '复制箴言'; }, 1400);
                        });
                    });
                    ops.appendChild(copyBtn);
                } else if (it.url) {
                    var goLink = document.createElement('a');
                    goLink.className = 'mlmzy-col-btn';
                    goLink.href = it.url;
                    goLink.textContent = it.type === 'book' ? '前往文库' : '阅读文章';
                    ops.appendChild(goLink);
                }

                var starBtn = createButton(it, { variant: 'compact' });
                ops.appendChild(starBtn);

                li.appendChild(main);
                li.appendChild(ops);
                listEl.appendChild(li);
            });

            if (window.SiteI18n && typeof window.SiteI18n.translateSubtree === 'function') {
                window.SiteI18n.translateSubtree(container);
            }
        }

        tabBtns.forEach(function (btn) {
            btn.addEventListener('click', function () {
                activeType = btn.getAttribute('data-col-tab') || 'all';
                render();
            });
        });

        searchEl.addEventListener('input', function () {
            query = searchEl.value || '';
            render();
        });

        syncBtn.addEventListener('click', function () {
            syncBtn.disabled = true;
            statusEl.hidden = false;
            statusEl.className = 'mlmzy-col-status';
            statusEl.textContent = '正在同步云端收藏…';
            syncOnLogin(true).then(function (ok) {
                if (state.pendingConflict) {
                    statusEl.hidden = true;
                    return;
                }
                if (ok) return pushCloud();
                return false;
            }).finally(function () {
                syncBtn.disabled = false;
                if (!state.pendingConflict) {
                    statusEl.hidden = false;
                    statusEl.className = 'mlmzy-col-status ' + (state.lastSyncOk ? 'is-ok' : 'is-err');
                    statusEl.textContent = state.lastSyncNote || (state.lastSyncOk ? '同步完成。' : '云端同步失败。');
                }
            });
        });

        clearBtn.addEventListener('click', function () {
            var msg = isLoggedIn()
                ? '确定清空本机及账号云端的全部收藏吗？此操作不可撤销。'
                : '确定清空本机保存的全部收藏吗？此操作不可撤销。';
            if (!window.confirm(msg)) return;
            clearAll();
        });

        state.listeners.push(render);
        render();
        return { render: render };
    }

    // 初始化
    injectStylesheet();
    state.items = loadLocal();

    window.addEventListener('storage', function (e) {
        if (e.key === STORAGE_KEY) {
            state.items = loadLocal();
            notifyChange();
        }
    });

    function bindAuth() {
        if (!window.MlmzyAuth || typeof window.MlmzyAuth.onChange !== 'function') return false;
        window.MlmzyAuth.onChange(function (user) {
            if (user) syncOnLogin(false);
            else {
                state.syncedUid = 0;
                state.pendingConflict = false;
                state.lastSyncNote = '';
                notifyChange();
            }
        });
        if (window.MlmzyAuth.isLoaded() && window.MlmzyAuth.getUser()) {
            syncOnLogin(false);
        }
        return true;
    }

    if (!bindAuth()) {
        var tries = 0;
        var iv = window.setInterval(function () {
            tries += 1;
            if (bindAuth() || tries > 80) window.clearInterval(iv);
        }, 150);
    }

    window.MlmzyCollections = {
        MAX_ITEMS: MAX_ITEMS,
        STAR_SVG: STAR_SVG,
        makeId: makeId,
        getAll: function () { return state.items.slice(); },
        count: function () { return state.items.length; },
        has: hasId,
        toggle: toggle,
        removeById: removeById,
        clearLocal: clearLocal,
        clearAll: clearAll,
        syncNow: function () { return syncOnLogin(true); },
        createButton: createButton,
        syncButtons: syncAllDomButtons,
        mountManager: mountManager,
        onChange: function (fn) {
            if (typeof fn === 'function') state.listeners.push(fn);
        }
    };
})();
