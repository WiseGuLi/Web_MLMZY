/* 文库页公共逻辑：按 data-library 读取对应文库。 */
        (function () {
            'use strict';

            var R2_BASE = 'https://files.mlmzy.org/';
            var PDF_READER_BASE = 'https://files.mlmzy.org/PDFreader/index.html';
            /* ===== 保密书籍双密码密钥下载总开关 =====
               当前保持 false（暂未启用）：点击保密书籍仅弹“正在审核中”提示，不改动网站现有效果。
               后续在 Cloudflare 绑定 PRIVATE_R2、设置 PRIVATE_BOOK_KEY 并将 private-download.js 开关打开后，
               把此处改为 true 即可启用双密码验证弹窗。 */
            var ENABLE_PRIVATE_KEY_DOWNLOAD = true;
            var PRIVATE_KEY_COOLDOWN_MS = 10000; // 每 10 秒最多向 CF 验证 1 次
            var PRIVATE_KEY_COOLDOWN_STORAGE = 'mlmzy_private_dl_last_ts';
            var LIBRARIES = {
                classic: {
                    title: '马列毛经典文库',
                    config: '/data/文库/马列毛经典文库.csv',
                    collections: '/data/文库/马列毛经典文库_全集.csv',
                    dir: '马列毛经典文库',
                    useCategory: true,
                    fixedCategories: ['马克思 & 恩格斯', '列宁', '斯大林', '毛泽东', '其他']
                },
                historical: {
                    title: '历史书籍文库',
                    config: '/data/文库/历史书籍文库.csv',
                    dir: '历史书籍文库',
                    useCategory: true
                },
                literature: {
                    title: '文学类文库',
                    config: '/data/文库/文学类文库.csv',
                    dir: '文学类文库',
                    useCategory: false,
                    fixedCategories: ['经典文学', '当代纪实']
                },
                'non-zh': {
                    title: '非汉语文库',
                    config: '/data/文库/非汉语文库.csv',
                    dir: '非汉语文库',
                    useCategory: true
                },
                other: {
                    title: '其他文库',
                    config: '/data/文库/其他文库.csv',
                    dir: '其他文库',
                    useCategory: true
                },
                'mao-story': {
                    title: '[专题]毛泽东的故事',
                    config: '/data/文库/[专题]毛泽东的故事.csv',
                    dir: '[专题]毛泽东的故事',
                    useCategory: false,
                    showDescription: false
                }
            };
            function safeDecode(value) {
                try {
                    return decodeURIComponent(value);
                } catch (error) {
                    return String(value || '');
                }
            }

            var pathParts = window.location.pathname.split('/').filter(Boolean);
            var pathLibrary = '';
            var pathCategory = '';
            if (pathParts[0] === 'library') {
                var secondPath = pathParts[1] ? safeDecode(pathParts[1]) : '';
                if (LIBRARIES[secondPath]) {
                    pathLibrary = secondPath;
                    pathCategory = pathParts[2] ? safeDecode(pathParts[2]) : '';
                } else if (secondPath && secondPath !== 'index.html') {
                    pathLibrary = 'classic';
                    pathCategory = secondPath;
                }
            }

            var queryParams = new URLSearchParams(window.location.search);
            var libraryKey = pathLibrary
                || queryParams.get('library')
                || document.documentElement.getAttribute('data-library')
                || 'classic';
            if (!LIBRARIES[libraryKey]) libraryKey = 'classic';
            var LIB = LIBRARIES[libraryKey];
            var initialCategory = pathCategory;
            var initialSearch = queryParams.get('') || queryParams.get('q') || queryParams.get('search') || '';
            if (!initialSearch) {
                var rawQuery = window.location.search.replace(/^\?/, '');
                if (rawQuery.charAt(0) === '=') {
                    initialSearch = safeDecode(rawQuery.slice(1).split('&')[0].replace(/\+/g, ' '));
                }
            }            var LIBRARY_CONFIG_URL = LIB.config;
            var COLLECTION_CONFIG_URL = LIB.collections || '';
            var MERGED_AUTHOR = '马克思 & 恩格斯';
            var CATEGORY_ORDER = [];
            var CATEGORIES = ['全部'];

            document.title = LIB.title + ' | 马列毛主义学习站';
            document.getElementById('libraryTitle').textContent = LIB.title;

            var control = document.getElementById('segmentedControl');
            var slider = null;
            var radios = [];
            var labels = [];

            var authorSelect = document.getElementById('authorSelect');
            var authorSelectWrap = document.getElementById('authorSelectWrap');
            var librarySource = document.getElementById('librarySource');
            if (librarySource) librarySource.value = libraryKey;
            var librarySwitchBtn = document.querySelector('.library-switch-btn');
            var libraryMenu = document.getElementById('libraryMenu');
            var statusBox = document.getElementById('libraryStatus');
            var bookList = document.getElementById('bookList');
            var searchInput = document.getElementById('librarySearch');
            var searchClear = document.getElementById('searchClear');
            if (initialSearch) {
                searchInput.value = initialSearch;
                searchClear.hidden = false;
            }
            var viewSwitch = document.getElementById('viewSwitch');
            var viewButtons = Array.prototype.slice.call(viewSwitch.querySelectorAll('.view-btn'));
            var libraryContainer = document.querySelector('.library-container');

            /* 搜索框下方快捷栏：去搜索全文库 + 窄屏隐藏/显示详细信息 */
            var syncAllLibHref = function () {};
            var libraryTools = document.querySelector('.library-tools');
            if (libraryTools && libraryTools.parentNode) {
                var subtools = document.createElement('div');
                subtools.className = 'library-subtools';

                var allLibLink = document.createElement('a');
                allLibLink.className = 'library-subtool-btn library-subtool-link';
                allLibLink.href = '/navigation/?=';
                allLibLink.textContent = '去搜索全文库 →';
                syncAllLibHref = function () {
                    var q = searchInput ? searchInput.value.trim() : '';
                    allLibLink.href = '/navigation/?=' + (q ? encodeURIComponent(q) : '');
                };
                if (searchInput) {
                    searchInput.addEventListener('input', syncAllLibHref);
                    syncAllLibHref();
                }

                var detailToggle = document.createElement('button');
                detailToggle.type = 'button';
                detailToggle.className = 'library-subtool-btn library-detail-toggle';
                detailToggle.setAttribute('aria-pressed', 'false');

                subtools.appendChild(allLibLink);
                subtools.appendChild(detailToggle);
                libraryTools.parentNode.insertBefore(subtools, libraryTools.nextSibling);
            }
            var narrowMedia = window.matchMedia('(max-width: 700px)');
            var threeColMedia = window.matchMedia('(min-width: 1100px)');
            var VIEW_MODE_KEY = 'mlmzy-library-view-mode';
            var COVER_MANIFEST_URL = '/data/pdf-covers.json?v=2';
            var COVER_CACHE_NAME = 'mlmzy-pdf-covers-v1';
            var coverBase = 'https://b2.mlmzy.org/pdf-covers/';
            var coverSet = null;
            var coverManifestPromise = null;
            var cachedCoverUrls = Object.create(null);
            var lastRenderedActualView = '';

            function readViewPref() {
                try {
                    var saved = window.localStorage.getItem(VIEW_MODE_KEY);
                    if (saved === 'single' || saved === 'double' || saved === 'cover') return saved;
                } catch (e) {}
                return 'single';
            }

            function saveViewPref(mode) {
                try {
                    window.localStorage.setItem(VIEW_MODE_KEY, mode);
                } catch (e) {}
            }

            function loadCoverManifest() {
                if (coverSet) return Promise.resolve(coverSet);
                if (coverManifestPromise) return coverManifestPromise;
                coverManifestPromise = fetch(COVER_MANIFEST_URL, { cache: 'default' })
                    .then(function (res) {
                        if (!res.ok) throw new Error('HTTP ' + res.status);
                        return res.json();
                    })
                    .then(function (data) {
                        var map = Object.create(null);
                        if (data && typeof data.base === 'string' && data.base) coverBase = data.base;
                        if (data && Array.isArray(data.items)) {
                            for (var i = 0; i < data.items.length; i++) {
                                map[data.items[i]] = true;
                            }
                        }
                        coverSet = map;
                        return coverSet;
                    })
                    .catch(function (err) {
                        console.warn('封面清单加载失败:', err);
                        coverSet = Object.create(null);
                        return coverSet;
                    });
                return coverManifestPromise;
            }

            function getBookCoverUrl(book) {
                if (!book || book.secret) return '';
                if (coverSet) {
                    if (book.fileName && coverSet[book.fileName]) {
                        return coverBase + encodeURIComponent(book.fileName + '.webp');
                    }
                    if (book.title && coverSet[book.title]) {
                        return coverBase + encodeURIComponent(book.title + '.webp');
                    }
                }
                /* 兜底：只要是非保密的 PDF 书籍，即便尚未更新 pdf-covers.json 也直接尝试按文件名读取 B2 封面，失败则自动降级为文字封面 */
                if (book.fileName && book.formats && book.formats.indexOf('.pdf') !== -1) {
                    return coverBase + encodeURIComponent(book.fileName + '.webp');
                }
                return '';
            }

            function warmBrowserCoverCache(url) {
                if (!url || cachedCoverUrls[url] || !('caches' in window)) return;
                cachedCoverUrls[url] = true;
                try {
                    window.caches.open(COVER_CACHE_NAME).then(function (cache) {
                        return cache.match(url).then(function (hit) {
                            if (hit) return;
                            return fetch(url, { mode: 'no-cors', cache: 'force-cache' }).then(function (res) {
                                if (res) return cache.put(url, res);
                            });
                        });
                    }).catch(function () {});
                } catch (e) {}
            }

            var desiredView = readViewPref();
            var viewAnimationTimer = null;
            var bottomSpace = document.getElementById('libraryBottomSpace');
            var bottomSpaceBase = bottomSpace ? Math.round(bottomSpace.getBoundingClientRect().height) : 180;
            var activeBookItem = null;
            var hoverMedia = window.matchMedia('(hover: hover) and (pointer: fine)');
            /* 详细信息模式：宽屏 3 态（auto / show / hide）、窄屏 2 态（show / hide），分别持久化至 localStorage；对多列模式不起效果 */
            var DETAIL_WIDE_KEY = 'mlmzy-library-detail-wide';
            var DETAIL_NARROW_KEY = 'mlmzy-library-detail-narrow';

            function isWideDetailMode() {
                return !narrowMedia.matches && hoverMedia.matches;
            }

            function readDetailPref(isWide) {
                try {
                    if (isWide) {
                        var w = window.localStorage.getItem(DETAIL_WIDE_KEY);
                        return (w === 'auto' || w === 'show' || w === 'hide') ? w : 'auto';
                    }
                    var n = window.localStorage.getItem(DETAIL_NARROW_KEY);
                    return (n === 'show' || n === 'hide') ? n : 'show';
                } catch (e) {
                    return isWide ? 'auto' : 'show';
                }
            }

            function saveDetailPref(isWide, val) {
                try {
                    window.localStorage.setItem(isWide ? DETAIL_WIDE_KEY : DETAIL_NARROW_KEY, val);
                } catch (e) {}
            }

            var detailMode = readDetailPref(isWideDetailMode());

            function syncDetailToggleUI() {
                var btn = document.querySelector('.library-detail-toggle');
                var isWide = isWideDetailMode();
                detailMode = readDetailPref(isWide);
                document.body.classList.toggle('library-detail-hide', detailMode === 'hide');
                document.body.classList.toggle('library-detail-show', detailMode === 'show');
                if (detailMode !== 'auto') resetBottomSpace();
                if (!btn) return;
                if (isWide) {
                    var labels = { auto: '详细信息：自动', show: '详细信息：显示', hide: '详细信息：隐藏' };
                    btn.textContent = labels[detailMode] || '详细信息：自动';
                    btn.setAttribute('aria-pressed', String(detailMode !== 'auto'));
                } else {
                    var isHidden = detailMode === 'hide';
                    btn.textContent = isHidden ? '显示详细信息' : '隐藏详细信息';
                    btn.setAttribute('aria-pressed', String(isHidden));
                }
            }

            var detailToggleBtn = document.querySelector('.library-detail-toggle');
            if (detailToggleBtn) {
                detailToggleBtn.addEventListener('click', function () {
                    var isWide = isWideDetailMode();
                    var next;
                    if (isWide) {
                        next = detailMode === 'auto' ? 'show' : (detailMode === 'show' ? 'hide' : 'auto');
                    } else {
                        next = detailMode === 'hide' ? 'show' : 'hide';
                    }
                    saveDetailPref(isWide, next);
                    syncDetailToggleUI();
                    window.requestAnimationFrame(rememberBookHeights);
                });
                syncDetailToggleUI();
            }
            var progressSection = document.getElementById('libraryProgress');
            var progressTrack = document.getElementById('downloadTrack');
            var progressFill = document.getElementById('downloadFill');
            var progressMonthly = document.getElementById('downloadMonthly');
            var progressLimit = document.getElementById('downloadLimit');
            var progressPercent = document.getElementById('downloadPercent');
            var progressStats = null;
            var progressTargetPercent = 0;
            var progressAnimated = false;

            function fitLibraryTitle() {
                var row = document.querySelector('.library-title-row');
                var title = document.getElementById('libraryTitle');
                var switchEl = document.querySelector('.library-switch');
                if (!row || !title || !switchEl) return;

                title.style.marginRight = '';
                title.style.maxWidth = '';
                title.style.textAlign = '';
                title.style.whiteSpace = '';
                title.style.fontSize = '';
                row.style.justifyContent = '';
                if (window.innerWidth > 900) return;

                var rowRect = row.getBoundingClientRect();
                var titleRect = title.getBoundingClientRect();
                var switchRect = switchEl.getBoundingClientRect();
                var gap = 10;
                if (titleRect.right > switchRect.left - gap) {
                    var available = Math.max(120, Math.floor(rowRect.width - switchRect.width - gap));
                    row.style.justifyContent = 'flex-end';
                    title.style.marginRight = (switchRect.width + gap) + 'px';
                    title.style.textAlign = 'right';

                    /* 极窄屏先适度缩小字号（下限 18px），仍放不下时允许右对齐换行，避免裁切或与按钮重叠 */
                    var currentSize = parseFloat(window.getComputedStyle(title).fontSize) || 24;
                    while (title.scrollWidth > available && currentSize > 18) {
                        currentSize -= 1;
                        title.style.fontSize = currentSize + 'px';
                    }
                    if (title.scrollWidth > available) {
                        title.style.maxWidth = available + 'px';
                        title.style.whiteSpace = 'normal';
                    }
                }
            }

            function closeLibraryMenu() {
                if (!libraryMenu) return;
                libraryMenu.hidden = true;
                if (librarySwitchBtn) librarySwitchBtn.setAttribute('aria-expanded', 'false');
            }

            function syncLibraryMenu() {
                if (!libraryMenu) return;
                var options = libraryMenu.querySelectorAll('[data-library-key]');
                for (var i = 0; i < options.length; i++) {
                    options[i].setAttribute(
                        'aria-current',
                        String(options[i].getAttribute('data-library-key') === libraryKey)
                    );
                }
            }

            function openLibraryMenu() {
                if (!libraryMenu) return;
                syncLibraryMenu();
                libraryMenu.hidden = false;
                if (librarySwitchBtn) librarySwitchBtn.setAttribute('aria-expanded', 'true');
                var current = libraryMenu.querySelector('[aria-current="true"]');
                if (current) window.requestAnimationFrame(function () { current.focus(); });
            }

            if (librarySwitchBtn && libraryMenu) {
                librarySwitchBtn.addEventListener('click', function () {
                    if (libraryMenu.hidden) {
                        openLibraryMenu();
                    } else {
                        closeLibraryMenu();
                    }
                });

                libraryMenu.addEventListener('click', function (event) {
                    var option = event.target.closest('[data-library-key]');
                    if (!option) return;
                    var key = option.getAttribute('data-library-key');
                    closeLibraryMenu();
                    if (!LIBRARIES[key] || key === libraryKey) return;
                    librarySource.value = key;
                    librarySource.dispatchEvent(new Event('change', { bubbles: true }));
                });

                document.addEventListener('click', function (event) {
                    if (libraryMenu.hidden) return;
                    if (libraryMenu.contains(event.target) || librarySwitchBtn.contains(event.target)) return;
                    closeLibraryMenu();
                });

                document.addEventListener('keydown', function (event) {
                    if (event.key === 'Escape' && !libraryMenu.hidden) {
                        closeLibraryMenu();
                        librarySwitchBtn.focus();
                    }
                });

                window.addEventListener('scroll', closeLibraryMenu, { passive: true });
                window.addEventListener('wheel', closeLibraryMenu, { passive: true });
                window.addEventListener('touchmove', closeLibraryMenu, { passive: true });
            }

            function resetBottomSpace() {
                if (activeBookItem) {
                    activeBookItem.classList.remove('is-expanded');
                }
                activeBookItem = null;
                if (bottomSpace) bottomSpace.style.height = '';
            }

            function updateBottomSpace() {
                if (!bottomSpace) return;

                if (!hoverMedia.matches || !activeBookItem) {
                    bottomSpace.style.height = '';
                    return;
                }

                var baseHeight = activeBookItem.bookBaseHeight || 0;
                var growth = Math.max(0, activeBookItem.getBoundingClientRect().height - baseHeight);
                bottomSpace.style.height = Math.max(0, bottomSpaceBase - growth) + 'px';
            }

            function rememberBookHeights() {
                Array.prototype.forEach.call(bookList.querySelectorAll('.book-item'), function (li) {
                    li.bookBaseHeight = li.getBoundingClientRect().height;
                });
            }

            function getSearchTerms() {
                return searchInput.value
                    .trim()
                    .toLowerCase()
                    .split(/[\s\u3000]+/)
                    .filter(Boolean);
            }

            /* ===== 底部下载量进度条 ===== */
            function formatCount(value) {
                return Number(value).toLocaleString('zh-CN');
            }

            function checkProgressInView() {
                if (!progressSection || progressSection.hidden || !progressStats || progressAnimated) return;

                var rect = progressSection.getBoundingClientRect();
                if (rect.top < window.innerHeight - 30 && rect.bottom > 0) {
                    animateProgress();
                }
            }

            function animateProgress() {
                if (!progressSection || progressSection.hidden || !progressStats || progressAnimated) return;
                progressAnimated = true;
                progressSection.classList.add('is-visible');

                progressFill.style.width = '0%';
                void progressFill.offsetWidth;
                window.requestAnimationFrame(function () {
                    progressFill.style.width = Math.max(0.5, progressTargetPercent).toFixed(2) + '%';
                });
            }

            function setProgressVisible(show) {
                if (!progressSection) return;

                var canShow = !!progressStats && !!show;
                if (canShow === !progressSection.hidden) {
                    if (canShow) window.requestAnimationFrame(checkProgressInView);
                    return;
                }

                if (!canShow) {
                    progressSection.hidden = true;
                    progressSection.classList.remove('is-visible');
                    progressAnimated = false;
                    if (progressFill) progressFill.style.width = '0px';
                    return;
                }

                progressSection.hidden = false;
                progressSection.classList.remove('is-visible');
                progressAnimated = false;
                if (progressFill) progressFill.style.width = '0px';
                window.requestAnimationFrame(checkProgressInView);
            }

            function parseCount(value) {
                var number = Number(String(value == null ? '' : value).replace(/[^\d.]/g, ''));
                return isFinite(number) && number >= 0 ? number : 0;
            }

            function formatPercent(value) {
                return Number(value).toFixed(2) + '%';
            }

            async function loadDownloadStats() {
                if (!progressSection) return;

                try {
                    var response = await fetch('/data/下载量.csv?t=' + Date.now(), {
                        cache: 'no-store'
                    });
                    if (!response.ok) throw new Error('HTTP ' + response.status);

                    var rows = parseCsv(await response.text());
                    if (rows.length < 2) return;

                    var headers = rows[0].map(function (cell) { return cell.trim(); });
                    var monthlyIndex = findColumn(headers, ['本月下载量']);
                    var limitIndex = findColumn(headers, ['总下载量限制', '总下载量']);
                    if (monthlyIndex === -1 || limitIndex === -1) return;

                    var monthly = parseCount(rows[1][monthlyIndex]);
                    var limit = parseCount(rows[1][limitIndex]);
                    if (!limit) return;

                    progressStats = { monthly: monthly, limit: limit };
                    progressTargetPercent = Math.min(100, monthly / limit * 100);

                    progressMonthly.textContent = formatCount(monthly);
                    progressLimit.textContent = formatCount(limit);
                    progressPercent.textContent = formatPercent(progressTargetPercent);
                    progressTrack.setAttribute('aria-valuemax', String(limit));
                    progressTrack.setAttribute('aria-valuenow', String(monthly));
                    progressTrack.setAttribute('aria-valuetext', '本月下载 ' + formatCount(monthly) + ' 次，总量上限 ' + formatCount(limit) + ' 次');

                    setProgressVisible(getSearchTerms().length === 0);
                } catch (error) {
                    console.warn('下载量数据加载失败:', error);
                    progressSection.hidden = true;
                }
            }

            function matchesSearch(book, terms) {
                if (!terms.length) return true;
                var haystack = [book.title, book.searchTitle, book.searchDescription, book.searchQuote]
                    .join(' ')
                    .toLowerCase();
                return terms.every(function (term) {
                    return haystack.indexOf(term) !== -1;
                });
            }

            function includesAll(text, terms) {
                return terms.every(function (term) {
                    return text.indexOf(term) !== -1;
                });
            }

            function includesAny(text, terms) {
                return terms.some(function (term) {
                    return text.indexOf(term) !== -1;
                });
            }

            /* 书名匹配 0，简介匹配 1，引用匹配 2 */
            function getSearchRank(book, terms) {
                var title = book.title.toLowerCase();
                var markedTitle = book.searchTitle;
                var description = book.searchDescription;
                var quote = book.searchQuote;

                if (includesAll(title, terms) || includesAll(markedTitle, terms)) return 0;
                if (includesAll(description, terms)) return 1;
                if (includesAll(quote, terms)) return 2;

                if (includesAny(title, terms) || includesAny(markedTitle, terms)) return 0;
                if (includesAny(description, terms)) return 1;
                return 2;
            }

            /* 全集始终单列（不含封面预览）；普通书籍按当前单列/双列/封面预览设置显示。 */
            function getActualView() {
                if (getSelectedCategory() === '全集') return 'single';
                if (narrowMedia.matches) return desiredView === 'cover' ? 'cover' : 'single';
                return desiredView;
            }

            function syncViewClasses() {
                var isCollection = getSelectedCategory() === '全集';
                var actualView = getActualView();
                bookList.classList.toggle('view-double', actualView === 'double');
                bookList.classList.toggle('view-cover', actualView === 'cover');
                if (libraryContainer) {
                    libraryContainer.classList.toggle(
                        'is-three-col',
                        (actualView === 'double' || actualView === 'cover') && threeColMedia.matches
                    );
                }
                var dtBtn = document.querySelector('.library-detail-toggle');
                if (dtBtn) dtBtn.hidden = (isCollection || actualView === 'cover');
            }

            /* 单列、双列、三列、封面预览共用此函数；进出封面预览时重建节点以按需加载封面。 */
            function applyViewMode() {
                var prevView = lastRenderedActualView;
                var actualView = getActualView();
                syncViewClasses();

                viewButtons.forEach(function (button) {
                    button.setAttribute('aria-pressed', String(button.getAttribute('data-view') === actualView));
                });

                var needRebuild = books.length > 0 && ((prevView === 'cover') !== (actualView === 'cover'));
                if (needRebuild) {
                    if (actualView === 'cover' && !coverSet) {
                        loadCoverManifest().then(function () {
                            if (getActualView() === 'cover') renderBooks();
                        });
                    } else {
                        renderBooks();
                    }
                }

                /* 切换布局时播放一次轻微淡入，避免卡片位置突然跳变。 */
                bookList.classList.remove('is-view-switching');
                void bookList.offsetWidth;
                bookList.classList.add('is-view-switching');
                window.clearTimeout(viewAnimationTimer);
                viewAnimationTimer = window.setTimeout(function () {
                    bookList.classList.remove('is-view-switching');
                }, 260);

                resetBottomSpace();
                window.requestAnimationFrame(rememberBookHeights);
                window.requestAnimationFrame(updateSlider);
            }

            var books = [];
            var collections = [];
            var totalBookCount = 0;
            var siteTotalBookCount = 0;
            var collectionPanelSeq = 0;
            var initialSelectionDone = false;

            CATEGORIES.forEach(function (category) {
                var option = document.createElement('option');
                option.value = category;
                option.textContent = category;
                authorSelect.appendChild(option);
            });

            function getSelectedCategory() {
                var selected = control.querySelector('input[name="library-category"]:checked');
                return selected ? selected.value : '全部';
            }

            function syncCategorySelect() {
                authorSelect.value = getSelectedCategory();
            }

            function updateSlider() {
                if (!slider || !control.offsetParent) return;

                /* 白色胶囊只覆盖当前分类标签，宽度跟随文字实时变化。 */
                var index = 0;
                radios.forEach(function (radio, i) {
                    if (radio.checked) index = i;
                });
                var target = labels[index];
                if (!target) return;

                var controlRect = control.getBoundingClientRect();
                var labelRect = target.getBoundingClientRect();
                slider.style.left = (labelRect.left - controlRect.left) + 'px';
                slider.style.width = labelRect.width + 'px';
            }

            function parseCsv(text) {
                var input = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
                var rows = [];
                var row = [];
                var field = '';
                var inQuotes = false;

                for (var i = 0; i < input.length; i++) {
                    var ch = input.charAt(i);

                    if (inQuotes) {
                        if (ch === '"') {
                            if (input.charAt(i + 1) === '"') {
                                field += '"';
                                i++;
                            } else {
                                inQuotes = false;
                            }
                        } else {
                            field += ch;
                        }
                    } else if (ch === '"') {
                        inQuotes = true;
                    } else if (ch === ',') {
                        row.push(field);
                        field = '';
                    } else if (ch === '\n') {
                        row.push(field);
                        rows.push(row);
                        row = [];
                        field = '';
                    } else {
                        field += ch;
                    }
                }

                if (field.length || row.length) {
                    row.push(field);
                    rows.push(row);
                }

                return rows.filter(function (cells) {
                    return cells.some(function (cell) {
                        return cell.trim() !== '';
                    });
                });
            }

            function findColumn(headers, names) {
                for (var i = 0; i < names.length; i++) {
                    var index = headers.indexOf(names[i]);
                    if (index !== -1) return index;
                }
                return -1;
            }

            function splitList(value) {
                return String(value == null ? '' : value)
                    .split(/[,，、;；]+/)
                    .map(function (item) { return item.trim(); })
                    .filter(Boolean);
            }

            /* 兼容“马克思，恩格斯”和“马克思&恩格斯”两种写法，统一为合并作者。 */
            function isMergedAuthor(value) {                var text = String(value == null ? '' : value).trim();
                return text === MERGED_AUTHOR ||
                    /马克思\s*[&＆]\s*恩格斯/.test(text) ||
                    /恩格斯\s*[&＆]\s*马克思/.test(text);
            }

            function normalizeAuthorList(rawAuthors) {
                var authors = [];

                rawAuthors.forEach(function (author) {
                    var name = isMergedAuthor(author) ? MERGED_AUTHOR : String(author).trim();
                    if (name && authors.indexOf(name) === -1) authors.push(name);
                });

                var hasMerged = authors.indexOf(MERGED_AUTHOR) !== -1;
                var hasMarx = authors.indexOf('马克思') !== -1;
                var hasEngels = authors.indexOf('恩格斯') !== -1;

                if (hasMerged || (hasMarx && hasEngels)) {
                    authors = authors.filter(function (author) {
                        return author !== '马克思' && author !== '恩格斯';
                    });
                    authors.unshift(MERGED_AUTHOR);
                }

                return authors;
            }

            function normalizeCategory(value) {
                var text = String(value == null ? '' : value).trim();
                if (!text) return LIB.fixedCategories ? '其他' : '';

                /* 保持经典文库原有规则：马克思、恩格斯统一归入一个分类。 */
                if (text === '马克思' || text === '恩格斯' ||
                    /马克思\s*[，,、&＆和与]?\s*恩格斯/.test(text) ||
                    /马克思恩格斯/.test(text)) {
                    return MERGED_AUTHOR;
                }

                if (LIB.fixedCategories && LIB.fixedCategories.indexOf(text) === -1) {
                    return '其他';
                }

                return text;
            }

            function getDownloadDir(category) {
                if (!category) return '';
                if (category === MERGED_AUTHOR) return '马克思&恩格斯';
                return category;
            }

            function stripBookMarks(value) {
                var text = String(value == null ? '' : value).trim();
                if (text.length >= 2 && text.charAt(0) === '《' && text.charAt(text.length - 1) === '》') {
                    return text.slice(1, -1);
                }
                return text;
            }

            function stripOuterQuotes(value) {
                var text = String(value == null ? '' : value).trim();
                if (text.length >= 2 && text.charAt(0) === '“' && text.charAt(text.length - 1) === '”') {
                    return text.slice(1, -1);
                }
                return text;
            }

            function normalizeFormat(value) {
                var format = String(value == null ? '' : value).trim().toLowerCase();
                if (!format) return '';
                return format.charAt(0) === '.' ? format : '.' + format;
            }

            function normalizeBookRow(cells, columns, order) {
                var fileName = String(cells[columns.fileName] || '').trim();
                if (!fileName) return null;

                var formats = splitList(cells[columns.formats]).map(normalizeFormat).filter(Boolean);
                var extension = getFileExtension(fileName);
                if (extension) {
                    fileName = fileName.slice(0, -(extension.length + 1));
                    if (!formats.length) formats.push(normalizeFormat(extension));
                }

                var title = stripBookMarks(cells[columns.title] || fileName);
                var authors = normalizeAuthorList(splitList(cells[columns.authors]));
                if (!authors.length) authors.push('佚名');

                /* 子分类读取“分类”列，但沿用经典文库原有的归类与下载目录规则。 */
                var rawCategory = columns.category !== -1
                    ? String(cells[columns.category] || '').trim()
                    : '';
                var category = normalizeCategory(rawCategory);
                var categories = category ? [category] : [];

                formats = formats.filter(function (format, index) {
                    return formats.indexOf(format) === index;
                });

                if (!title || !formats.length) return null;

                var description = LIB.showDescription === false
                    ? ''
                    : (String(cells[columns.description] || '').trim() || '暂无简介。');
                var quote = LIB.showDescription === false ? '' : stripOuterQuotes(cells[columns.quote]);
                var featuredValue = String(cells[columns.featured] || '').trim();
                var secretValue = columns.secret !== -1
                    ? String(cells[columns.secret] || '').trim()
                    : '';

                return {
                    fileName: fileName,
                    title: title,
                    authors: authors,
                    authorDisplay: authors.join('、'),
                    category: category,
                    categories: categories,
                    downloadDir: getDownloadDir(category),
                    formats: formats,
                    secret: /^(true|1|yes|是)$/i.test(secretValue),
                    featured: /^(true|1|yes|是)$/i.test(featuredValue),
                    description: description,
                    quote: quote,
                    searchTitle: ('《' + title + '》').toLowerCase(),
                    searchDescription: description.toLowerCase(),
                    searchQuote: quote.toLowerCase(),
                    order: order
                };
            }

            function getFileExtension(file) {
                var clean = String(file || '').split(/[?#]/)[0].replace(/\\/g, '/');
                var name = clean.slice(clean.lastIndexOf('/') + 1);
                var dot = name.lastIndexOf('.');
                if (dot <= 0 || dot === name.length - 1) return '';
                return name.slice(dot + 1).toLowerCase();
            }

            function buildBookR2Path(book, format) {
                var parts = ['文库', LIB.dir];
                if (LIB.useCategory && book.downloadDir) parts.push(book.downloadDir);
                parts.push(book.fileName + format);
                return parts.join('/');
            }

            function buildBookFileUrl(book, format) {
                var parts = ['文库', LIB.dir];
                if (LIB.useCategory && book.downloadDir) parts.push(book.downloadDir);
                parts.push(book.fileName + format);
                return R2_BASE + parts.map(encodeURIComponent).join('/');
            }

            function buildCollectionR2Path(collectionName, fileName, format) {
                return ['文库', LIB.dir, '全集', collectionName, fileName + format].join('/');
            }

            function buildCollectionFileUrl(collectionName, fileName, format) {
                return R2_BASE + ['文库', LIB.dir, '全集', collectionName, fileName + format]
                    .map(encodeURIComponent)
                    .join('/');
            }

            function matchesCollection(collection, terms) {
                if (!terms.length) return true;

                var name = collection.name.toLowerCase();
                return terms.every(function (term) {
                    return name.indexOf(term) !== -1;
                });
            }

            function escapeRegExp(value) {
                return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }

            function appendHighlightedText(element, text, terms) {
                if (!terms.length) {
                    element.textContent = text;
                    return;
                }

                var sortedTerms = terms.slice().sort(function (a, b) { return b.length - a.length; });
                var pattern = new RegExp('(' + sortedTerms.map(escapeRegExp).join('|') + ')', 'gi');
                var pieces = String(text).split(pattern);

                pieces.forEach(function (piece) {
                    if (!piece) return;

                    var isHit = sortedTerms.some(function (term) {
                        return piece.toLowerCase() === term.toLowerCase();
                    });

                    if (!isHit) {
                        element.appendChild(document.createTextNode(piece));
                        return;
                    }

                    var mark = document.createElement('mark');
                    mark.className = 'search-hit';
                    mark.textContent = piece;
                    element.appendChild(mark);
                });
            }

            function showSecretBookAlert() {
                var lang = document.documentElement.getAttribute('data-lang') || 'zh-CN';
                var msg = (lang === 'zh-TW' || lang === 'zh-HK')
                    ? '這本書正在審核中，暫不提供下載。'
                    : '这本书正在审核中，暂不提供下载。';
                window.alert(msg);
            }

            /* ===== 保密文献双密码验证弹窗（仅 ENABLE_PRIVATE_KEY_DOWNLOAD === true 时启用） ===== */
            var secretModalState = {
                el: null,
                titleEl: null,
                formatRowEl: null,
                formatSelectEl: null,
                step1Input: null,
                step1Hint: null,
                step2Input: null,
                submitBtn: null,
                statusEl: null,
                lastFocus: null,
                files: []
            };

            function verifyFirstPasscode(raw) {
                var clean = String(raw || '').trim();
                if (!/^\d{3}$/.test(clean)) return false;
                var n = parseInt(clean, 10);
                return (n * 37 + 19) === 26622;
            }

            function getPrivateVerifyRemainingSec() {
                try {
                    var last = Number(window.sessionStorage.getItem(PRIVATE_KEY_COOLDOWN_STORAGE) || 0);
                    if (!last) return 0;
                    var diff = PRIVATE_KEY_COOLDOWN_MS - (Date.now() - last);
                    return diff > 0 ? Math.ceil(diff / 1000) : 0;
                } catch (e) {
                    return 0;
                }
            }

            function markPrivateVerifyAttempt() {
                try {
                    window.sessionStorage.setItem(PRIVATE_KEY_COOLDOWN_STORAGE, String(Date.now()));
                } catch (e) {}
            }

            function closeSecretModal() {
                if (!secretModalState.el || secretModalState.el.hidden) return;
                secretModalState.el.hidden = true;
                document.documentElement.classList.remove('secret-modal-open');
                if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('secret');
                if (secretModalState.lastFocus && typeof secretModalState.lastFocus.focus === 'function') {
                    secretModalState.lastFocus.focus({ preventScroll: true });
                }
            }

            function ensureSecretModal() {
                if (secretModalState.el) return secretModalState.el;
                var wrap = document.createElement('div');
                wrap.className = 'secret-modal';
                wrap.id = 'secretDownloadModal';
                wrap.hidden = true;
                wrap.innerHTML =
                    '<div class="secret-modal-backdrop" data-secret-close></div>' +
                    '<section class="secret-modal-panel" role="dialog" aria-modal="true" aria-labelledby="secretModalTitle">' +
                        '<header class="secret-modal-head">' +
                            '<div>' +
                                '<p class="secret-modal-kicker">保密文献获取验证</p>' +
                                '<h2 class="secret-modal-title" id="secretModalTitle">请输入获取密钥</h2>' +
                            '</div>' +
                            '<button class="secret-modal-close" type="button" aria-label="关闭密钥验证弹窗" data-secret-close>×</button>' +
                        '</header>' +
                        '<p class="secret-modal-book" id="secretModalBook"></p>' +
                        '<form class="secret-modal-form" id="secretModalForm" novalidate>' +
                            '<div class="secret-field" id="secretFormatRow" hidden>' +
                                '<label class="secret-label" for="secretFormatSelect">选择获取格式</label>' +
                                '<select class="secret-input" id="secretFormatSelect"></select>' +
                            '</div>' +
                            '<div class="secret-field">' +
                                '<label class="secret-label" for="secretStep1Input">第一步：前置口令（3 位数字）</label>' +
                                '<input class="secret-input" id="secretStep1Input" type="password" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="请输入 3 位前置口令以解锁密钥框" />' +
                                '<p class="secret-hint" id="secretStep1Hint">通过第一重口令后，方可输入获取密钥并提交验证。</p>' +
                            '</div>' +
                            '<div class="secret-field">' +
                                '<label class="secret-label" for="secretStep2Input">第二步：获取密钥</label>' +
                                '<input class="secret-input" id="secretStep2Input" type="password" autocomplete="off" placeholder="请先通过第一步前置口令" disabled />' +
                            '</div>' +
                            '<div class="secret-modal-actions">' +
                                '<button class="secret-submit-btn" id="secretSubmitBtn" type="submit" disabled>验证并获取</button>' +
                            '</div>' +
                            '<p class="secret-status" id="secretModalStatus" role="status" aria-live="polite" hidden></p>' +
                        '</form>' +
                        '<div class="secret-help-box">' +
                            '<strong>如何获取密钥？</strong>' +
                            '<p>为保障站点长期稳定运行，个别文献采用口令验证方式提供。请加入交流 QQ 群：<button class="secret-qq-copy" type="button" data-copy-qq="1033427048" title="点击复制 QQ 群号">1033427048</button>，查看群公告或联系管理员获取（前置 3 位口令与密钥均在群内同步，本站承诺<strong style="display:inline;margin:0;color:var(--red);">不收取任何费用</strong>）。</p>' +
                        '</div>' +
                    '</section>';

                document.body.appendChild(wrap);
                secretModalState.el = wrap;
                secretModalState.titleEl = wrap.querySelector('#secretModalBook');
                secretModalState.formatRowEl = wrap.querySelector('#secretFormatRow');
                secretModalState.formatSelectEl = wrap.querySelector('#secretFormatSelect');
                secretModalState.step1Input = wrap.querySelector('#secretStep1Input');
                secretModalState.step1Hint = wrap.querySelector('#secretStep1Hint');
                secretModalState.step2Input = wrap.querySelector('#secretStep2Input');
                secretModalState.submitBtn = wrap.querySelector('#secretSubmitBtn');
                secretModalState.statusEl = wrap.querySelector('#secretModalStatus');

                wrap.addEventListener('click', function (event) {
                    var qqBtn = event.target && event.target.closest ? event.target.closest('[data-copy-qq]') : null;
                    if (qqBtn) {
                        var qq = qqBtn.getAttribute('data-copy-qq') || '1033427048';
                        var done = function () {
                            var orig = qqBtn.getAttribute('data-copy-qq') || qq;
                            qqBtn.textContent = '已复制 ✓';
                            window.setTimeout(function () { qqBtn.textContent = orig; }, 1600);
                        };
                        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                            navigator.clipboard.writeText(qq).then(done, function () { window.prompt('请复制 QQ 群号：', qq); });
                        } else {
                            try {
                                var ta = document.createElement('textarea');
                                ta.value = qq;
                                ta.style.position = 'fixed';
                                ta.style.opacity = '0';
                                document.body.appendChild(ta);
                                ta.select();
                                document.execCommand('copy');
                                ta.remove();
                                done();
                            } catch (e) {
                                window.prompt('请复制 QQ 群号：', qq);
                            }
                        }
                        return;
                    }
                    if (event.target && event.target.closest && event.target.closest('[data-secret-close]')) {
                        closeSecretModal();
                    }
                });

                document.addEventListener('keydown', function (event) {
                    if (event.key === 'Escape' && secretModalState.el && !secretModalState.el.hidden) {
                        closeSecretModal();
                    }
                });

                function syncStep2Lock() {
                    var ok = verifyFirstPasscode(secretModalState.step1Input.value);
                    secretModalState.step2Input.disabled = !ok;
                    secretModalState.submitBtn.disabled = !ok;
                    if (ok) {
                        secretModalState.step2Input.placeholder = '请输入真正的获取密钥';
                        secretModalState.step1Hint.textContent = '第一重口令已通过，请输入获取密钥。';
                        secretModalState.step1Hint.classList.add('is-ok');
                    } else {
                        secretModalState.step2Input.value = '';
                        secretModalState.step2Input.placeholder = '请先通过第一步前置口令';
                        secretModalState.step1Hint.textContent = '通过第一重口令后，方可输入获取密钥并提交验证。';
                        secretModalState.step1Hint.classList.remove('is-ok');
                    }
                }

                secretModalState.step1Input.addEventListener('input', function () {
                    secretModalState.statusEl.hidden = true;
                    syncStep2Lock();
                });

                wrap.querySelector('#secretModalForm').addEventListener('submit', function (event) {
                    event.preventDefault();
                    var statusEl = secretModalState.statusEl;
                    statusEl.hidden = true;
                    statusEl.className = 'secret-status';

                    if (!verifyFirstPasscode(secretModalState.step1Input.value)) {
                        statusEl.textContent = '请先正确输入第一重 3 位口令。';
                        statusEl.className = 'secret-status is-err';
                        statusEl.hidden = false;
                        secretModalState.step1Input.focus();
                        return;
                    }

                    var key = secretModalState.step2Input.value.trim();
                    if (!key) {
                        statusEl.textContent = '请输入获取密钥。';
                        statusEl.className = 'secret-status is-err';
                        statusEl.hidden = false;
                        secretModalState.step2Input.focus();
                        return;
                    }

                    var remainSec = getPrivateVerifyRemainingSec();
                    if (remainSec > 0) {
                        statusEl.textContent = '验证次数太快，请 ' + remainSec + ' 秒后再试。';
                        statusEl.className = 'secret-status is-err';
                        statusEl.hidden = false;
                        return;
                    }

                    var chosenPath = secretModalState.files.length > 1
                        ? secretModalState.formatSelectEl.value
                        : (secretModalState.files[0] ? secretModalState.files[0].r2Path : '');
                    if (!chosenPath) return;

                    markPrivateVerifyAttempt();
                    secretModalState.submitBtn.disabled = true;
                    secretModalState.submitBtn.textContent = '验证中…';

                    fetch('/api/private-download', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ path: chosenPath, key: key })
                    })
                        .then(function (res) {
                            if (res.status === 429) {
                                return { ok: false, status: 429, data: { error: '验证次数太快，请 10 秒后再试。' } };
                            }
                            return res.text().then(function (txt) {
                                var data = null;
                                try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
                                return { ok: res.ok, status: res.status, data: data };
                            });
                        })
                        .then(function (result) {
                            if (!result.ok || !result.data || !result.data.ok || !result.data.downloadUrl) {
                                statusEl.textContent = (result.data && result.data.error) || '验证失败，请稍后重试。';
                                statusEl.className = 'secret-status is-err';
                                statusEl.hidden = false;
                                return;
                            }
                            /* 使用同页导航触发 attachment 下载，彻底避免 iOS / macOS Safari 拦截异步弹窗；
                               同时在状态栏提供可点击直链作为兜底。 */
                            statusEl.textContent = '';
                            statusEl.appendChild(document.createTextNode('验证通过，正在开始获取…（链接 10 分钟内有效）'));
                            var directLink = document.createElement('a');
                            directLink.className = 'secret-direct-link';
                            directLink.href = result.data.downloadUrl;
                            directLink.textContent = '若未自动开始，请点此手动获取';
                            statusEl.appendChild(directLink);
                            statusEl.className = 'secret-status is-ok';
                            statusEl.hidden = false;
                            window.location.assign(result.data.downloadUrl);
                        })
                        .catch(function () {
                            statusEl.textContent = '网络异常，请稍后再试。';
                            statusEl.className = 'secret-status is-err';
                            statusEl.hidden = false;
                        })
                        .finally(function () {
                            secretModalState.submitBtn.textContent = '验证并获取';
                            secretModalState.submitBtn.disabled = !verifyFirstPasscode(secretModalState.step1Input.value);
                        });
                });

                return wrap;
            }

            function handleSecretDownloadClick(title, files) {
                if (!ENABLE_PRIVATE_KEY_DOWNLOAD) {
                    showSecretBookAlert();
                    return;
                }
                ensureSecretModal();
                secretModalState.lastFocus = document.activeElement;
                secretModalState.files = files || [];
                secretModalState.titleEl.textContent = '当前文献：《' + title + '》';

                if (secretModalState.files.length > 1) {
                    secretModalState.formatSelectEl.innerHTML = '';
                    secretModalState.files.forEach(function (f) {
                        var opt = document.createElement('option');
                        opt.value = f.r2Path;
                        opt.textContent = f.format + ' 版本';
                        secretModalState.formatSelectEl.appendChild(opt);
                    });
                    secretModalState.formatRowEl.hidden = false;
                } else {
                    secretModalState.formatRowEl.hidden = true;
                }

                secretModalState.step1Input.value = '';
                secretModalState.step2Input.value = '';
                secretModalState.step2Input.disabled = true;
                secretModalState.step2Input.placeholder = '请先通过第一步前置口令';
                secretModalState.submitBtn.disabled = true;
                secretModalState.submitBtn.textContent = '验证并获取';
                secretModalState.step1Hint.textContent = '通过第一重口令后，方可输入获取密钥并提交验证。';
                secretModalState.step1Hint.classList.remove('is-ok');
                secretModalState.statusEl.hidden = true;
                secretModalState.el.hidden = false;
                document.documentElement.classList.add('secret-modal-open');
                if (window.MlmzyModalLock) window.MlmzyModalLock.lock('secret', secretModalState.el);
                secretModalState.step1Input.focus({ preventScroll: true });
            }

            function openDownload(url) {
                var link = document.createElement('a');
                link.href = url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                document.body.appendChild(link);
                link.click();
                link.remove();
            }

            function buildPdfReaderUrl(r2Path, title) {
                var themePref = document.documentElement.getAttribute('data-theme-pref') || '';
                if (themePref !== 'dark' && themePref !== 'light' && themePref !== 'system') {
                    themePref = 'system';
                    try {
                        var saved = window.localStorage.getItem('mlmzy-appearance-theme');
                        if (saved === 'dark' || saved === 'light' || saved === 'system') themePref = saved;
                    } catch (e) {}
                }
                return PDF_READER_BASE +
                    '?file=' + encodeURIComponent(r2Path) +
                    '&title=' + encodeURIComponent(title || '') +
                    '&theme=' + encodeURIComponent(themePref);
            }

            function createDownloadDropdown(book, files) {
                /* 公开书籍统一使用“获取”下拉菜单：.pdf 提供「在线阅读 .pdf」与「下载 .pdf」，其余格式提供「获取 .xxx」 */
                var details = document.createElement('details');
                details.className = 'book-download';

                var summary = document.createElement('summary');
                summary.className = 'book-btn book-btn-primary';
                summary.setAttribute('aria-label', '获取' + book.title);

                var summaryText = document.createElement('span');
                summaryText.textContent = '获取';
                summary.appendChild(summaryText);
                summary.insertAdjacentHTML('beforeend',
                    '<svg class="book-download-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>'
                );

                var menu = document.createElement('div');
                menu.className = 'book-download-menu';

                /* 使用真实 <a> 链接而非 button+JS 弹窗：彻底避免 iOS Safari / 苹果主屏幕 PWA 拦截，并支持长按「下载链接的文件」 */
                function addOption(labelText, ariaText, targetUrlOrFn) {
                    var option = document.createElement('a');
                    var initialUrl = typeof targetUrlOrFn === 'function' ? targetUrlOrFn() : targetUrlOrFn;
                    option.href = initialUrl;
                    option.target = '_blank';
                    option.rel = 'noopener noreferrer';
                    option.setAttribute('aria-label', ariaText);

                    var ext = document.createElement('span');
                    ext.className = 'download-ext';
                    ext.textContent = labelText;
                    option.appendChild(ext);

                    var refreshHref = function () {
                        if (typeof targetUrlOrFn === 'function') {
                            option.href = targetUrlOrFn();
                        }
                    };
                    option.addEventListener('pointerdown', refreshHref);
                    option.addEventListener('click', function () {
                        refreshHref();
                        details.removeAttribute('open');
                        if (window.MlmzyHistory && book && book.title) {
                            var lp = (window.location && window.location.pathname) ? window.location.pathname.replace(/\/?$/, '/') : '/library/';
                            window.MlmzyHistory.record({
                                id: 'book::' + lp + '::' + book.title,
                                type: 'book',
                                title: book.title,
                                url: lp + '?=' + encodeURIComponent(book.title),
                                author: book.authorDisplay || '',
                                meta: (LIB && LIB.title) ? LIB.title : '文库'
                            });
                        }
                    });
                    menu.appendChild(option);
                }

                files.forEach(function (file) {
                    if (file.format === '.pdf') {
                        addOption(
                            '在线阅读 .pdf',
                            '在线阅读' + book.title + '的 .pdf 版本',
                            function () { return buildPdfReaderUrl(file.r2Path, book.title); }
                        );
                        addOption(
                            '下载 .pdf',
                            '下载' + book.title + '的 .pdf 版本',
                            file.url
                        );
                    } else {
                        addOption(
                            '获取 ' + file.format,
                            '获取' + book.title + '的 ' + file.format + ' 版本',
                            file.url
                        );
                    }
                });

                details.appendChild(summary);
                details.appendChild(menu);

                var menuFadeFrame = 0;

                details.addEventListener('toggle', function () {
                    var parentItem = details.closest('.book-item');
                    if (!details.open) {
                        if (parentItem) parentItem.classList.remove('has-open-download');
                        menu.classList.remove('is-flip-up');
                        window.cancelAnimationFrame(menuFadeFrame);
                        menuFadeFrame = 0;
                        menu.style.transition = '';
                        menu.style.opacity = '';
                        return;
                    }

                    Array.prototype.forEach.call(
                        bookList.querySelectorAll('.book-download[open]'),
                        function (other) {
                            if (other !== details) other.removeAttribute('open');
                        }
                    );

                    if (parentItem) parentItem.classList.add('has-open-download');
                    var summaryRect = summary.getBoundingClientRect();
                    var bottomReserve = document.documentElement.getAttribute('data-nav-position') === 'bottom' ? 84 : 24;
                    var spaceBelow = window.innerHeight - summaryRect.bottom - bottomReserve;
                    menu.classList.toggle('is-flip-up', spaceBelow < 120 && summaryRect.top > 150);

                    /* 每次只启动一个淡入 transition，连续开关也不会叠加。 */
                    window.cancelAnimationFrame(menuFadeFrame);
                    menu.style.transition = 'none';
                    menu.style.opacity = '0';
                    void menu.offsetWidth;

                    if (document.documentElement.getAttribute('data-motion') === 'off') {
                        menu.style.opacity = '1';
                        return;
                    }

                    menuFadeFrame = window.requestAnimationFrame(function () {
                        if (!details.open) return;
                        menu.style.transition = 'opacity 0.16s ease';
                        menu.style.opacity = '1';
                    });
                });

                return details;
            }

            /* ===== 封面放大预览弹窗（含简介与引用） ===== */
            var coverLightboxState = {
                el: null,
                panel: null,
                stage: null,
                img: null,
                fallback: null,
                title: null,
                author: null,
                desc: null,
                quote: null,
                closeBtn: null,
                lastFocus: null
            };

            function closeCoverLightbox() {
                if (!coverLightboxState.el || coverLightboxState.el.hidden) return;
                coverLightboxState.el.hidden = true;
                if (coverLightboxState.img) {
                    coverLightboxState.img.removeAttribute('src');
                    coverLightboxState.img.hidden = false;
                }
                if (coverLightboxState.fallback) {
                    coverLightboxState.fallback.hidden = true;
                    coverLightboxState.fallback.innerHTML = '';
                }
                if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('cover-lightbox');
                if (coverLightboxState.lastFocus && typeof coverLightboxState.lastFocus.focus === 'function') {
                    coverLightboxState.lastFocus.focus({ preventScroll: true });
                }
            }

            function ensureCoverLightbox() {
                if (coverLightboxState.el) return coverLightboxState.el;
                var wrap = document.createElement('div');
                wrap.id = 'mlmzyCoverLightbox';
                wrap.className = 'cover-lightbox';
                wrap.setAttribute('role', 'dialog');
                wrap.setAttribute('aria-modal', 'true');
                wrap.setAttribute('aria-labelledby', 'coverLightboxTitle');
                wrap.hidden = true;
                wrap.innerHTML =
                    '<div class="cover-lightbox-backdrop" data-cover-close="1"></div>' +
                    '<div class="cover-lightbox-panel">' +
                        '<button type="button" class="cover-lightbox-close" data-cover-close="1" aria-label="关闭封面预览">×</button>' +
                        '<div class="cover-lightbox-body">' +
                            '<div class="cover-lightbox-stage">' +
                                '<img class="cover-lightbox-img" alt="" decoding="async" />' +
                                '<div class="cover-lightbox-fallback" hidden></div>' +
                            '</div>' +
                            '<div class="cover-lightbox-meta">' +
                                '<h3 class="cover-lightbox-title" id="coverLightboxTitle"></h3>' +
                                '<p class="cover-lightbox-author"></p>' +
                                '<p class="cover-lightbox-desc" hidden></p>' +
                                '<blockquote class="cover-lightbox-quote" hidden></blockquote>' +
                            '</div>' +
                        '</div>' +
                    '</div>';
                document.body.appendChild(wrap);
                coverLightboxState.el = wrap;
                coverLightboxState.panel = wrap.querySelector('.cover-lightbox-panel');
                coverLightboxState.stage = wrap.querySelector('.cover-lightbox-stage');
                coverLightboxState.img = wrap.querySelector('.cover-lightbox-img');
                coverLightboxState.fallback = wrap.querySelector('.cover-lightbox-fallback');
                coverLightboxState.title = wrap.querySelector('.cover-lightbox-title');
                coverLightboxState.author = wrap.querySelector('.cover-lightbox-author');
                coverLightboxState.desc = wrap.querySelector('.cover-lightbox-desc');
                coverLightboxState.quote = wrap.querySelector('.cover-lightbox-quote');
                coverLightboxState.closeBtn = wrap.querySelector('.cover-lightbox-close');

                wrap.addEventListener('click', function (ev) {
                    if (ev.target && ev.target.closest('[data-cover-close]')) closeCoverLightbox();
                });
                document.addEventListener('keydown', function (ev) {
                    if (ev.key === 'Escape' && coverLightboxState.el && !coverLightboxState.el.hidden) {
                        closeCoverLightbox();
                    }
                });
                return wrap;
            }

            function openCoverLightbox(book, coverUrl, placeholderNode) {
                ensureCoverLightbox();
                coverLightboxState.lastFocus = document.activeElement;

                if (coverUrl) {
                    coverLightboxState.img.src = coverUrl;
                    coverLightboxState.img.alt = '《' + book.title + '》封面';
                    coverLightboxState.img.hidden = false;
                    coverLightboxState.fallback.hidden = true;
                    coverLightboxState.fallback.innerHTML = '';
                } else if (placeholderNode) {
                    coverLightboxState.img.removeAttribute('src');
                    coverLightboxState.img.hidden = true;
                    coverLightboxState.fallback.innerHTML = '';
                    var clone = placeholderNode.cloneNode(true);
                    clone.hidden = false;
                    coverLightboxState.fallback.appendChild(clone);
                    coverLightboxState.fallback.hidden = false;
                } else {
                    return;
                }

                coverLightboxState.title.textContent = '《' + book.title + '》';
                coverLightboxState.author.textContent = book.authorDisplay || '';
                coverLightboxState.author.hidden = !book.authorDisplay;

                var hasDesc = LIB.showDescription !== false && !!book.description;
                var hasQuote = LIB.showDescription !== false && !!book.quote;

                if (hasDesc) {
                    coverLightboxState.desc.textContent = book.description;
                    coverLightboxState.desc.hidden = false;
                } else {
                    coverLightboxState.desc.textContent = '';
                    coverLightboxState.desc.hidden = true;
                }

                if (hasQuote) {
                    coverLightboxState.quote.textContent = '“' + book.quote + '”';
                    coverLightboxState.quote.hidden = false;
                } else {
                    coverLightboxState.quote.textContent = '';
                    coverLightboxState.quote.hidden = true;
                }

                coverLightboxState.panel.classList.toggle('has-detail', hasDesc || hasQuote);
                coverLightboxState.el.hidden = false;
                if (window.MlmzyHistory && book && book.title) {
                    var lp = (window.location && window.location.pathname) ? window.location.pathname.replace(/\/?$/, '/') : '/library/';
                    window.MlmzyHistory.record({
                        id: 'book::' + lp + '::' + book.title,
                        type: 'book',
                        title: book.title,
                        url: lp + '?=' + encodeURIComponent(book.title),
                        author: book.authorDisplay || '',
                        meta: (LIB && LIB.title) ? LIB.title : '文库'
                    });
                }
                if (window.MlmzyModalLock) window.MlmzyModalLock.lock('cover-lightbox', coverLightboxState.el);
                if (coverLightboxState.closeBtn) coverLightboxState.closeBtn.focus({ preventScroll: true });
            }

            function createBookCoverElement(book) {
                var wrap = document.createElement('div');
                wrap.className = 'book-cover-wrap';

                var isHtmlOnly = !book.secret && book.formats.indexOf('.html') !== -1 && book.formats.indexOf('.pdf') === -1;
                var placeholder = document.createElement('div');
                placeholder.className = 'book-cover-placeholder' + (isHtmlOnly ? ' is-html' : '');
                var phTag = document.createElement('span');
                phTag.className = 'book-cover-ph-tag';
                phTag.textContent = book.secret ? '保密文献' : (isHtmlOnly ? 'HTML' : '暂无封面');
                var phTitle = document.createElement('span');
                phTitle.className = 'book-cover-ph-title';
                phTitle.textContent = book.title;
                placeholder.appendChild(phTag);
                placeholder.appendChild(phTitle);
                if (!isHtmlOnly && book.authorDisplay) {
                    var phAuthor = document.createElement('span');
                    phAuthor.className = 'book-cover-ph-author';
                    phAuthor.textContent = book.authorDisplay;
                    placeholder.appendChild(phAuthor);
                }

                var coverUrl = getBookCoverUrl(book);
                if (coverUrl) {
                    placeholder.hidden = true;
                    wrap.appendChild(placeholder);
                    var trigger = document.createElement('button');
                    trigger.type = 'button';
                    trigger.className = 'book-cover-trigger';
                    trigger.setAttribute('aria-label', '放大预览《' + book.title + '》封面与简介');

                    var img = document.createElement('img');
                    img.className = 'book-cover-img';
                    img.alt = '《' + book.title + '》封面';
                    img.loading = 'lazy';
                    img.decoding = 'async';
                    img.addEventListener('load', function () {
                        img.classList.add('is-loaded');
                        warmBrowserCoverCache(coverUrl);
                    });
                    img.addEventListener('error', function () {
                        img.remove();
                        placeholder.hidden = false;
                        trigger.classList.add('book-cover-trigger--placeholder');
                        trigger.appendChild(placeholder);
                    });
                    img.src = coverUrl;

                    trigger.appendChild(img);
                    trigger.addEventListener('click', function () {
                        if (img.parentNode === trigger && img.complete && img.naturalWidth > 0) {
                            openCoverLightbox(book, coverUrl, null);
                        } else {
                            openCoverLightbox(book, '', placeholder);
                        }
                    });
                    wrap.appendChild(trigger);
                } else {
                    var phBtn = document.createElement('button');
                    phBtn.type = 'button';
                    phBtn.className = 'book-cover-trigger book-cover-trigger--placeholder';
                    phBtn.setAttribute('aria-label', '查看《' + book.title + '》简介与引用');
                    phBtn.appendChild(placeholder);
                    phBtn.addEventListener('click', function () {
                        openCoverLightbox(book, '', placeholder);
                    });
                    wrap.appendChild(phBtn);
                }

                return wrap;
            }

            function createBookItem(book, terms, category) {
                var li = document.createElement('li');
                li.className = 'book-item';

                if (getActualView() === 'cover') {
                    li.appendChild(createBookCoverElement(book));
                }

                /* 搜索命中简介或引用时自动展开，并播放入场动画。 */
                if (terms.length) {
                    var descMatched = includesAny(book.searchDescription, terms);
                    var quoteMatched = includesAny(book.searchQuote, terms);
                    if (descMatched || quoteMatched) li.classList.add('search-open');
                }

                var info = document.createElement('div');
                info.className = 'book-info';

                var titleLine = document.createElement('div');
                titleLine.className = 'book-title-line';

                var title = document.createElement('h2');
                title.className = 'book-title';

                var titleOpen = document.createElement('span');
                titleOpen.className = 'book-title-mark';
                titleOpen.textContent = '《';
                var titleText = document.createElement('span');
                titleText.className = 'book-title-text';
                appendHighlightedText(titleText, book.title, terms);
                var titleClose = document.createElement('span');
                titleClose.className = 'book-title-mark';
                titleClose.textContent = '》';

                title.appendChild(titleOpen);
                title.appendChild(titleText);
                title.appendChild(titleClose);
                titleLine.appendChild(title);

                if (book.featured) {
                    var badge = document.createElement('span');
                    badge.className = 'book-badge';
                    badge.textContent = '推荐';
                    titleLine.appendChild(badge);
                }

                book.formats.forEach(function (format) {
                    var formatBadge = document.createElement('span');
                    formatBadge.className = 'book-format';
                    formatBadge.textContent = format;
                    titleLine.appendChild(formatBadge);
                });

                var author = document.createElement('p');
                author.className = 'book-author';
                author.textContent = book.authorDisplay;
                author.setAttribute('aria-label', '作者：' + book.authorDisplay);

                var desc = document.createElement('p');
                desc.className = 'book-desc';
                appendHighlightedText(desc, book.description, terms);

                info.appendChild(titleLine);
                info.appendChild(author);

                if (LIB.showDescription !== false) {
                    info.appendChild(desc);

                    if (book.quote) {
                        var quote = document.createElement('blockquote');
                        quote.className = 'book-quote';

                        var quoteOpen = document.createElement('span');
                        quoteOpen.className = 'book-quote-mark';
                        quoteOpen.textContent = '“';
                        var quoteText = document.createElement('span');
                        appendHighlightedText(quoteText, book.quote, terms);
                        var quoteClose = document.createElement('span');
                        quoteClose.className = 'book-quote-mark';
                        quoteClose.textContent = '”';

                        quote.appendChild(quoteOpen);
                        quote.appendChild(quoteText);
                        quote.appendChild(quoteClose);
                        info.appendChild(quote);
                    }
                }

                var actions = document.createElement('div');
                actions.className = 'book-actions';

                /* 极简黄色五角星收藏按钮（位于“获取”按钮左侧） */
                var libPath = (window.location && window.location.pathname) ? window.location.pathname.replace(/\/?$/, '/') : '/library/';
                var libName = (LIB && LIB.title) ? LIB.title : '文库';
                var favId = 'book::' + libPath + '::' + book.title;
                var favUrl = libPath + '?=' + encodeURIComponent(book.title);
                var favBtn = document.createElement('button');
                favBtn.type = 'button';
                favBtn.className = 'mlmzy-fav-btn';
                favBtn.setAttribute('data-fav-id', favId);
                favBtn.setAttribute('data-fav-label', book.title);
                favBtn.innerHTML =
                    '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<polygon points="12 2.6 14.9 8.5 21.4 9.4 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.4 9.1 8.5 12 2.6"></polygon>' +
                    '</svg>';
                var syncThisFav = function () {
                    var active = Boolean(window.MlmzyCollections && window.MlmzyCollections.has(favId));
                    favBtn.classList.toggle('is-active', active);
                    favBtn.setAttribute('aria-pressed', String(active));
                    favBtn.title = active ? ('取消收藏：《' + book.title + '》') : ('收藏：《' + book.title + '》');
                    favBtn.setAttribute('aria-label', favBtn.title);
                };
                syncThisFav();
                favBtn.addEventListener('click', function (ev) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    if (!window.MlmzyCollections) return;
                    window.MlmzyCollections.toggle({
                        id: favId,
                        type: 'book',
                        title: book.title,
                        url: favUrl,
                        author: book.authorDisplay || '',
                        meta: libName
                    });
                });
                actions.appendChild(favBtn);

                var files = book.formats.map(function (format) {
                    return {
                        format: format,
                        url: buildBookFileUrl(book, format),
                        r2Path: buildBookR2Path(book, format)
                    };
                });

                if (book.secret) {
                    var blockedBtn = document.createElement('button');
                    blockedBtn.type = 'button';
                    blockedBtn.className = 'book-btn book-btn-primary';
                    blockedBtn.textContent = '获取';
                    blockedBtn.setAttribute('aria-label', '获取' + book.title);
                    blockedBtn.addEventListener('click', function () {
                        if (window.MlmzyHistory && book && book.title) {
                            var lp = (window.location && window.location.pathname) ? window.location.pathname.replace(/\/?$/, '/') : '/library/';
                            window.MlmzyHistory.record({
                                id: 'book::' + lp + '::' + book.title,
                                type: 'book',
                                title: book.title,
                                url: lp + '?=' + encodeURIComponent(book.title),
                                author: book.authorDisplay || '',
                                meta: (LIB && LIB.title) ? LIB.title : '文库'
                            });
                        }
                        handleSecretDownloadClick(book.title, files);
                    });
                    actions.appendChild(blockedBtn);
                } else if (files.length === 1 && files[0].format !== '.pdf') {
                    var directLink = document.createElement('a');
                    directLink.className = 'book-btn book-btn-primary';
                    directLink.href = files[0].url;
                    directLink.target = '_blank';
                    directLink.rel = 'noopener noreferrer';
                    directLink.textContent = '获取';
                    directLink.setAttribute('aria-label', '获取' + book.title);
                    directLink.addEventListener('click', function () {
                        if (window.MlmzyHistory && book && book.title) {
                            var lp = (window.location && window.location.pathname) ? window.location.pathname.replace(/\/?$/, '/') : '/library/';
                            window.MlmzyHistory.record({
                                id: 'book::' + lp + '::' + book.title,
                                type: 'book',
                                title: book.title,
                                url: lp + '?=' + encodeURIComponent(book.title),
                                author: book.authorDisplay || '',
                                meta: (LIB && LIB.title) ? LIB.title : '文库'
                            });
                        }
                    });
                    actions.appendChild(directLink);
                } else {
                    actions.appendChild(createDownloadDropdown(book, files));
                }

                li.appendChild(info);
                li.appendChild(actions);

                li.addEventListener('mouseenter', function () {
                    if (!hoverMedia.matches || bookList.classList.contains('view-double') || bookList.classList.contains('view-cover') || detailMode !== 'auto') return;
                    activeBookItem = li;
                    li.classList.add('is-expanded');
                    updateBottomSpace();
                });

                li.addEventListener('mouseleave', function () {
                    li.classList.remove('is-expanded');
                    if (activeBookItem === li) {
                        activeBookItem = null;
                        updateBottomSpace();
                    }
                    li.bookBaseHeight = li.getBoundingClientRect().height;
                });

                return li;
            }

            function createCollectionItem(collection, terms) {
                var li = document.createElement('li');
                li.className = 'collection-item';

                var details = document.createElement('div');
                details.className = 'collection-details';

                var summary = document.createElement('button');
                summary.type = 'button';
                summary.className = 'collection-summary';
                summary.setAttribute('aria-expanded', 'false');

                var title = document.createElement('span');
                title.className = 'collection-title';
                appendHighlightedText(title, collection.name, terms);

                var count = document.createElement('span');
                count.className = 'collection-count';
                count.textContent = collection.files.length + ' 个文件';

                var caret = document.createElement('span');
                caret.className = 'collection-caret';
                caret.setAttribute('aria-hidden', 'true');
                caret.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;width:100%;height:100%"><path d="m6 9 6 6 6-6"></path></svg>';

                summary.appendChild(title);
                summary.appendChild(count);
                summary.appendChild(caret);

                var panel = document.createElement('div');
                panel.className = 'collection-panel';
                panel.id = 'collection-panel-' + (++collectionPanelSeq);
                panel.setAttribute('aria-hidden', 'true');
                if ('inert' in panel) panel.inert = true;
                summary.setAttribute('aria-controls', panel.id);

                var panelInner = document.createElement('div');
                panelInner.className = 'collection-panel-inner';

                var files = document.createElement('div');
                files.className = 'collection-files';

                collection.files.forEach(function (file) {
                    var row = document.createElement('div');
                    row.className = 'collection-file';

                    var name = document.createElement('span');
                    name.className = 'collection-file-name';
                    appendHighlightedText(name, file.fileName, terms);

                    var format = document.createElement('span');
                    format.className = 'collection-file-format';
                    format.textContent = file.format;

                    var download;
                    if (file.secret) {
                        download = document.createElement('button');
                        download.type = 'button';
                        download.className = 'book-btn book-btn-primary';
                        download.textContent = '获取';
                        download.setAttribute('aria-label', '获取' + collection.name + '的' + file.fileName + file.format);
                        download.addEventListener('click', function () {
                            handleSecretDownloadClick(file.fileName, [{
                                format: file.format,
                                r2Path: buildCollectionR2Path(collection.name, file.fileName, file.format)
                            }]);
                        });
                    } else if (file.format !== '.pdf') {
                        download = document.createElement('a');
                        download.className = 'book-btn book-btn-primary';
                        download.href = buildCollectionFileUrl(collection.name, file.fileName, file.format);
                        download.target = '_blank';
                        download.rel = 'noopener noreferrer';
                        download.textContent = '获取';
                        download.setAttribute('aria-label', '获取' + collection.name + '的' + file.fileName + file.format);
                    } else {
                        download = createDownloadDropdown(
                            { title: file.fileName },
                            [{
                                format: file.format,
                                url: buildCollectionFileUrl(collection.name, file.fileName, file.format),
                                r2Path: buildCollectionR2Path(collection.name, file.fileName, file.format)
                            }]
                        );
                    }

                    row.appendChild(name);
                    row.appendChild(format);
                    row.appendChild(download);
                    files.appendChild(row);
                });

                details.appendChild(summary);
                panelInner.appendChild(files);
                panel.appendChild(panelInner);
                details.appendChild(panel);
                summary.addEventListener('click', function () {
                    var open = !details.classList.contains('is-open');
                    details.classList.toggle('is-open', open);
                    summary.setAttribute('aria-expanded', String(open));
                    panel.setAttribute('aria-hidden', String(!open));
                    if ('inert' in panel) panel.inert = !open;

                    if (open) {
                        var noMotion = document.documentElement.getAttribute('data-motion') === 'off' ||
                            (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
                        panelInner.style.maxHeight = noMotion ? 'none' : (files.offsetHeight + 'px');
                    } else {
                        if (panelInner.style.maxHeight === 'none') {
                            panelInner.style.maxHeight = files.offsetHeight + 'px';
                            void panelInner.offsetHeight;
                        }
                        panelInner.style.maxHeight = '0px';
                    }
                });
                panelInner.addEventListener('transitionend', function (event) {
                    if (event.target !== panelInner || event.propertyName !== 'max-height') return;
                    if (details.classList.contains('is-open') && panelInner.style.maxHeight !== 'none') {
                        panelInner.style.maxHeight = 'none';
                    }
                });
                li.appendChild(details);

                return li;
            }

            function renderCollections(terms) {
                var filtered = collections.filter(function (collection) {
                    return matchesCollection(collection, terms);
                });

                if (!filtered.length) {
                    statusBox.hidden = false;
                    statusBox.textContent = terms.length
                        ? '没有找到匹配的全集，换个关键词试试。'
                        : '全集正在整理中，敬请期待。';
                    return;
                }

                statusBox.hidden = true;
                statusBox.textContent = '';
                filtered.forEach(function (collection) {
                    bookList.appendChild(createCollectionItem(collection, terms));
                });
            }

            /* 分类与搜索变化时同步地址栏，刷新后仍保留当前位置。 */
            function updateLibraryUrl() {
                var category = getSelectedCategory();
                var path = '/library/';
                if (libraryKey !== 'classic') path += libraryKey + '/';
                if (category && category !== '全部') path += encodeURIComponent(category) + '/';

                var terms = searchInput.value.trim();
                if (terms) path += '?=' + encodeURIComponent(terms);

                try {
                    window.history.replaceState(null, '', path);
                } catch (error) {
                    /* file:// 等环境不支持时忽略 */
                }
            }

            /* 按当前分类和搜索词过滤、排序，然后重建列表节点。 */
            function renderBooks() {
                statusBox.classList.remove('is-loading');
                var category = getSelectedCategory();
                var terms = getSearchTerms();
                updateBookCount();
                setProgressVisible(terms.length === 0);

                resetBottomSpace();
                bookList.innerHTML = '';
                bookList.classList.toggle('is-collection-list', category === '全集');
                viewSwitch.hidden = category === '全集';
                var dtBtn = document.querySelector('.library-detail-toggle');
                if (dtBtn) dtBtn.hidden = (category === '全集');
                searchInput.placeholder = category === '全集'
                    ? '搜索全集名'
                    : '搜索书名、简介或引用 (可用空格分割关键词)';
                searchInput.setAttribute('aria-label', category === '全集'
                    ? '搜索全集名，可用空格分割关键词'
                    : '搜索当前分类中的书名、简介或引用，可用空格分割关键词');
                syncViewClasses();
                lastRenderedActualView = getActualView();

                if (category === '全集') {
                    renderCollections(terms);
                    window.requestAnimationFrame(updateSlider);
                    return;
                }

                var filtered = books.filter(function (book) {
                    var inCategory;
                    if (category === '全部') {
                        inCategory = true;
                    } else {
                        inCategory = book.categories.indexOf(category) !== -1;
                    }
                    return inCategory && matchesSearch(book, terms);
                });

                filtered.sort(function (a, b) {
                    if (terms.length) {
                        var rankDiff = getSearchRank(a, terms) - getSearchRank(b, terms);
                        if (rankDiff) return rankDiff;
                    }
                    if (category === '全部' && a.featured !== b.featured) {
                        return a.featured ? -1 : 1;
                    }
                    return a.order - b.order;
                });

                if (!filtered.length) {
                    statusBox.hidden = false;
                    if (terms.length) {
                        statusBox.textContent = '没有找到匹配的书籍，换个关键词试试。';
                    } else {
                        statusBox.textContent = books.length ? '该分类暂无书籍，敬请期待。' : '文库正在整理中，敬请期待。';
                    }
                    window.requestAnimationFrame(updateSlider);
                    return;
                }

                statusBox.hidden = true;
                statusBox.textContent = '';
                filtered.forEach(function (book) {
                    bookList.appendChild(createBookItem(book, terms, category));
                });
                rememberBookHeights();
                window.requestAnimationFrame(updateSlider);
            }

            function selectInitialCategory() {
                if (!initialCategory) return false;
                var target = (initialCategory === '全部' || initialCategory === '全集')
                    ? initialCategory
                    : normalizeCategory(initialCategory);
                var radio = radios.find(function (item) {
                    return item.value === target;
                });
                if (!radio) return false;
                radio.checked = true;
                updateSlider();
                syncCategorySelect();
                return true;
            }

            function selectFirstAvailableCategory() {
                var current = getSelectedCategory();
                if (current === '全部' && books.length) return;

                var hasCurrent = books.some(function (book) {
                    return book.categories.indexOf(current) !== -1;
                });
                if (hasCurrent) return;

                var firstCategory = CATEGORY_ORDER.find(function (category) {
                    return books.some(function (book) {
                        return book.categories.indexOf(category) !== -1;
                    });
                });
                if (!firstCategory) return;

                var radio = radios.find(function (item) {
                    return item.value === firstCategory;
                });
                if (radio) {
                    radio.checked = true;
                    updateSlider();
                    syncCategorySelect();
                }
            }

            /* 读取主文库 CSV；rowCount 用于页面顶部的收录总数。 */
            async function fetchLibraryBooks(url) {
                var response = await fetch(url + '?t=' + Date.now(), {
                    cache: 'no-store'
                });
                if (!response.ok) throw new Error('HTTP ' + response.status);

                var rows = parseCsv(await response.text());
                if (rows.length < 2) return { books: [], rowCount: 0 };

                var headers = rows[0].map(function (cell) {
                    return cell.trim();
                });

                var columns = {
                    fileName: findColumn(headers, ['文件名']),
                    title: findColumn(headers, ['书名']),
                    authors: findColumn(headers, ['作者']),
                    formats: findColumn(headers, ['格式']),
                    category: findColumn(headers, ['分类']),
                    secret: findColumn(headers, ['是否保密', '保密']),
                    featured: findColumn(headers, ['推荐']),
                    description: findColumn(headers, ['简介']),
                    quote: findColumn(headers, ['引用'])
                };

                /* “分类”“是否保密”列可以缺省；隐藏简介/引用的文库也允许缺这两列。 */
                Object.keys(columns).forEach(function (key) {
                    if (key === 'category' || key === 'secret') return;
                    if (LIB.showDescription === false && (key === 'description' || key === 'quote')) return;
                    if (columns[key] === -1) {
                        throw new Error('文库 CSV 缺少列：' + key);
                    }
                });

                var books = rows.slice(1).map(function (cells, order) {
                    return normalizeBookRow(cells, columns, order);
                }).filter(Boolean);

                return { books: books, rowCount: rows.length - 1 };
            }

            /* 读取全集 CSV，按“全集名”分组；每行代表全集中的一个文件。 */
            async function fetchCollections(url) {
                var response = await fetch(url + '?t=' + Date.now(), {
                    cache: 'no-store'
                });
                if (!response.ok) throw new Error('HTTP ' + response.status);

                var rows = parseCsv(await response.text());
                if (rows.length < 2) return { collections: [], rowCount: 0 };

                var headers = rows[0].map(function (cell) {
                    return cell.trim();
                });
                var nameIndex = findColumn(headers, ['全集名']);
                var fileNameIndex = findColumn(headers, ['文件名']);
                var formatIndex = findColumn(headers, ['后缀', '格式']);
                var secretIndex = findColumn(headers, ['是否保密', '保密']);
                if (nameIndex === -1 || fileNameIndex === -1 || formatIndex === -1) {
                    throw new Error('全集 CSV 缺少列：全集名、文件名或后缀');
                }

                var collections = [];
                var byName = Object.create(null);

                rows.slice(1).forEach(function (cells) {
                    var collectionName = String(cells[nameIndex] || '').trim();
                    var fileName = String(cells[fileNameIndex] || '').trim();
                    var format = normalizeFormat(cells[formatIndex]);
                    if (!collectionName || !fileName) return;

                    var extension = getFileExtension(fileName);
                    if (extension) {
                        fileName = fileName.slice(0, -(extension.length + 1));
                        if (!format) format = normalizeFormat(extension);
                    }
                    if (!format) return;

                    var collection = byName[collectionName];
                    if (!collection) {
                        collection = {
                            name: collectionName,
                            files: [],
                            order: collections.length
                        };
                        byName[collectionName] = collection;
                        collections.push(collection);
                    }

                    var duplicate = collection.files.some(function (file) {
                        return file.fileName === fileName && file.format === format;
                    });
                    if (!duplicate) {
                        var isSecret = secretIndex !== -1 &&
                            /^(true|1|yes|是)$/i.test(String(cells[secretIndex] || '').trim());
                        collection.files.push({ fileName: fileName, format: format, secret: isSecret });
                    }
                });

                return { collections: collections, rowCount: rows.length - 1 };
            }

            async function fetchRowCount(url) {
                try {
                    var response = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
                    if (!response.ok) return 0;
                    var rows = parseCsv(await response.text());
                    return Math.max(0, rows.length - 1);
                } catch (error) {
                    return 0;
                }
            }

            async function loadSiteTotal() {
                var keys = Object.keys(LIBRARIES);
                var counts = await Promise.all(keys.map(function (key) {
                    var library = LIBRARIES[key];
                    var requests = [fetchRowCount(library.config)];
                    if (library.collections) {
                        requests.push(fetchRowCount(library.collections));
                    }
                    return Promise.all(requests).then(function (values) {
                        return values.reduce(function (sum, value) { return sum + value; }, 0);
                    });
                }));
                siteTotalBookCount = counts.reduce(function (sum, value) { return sum + value; }, 0);
                updateBookCount();
            }

            function updateBookCount() {
                var label = document.getElementById('libraryBookCount');
                if (!label) return;

                var category = getSelectedCategory();
                var categoryText = '';
                if (category === '全集') {
                    var totalFiles = collections.reduce(function (sum, c) { return sum + c.files.length; }, 0);
                    categoryText = formatCount(collections.length) + ' 部（' + formatCount(totalFiles) + ' 卷）';
                } else if (category === '全部') {
                    categoryText = formatCount(books.length) + ' 本';
                } else {
                    var categoryCount = books.filter(function (book) {
                        return book.categories.indexOf(category) !== -1;
                    }).length;
                    categoryText = formatCount(categoryCount) + ' 本';
                }

                label.textContent = '本文库 ' + formatCount(totalBookCount) + ' 本 | 此分类 ' +
                    categoryText + ' | 总收录 ' +
                    (siteTotalBookCount ? formatCount(siteTotalBookCount) : '—') + ' 本';
            }

            /* 子分类来自 CSV 的“分类”列；经典文库沿用原有固定分类顺序。 */
            function buildCategories() {
                var seen = Object.create(null);
                var categoryNames = [];

                if (LIB.fixedCategories) {
                    categoryNames = LIB.fixedCategories.slice();
                } else {
                    books.forEach(function (book) {
                        if (!book.category || seen[book.category]) return;
                        seen[book.category] = true;
                        categoryNames.push(book.category);
                    });
                }

                CATEGORIES = ['全部'].concat(categoryNames);
                if (collections.length) CATEGORIES.push('全集');
                CATEGORY_ORDER = CATEGORIES.slice(1);

                control.innerHTML = '';
                authorSelect.innerHTML = '';

                if (CATEGORIES.length <= 1) {
                    control.hidden = true;
                    authorSelectWrap.hidden = true;
                    radios = [];
                    labels = [];
                    slider = null;
                    return;
                }

                control.hidden = false;
                authorSelectWrap.hidden = false;

                slider = document.createElement('span');
                slider.className = 'slider';
                slider.id = 'slider';
                control.appendChild(slider);

                radios = [];
                labels = [];

                CATEGORIES.forEach(function (category, index) {
                    var input = document.createElement('input');
                    input.type = 'radio';
                    input.name = 'library-category';
                    input.id = 'library-category-' + index;
                    input.value = category;
                    input.checked = index === 0;

                    var label = document.createElement('label');
                    label.setAttribute('for', input.id);
                    label.textContent = category;

                    control.appendChild(input);
                    control.appendChild(label);
                    radios.push(input);
                    labels.push(label);

                    var option = document.createElement('option');
                    option.value = category;
                    option.textContent = category;
                    authorSelect.appendChild(option);
                });

                window.requestAnimationFrame(updateSlider);
            }

            async function loadBooks() {
                /* 两个 CSV 并行加载；全集为空或缺失时不影响主文库。 */
                statusBox.hidden = false;
                statusBox.classList.add('is-loading');
                statusBox.textContent = '正在加载文库…';
                resetBottomSpace();
                bookList.innerHTML = '';

                try {
                    var requests = [fetchLibraryBooks(LIBRARY_CONFIG_URL)];
                    if (COLLECTION_CONFIG_URL) {
                        requests.push(fetchCollections(COLLECTION_CONFIG_URL).catch(function (error) {
                            console.warn('全集配置加载失败:', error);
                            return { collections: [], rowCount: 0 };
                        }));
                    } else {
                        requests.push(Promise.resolve({ collections: [], rowCount: 0 }));
                    }
                    if (desiredView === 'cover') {
                        requests.push(loadCoverManifest());
                    }

                    var results = await Promise.all(requests);

                    books = results[0].books;
                    collections = results[1].collections;
                    totalBookCount = results[0].rowCount + (COLLECTION_CONFIG_URL ? results[1].rowCount : 0);

                    buildCategories();

                    if (!initialSelectionDone) {
                        if (!selectInitialCategory()) selectFirstAvailableCategory();
                        initialSelectionDone = true;
                    }

                    syncCategorySelect();
                    renderBooks();
                    updateLibraryUrl();
                } catch (error) {
                    console.error('文库配置加载失败:', error);
                    resetBottomSpace();
                    bookList.innerHTML = '';
                    statusBox.hidden = false;
                    statusBox.classList.remove('is-loading');
                    statusBox.textContent = '文库配置加载失败，请尝试刷新网页。';
                }
            }

            control.addEventListener('change', function (event) {
                if (!event.target.matches('input[name="library-category"]')) return;
                updateSlider();
                syncCategorySelect();
                updateLibraryUrl();
                renderBooks();
            });

            authorSelect.addEventListener('change', function () {
                var radio = radios.find(function (item) {
                    return item.value === authorSelect.value;
                });
                if (!radio) return;

                radio.checked = true;
                updateSlider();
                updateLibraryUrl();
                renderBooks();
            });

            if (librarySource) {
                librarySource.addEventListener('change', function () {
                    var key = librarySource.value;
                    if (!LIBRARIES[key] || key === libraryKey) return;
                    window.location.href = key === 'classic'
                        ? '/library/'
                        : '/library/' + encodeURIComponent(key) + '/';
                });
            }

            searchInput.addEventListener('input', function () {
                searchClear.hidden = !searchInput.value;
                updateLibraryUrl();
                renderBooks();
            });

            searchInput.addEventListener('keydown', function (event) {
                if (event.key !== 'Escape' || !searchInput.value) return;
                searchInput.value = '';
                searchClear.hidden = true;
                syncAllLibHref();
                updateLibraryUrl();
                renderBooks();
            });

            searchClear.addEventListener('click', function () {
                searchInput.value = '';
                searchClear.hidden = true;
                searchInput.focus();
                syncAllLibHref();
                updateLibraryUrl();
                renderBooks();
            });

            viewButtons.forEach(function (button) {
                button.addEventListener('click', function () {
                    var mode = button.getAttribute('data-view');
                    desiredView = (mode === 'double' || mode === 'cover') ? mode : 'single';
                    saveViewPref(desiredView);
                    applyViewMode();
                });
            });

            window.addEventListener('resize', updateSlider);
            window.addEventListener('resize', fitLibraryTitle);
            window.addEventListener('resize', function () {
                resetBottomSpace();
                window.requestAnimationFrame(rememberBookHeights);
            });
            window.addEventListener('load', updateSlider);

            if (typeof window.ResizeObserver === 'function') {
                new window.ResizeObserver(function () {
                    window.requestAnimationFrame(updateSlider);
                }).observe(control);
            }

            function closeDownloadMenus() {
                Array.prototype.forEach.call(
                    bookList.querySelectorAll('.book-download[open]'),
                    function (download) {
                        download.removeAttribute('open');
                    }
                );
            }

            document.addEventListener('click', function (event) {
                Array.prototype.forEach.call(
                    bookList.querySelectorAll('.book-download[open]'),
                    function (download) {
                        if (!download.contains(event.target)) download.removeAttribute('open');
                    }
                );
            });

            document.addEventListener('keydown', function (event) {
                if (event.key === 'Escape') closeDownloadMenus();
            });

            window.addEventListener('scroll', closeDownloadMenus, { passive: true });
            window.addEventListener('wheel', closeDownloadMenus, { passive: true });

            function syncDetailVisibilityOnModeChange() {
                syncDetailToggleUI();
            }

            if (hoverMedia.addEventListener) {
                hoverMedia.addEventListener('change', function () {
                    resetBottomSpace();
                    syncDetailVisibilityOnModeChange();
                });
            } else if (hoverMedia.addListener) {
                hoverMedia.addListener(function () {
                    resetBottomSpace();
                    syncDetailVisibilityOnModeChange();
                });
            }

            if (narrowMedia.addEventListener) {
                narrowMedia.addEventListener('change', function () {
                    applyViewMode();
                    syncDetailVisibilityOnModeChange();
                });
            } else if (narrowMedia.addListener) {
                narrowMedia.addListener(function () {
                    applyViewMode();
                    syncDetailVisibilityOnModeChange();
                });
            }

            if (threeColMedia.addEventListener) {
                threeColMedia.addEventListener('change', applyViewMode);
            } else if (threeColMedia.addListener) {
                threeColMedia.addListener(applyViewMode);
            }

            applyViewMode();
            syncCategorySelect();
            updateSlider();
            fitLibraryTitle();
            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(function () {
                    window.requestAnimationFrame(fitLibraryTitle);
                });
            }
            if (typeof window.MutationObserver === 'function') {
                new window.MutationObserver(function () {
                    window.requestAnimationFrame(fitLibraryTitle);
                }).observe(document.documentElement, {
                    attributes: true,
                    attributeFilter: ['data-font']
                });
            }
            loadSiteTotal();
            loadBooks().then(function () {
                loadDownloadStats();
            });

            if (progressSection && typeof window.IntersectionObserver === 'function') {
                new window.IntersectionObserver(function (entries) {
                    if (entries.some(function (entry) { return entry.isIntersecting; })) {
                        animateProgress();
                    }
                }, { threshold: 0.2 }).observe(progressSection);
            }
        })();
