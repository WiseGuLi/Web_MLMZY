/* 本站导航与检索：全站文库 + 文章搜索 */
(function () {
    'use strict';

    var LIBRARIES = [
        {
            key: 'classic',
            title: '马列毛经典文库',
            config: '/data/文库/马列毛经典文库.csv',
            collections: '/data/文库/马列毛经典文库_全集.csv',
            useCategory: true,
            fixed: ['马克思 & 恩格斯', '列宁', '斯大林', '毛泽东', '其他']
        },
        { key: 'literature', title: '文学类文库', config: '/data/文库/文学类文库.csv', useCategory: false },
        { key: 'non-zh', title: '非汉语文库', config: '/data/文库/非汉语文库.csv', useCategory: true },
        { key: 'historical', title: '历史书籍文库', config: '/data/文库/历史书籍文库.csv', useCategory: true },
        { key: 'other', title: '其他文库', config: '/data/文库/其他文库.csv', useCategory: true },
        { key: 'mao-story', title: '[专题]毛泽东的故事', config: '/data/文库/[专题]毛泽东的故事.csv', useCategory: false }
    ];
    var ARTICLE_CONFIG = '/data/文章.csv';
    var QUOTE_CONFIG = '/data/箴言.csv';
    var WEBSITE_CONFIG = '/data/资源/网站.csv';
    var VIDEO_CONFIG = '/data/资源/视频.csv';
    var MEDIA_CONFIG = '/data/资源/新闻媒体.csv';
    var DATABASE_CONFIG = '/data/资源/资料库.csv';
    var VIDEO_CATEGORIES = ['网站宣传片', '知识科普'];
    var MERGED = '马克思 & 恩格斯';

    var input = document.getElementById('siteSearchInput');
    var clearButton = document.getElementById('siteSearchClear');
    var status = document.getElementById('siteSearchStatus');
    var results = document.getElementById('siteSearchResults');
    var empty = document.getElementById('siteSearchEmpty');
    var typeButtons = Array.prototype.slice.call(document.querySelectorAll('.navigation-type'));
    var libraryCount = document.getElementById('libraryTypeCount');
    var articleCount = document.getElementById('articleTypeCount');
    var quoteCount = document.getElementById('quoteTypeCount');
    var websiteCount = document.getElementById('websiteTypeCount');
    var videoCount = document.getElementById('videoTypeCount');
    var mediaCount = document.getElementById('mediaTypeCount');
    var databaseCount = document.getElementById('databaseTypeCount');
    var dataNote = document.getElementById('navigationDataNote');

    var books = [];
    var articles = [];
    var quotes = [];
    var websites = [];
    var videos = [];
    var medias = [];
    var databases = [];
    var activeType = 'library';
    var userPickedType = false;
    var activePanel = 'nav';
    var panelButtons = Array.prototype.slice.call(document.querySelectorAll('[data-navigation-panel]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('[data-navigation-panel-content]'));

    function safeDecode(value) {
        try {
            return decodeURIComponent(value);
        } catch (error) {
            return String(value || '');
        }
    }

    function stripBookMarks(value) {
        var text = String(value == null ? '' : value).trim();
        if (text.length >= 2 && text.charAt(0) === '《' && text.charAt(text.length - 1) === '》') {
            return text.slice(1, -1);
        }
        return text;
    }

    function parseCsv(text) {
        var source = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
        var rows = [];
        var row = [];
        var field = '';
        var quoted = false;

        for (var i = 0; i < source.length; i++) {
            var ch = source.charAt(i);
            if (quoted) {
                if (ch === '"') {
                    if (source.charAt(i + 1) === '"') {
                        field += '"';
                        i++;
                    } else {
                        quoted = false;
                    }
                } else {
                    field += ch;
                }
            } else if (ch === '"') {
                quoted = true;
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
            return cells.some(function (cell) { return String(cell).trim() !== ''; });
        });
    }

    function findColumn(headers, names) {
        for (var i = 0; i < names.length; i++) {
            var index = headers.indexOf(names[i]);
            if (index !== -1) return index;
        }
        return -1;
    }

    function normalizeCategory(raw, library) {
        var text = String(raw == null ? '' : raw).trim();
        if (!text) return library.key === 'classic' ? '其他' : '';
        if (library.key === 'classic') {
            if (text === '马克思' || text === '恩格斯' ||
                /马克思\s*[，,、&＆和与]?\s*恩格斯/.test(text) ||
                /马克思恩格斯/.test(text)) {
                return MERGED;
            }
            if (library.fixed.indexOf(text) === -1) return '其他';
        }
        return text;
    }

    function fetchText(url) {
        return fetch(url + '?t=' + Date.now(), { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) return '';
                return response.text();
            })
            .catch(function () {
                return '';
            });
    }

    function loadBooks() {
        return Promise.all(LIBRARIES.map(function (library) {
            var mainReq = fetchText(library.config).then(function (text) {
                if (!text) return [];
                var rows = parseCsv(text);
                if (rows.length < 2) return [];
                var headers = rows[0].map(function (cell) { return cell.trim(); });
                var titleIndex = findColumn(headers, ['书名', '标题']);
                var authorIndex = findColumn(headers, ['作者']);
                var categoryIndex = findColumn(headers, ['分类']);
                var descriptionIndex = findColumn(headers, ['简介']);
                var quoteIndex = findColumn(headers, ['引用']);
                if (titleIndex === -1) return [];

                return rows.slice(1).map(function (cells) {
                    var title = stripBookMarks(cells[titleIndex]);
                    if (!title) return null;
                    return {
                        title: title,
                        author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                        category: (library.useCategory && categoryIndex !== -1) ? normalizeCategory(cells[categoryIndex], library) : '',
                        description: descriptionIndex === -1 ? '' : String(cells[descriptionIndex] || '').trim(),
                        quote: quoteIndex === -1 ? '' : String(cells[quoteIndex] || '').trim(),
                        library: library
                    };
                }).filter(Boolean);
            });
            if (!library.collections) return mainReq;
            var colReq = fetchText(library.collections).then(function (text) {
                if (!text) return [];
                var rows = parseCsv(text);
                if (rows.length < 2) return [];
                var headers = rows[0].map(function (cell) { return cell.trim(); });
                var colIndex = findColumn(headers, ['全集名']);
                var fileIndex = findColumn(headers, ['文件名']);
                if (colIndex === -1) return [];
                var seenCol = Object.create(null);
                var items = [];
                rows.slice(1).forEach(function (cells) {
                    var colName = String(cells[colIndex] || '').trim();
                    var fileName = fileIndex === -1 ? '' : String(cells[fileIndex] || '').trim();
                    if (!colName) return;
                    if (!seenCol[colName]) {
                        seenCol[colName] = {
                            title: colName,
                            author: '',
                            category: '全集',
                            description: fileName ? ('收录卷目含：' + fileName) : '全集文献合集',
                            quote: '',
                            library: library,
                            isCollection: true,
                            extraSearch: fileName
                        };
                        items.push(seenCol[colName]);
                    } else if (fileName) {
                        seenCol[colName].extraSearch += ' ' + fileName;
                    }
                });
                return items;
            });
            return Promise.all([mainReq, colReq]).then(function (pair) {
                return pair[0].concat(pair[1]);
            });
        })).then(function (groups) {
            books = groups.reduce(function (all, group) { return all.concat(group); }, []);
        });
    }

    function loadArticles() {
        return fetchText(ARTICLE_CONFIG).then(function (text) {
            if (!text) return;
            var rows = parseCsv(text);
            if (rows.length < 2) return;
            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var titleIndex = findColumn(headers, ['文章名', '标题']);
            var categoryIndex = findColumn(headers, ['分类']);
            var authorIndex = findColumn(headers, ['作者']);
            var tagsIndex = findColumn(headers, ['标签', 'tag', 'tags']);
            var publishedIndex = findColumn(headers, ['刊登日期', '日期']);
            if (titleIndex === -1 || categoryIndex === -1) return;

            articles = rows.slice(1).map(function (cells) {
                var title = String(cells[titleIndex] || '').trim();
                var category = String(cells[categoryIndex] || '').trim();
                if (!title || !category) return null;
                return {
                    title: title,
                    category: category,
                    author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                    tags: tagsIndex === -1 ? '' : String(cells[tagsIndex] || '').trim(),
                    published: publishedIndex === -1 ? '' : String(cells[publishedIndex] || '').trim()
                };
            }).filter(Boolean);
        });
    }

    function loadQuotes() {
        return fetchText(QUOTE_CONFIG).then(function (text) {
            if (!text) return;
            var rows = parseCsv(text);
            if (rows.length < 2) return;
            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var textIndex = findColumn(headers, ['箴言', '内容']);
            var sourceIndex = findColumn(headers, ['来源', '出处', '作者']);
            if (textIndex === -1) return;

            quotes = rows.slice(1).map(function (cells) {
                var content = String(cells[textIndex] || '').trim();
                if (!content) return null;
                return {
                    text: content,
                    source: sourceIndex === -1 ? '' : String(cells[sourceIndex] || '').trim()
                };
            }).filter(Boolean);
        });
    }

    function resourceAccessLabel(value) {
        var text = String(value == null ? '' : value).trim();
        if (!text) return '';
        if (/^(true|1|yes|是|可访问|能)$/i.test(text)) return '中国大陆可访问';
        if (/^(false|0|no|否|不可访问|不能)$/i.test(text)) return '中国大陆可能无法访问';
        return '';
    }

    function loadResourceCsv(configUrl, nameHeaders, targetSetter) {
        return fetchText(configUrl).then(function (text) {
            if (!text) return;
            var rows = parseCsv(text);
            if (rows.length < 2) return;
            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var nameIndex = findColumn(headers, nameHeaders);
            if (nameIndex === -1) nameIndex = 0;
            var descIndex = findColumn(headers, ['简介', '描述']);
            var urlIndex = findColumn(headers, ['网址', '链接', '地址']);
            var accessIndex = findColumn(headers, ['可访问性']);
            if (urlIndex === -1) return;
            targetSetter(rows.slice(1).map(function (cells) {
                var name = String(cells[nameIndex] || '').trim();
                if (!name) return null;
                return {
                    name: name,
                    description: descIndex === -1 ? '' : String(cells[descIndex] || '').trim(),
                    url: String(cells[urlIndex] || '').trim(),
                    access: accessIndex === -1 ? '' : resourceAccessLabel(cells[accessIndex])
                };
            }).filter(Boolean));
        });
    }

    function extractUrl(value) {
        var match = String(value || '').match(/https?:\/\/[^\s，。；;、<>"]+/i);
        return match ? match[0].replace(/[),.;，。；、]+$/, '') : '';
    }

    function cleanVideoTitle(value) {
        return String(value || '').replace(/[【】\[\]]/g, ' ').replace(/[“”"']/g, '').replace(/\s+/g, ' ').trim();
    }

    function loadVideos() {
        return fetchText(VIDEO_CONFIG).then(function (text) {
            if (!text) return;
            var rows = parseCsv(text);
            if (!rows.length) return;
            var headers = rows[0].map(function (cell) { return String(cell || '').trim(); });
            var lowerHeaders = headers.map(function (h) { return h.toLowerCase(); });
            var nameIndex = findColumn(lowerHeaders, ['视频名称', '名称', '标题', '视频标题', 'title', 'name']);
            var urlIndex = findColumn(lowerHeaders, ['视频链接', '链接', '地址', '视频地址', 'url', 'link']);
            var categoryIndex = findColumn(lowerHeaders, ['分类', '类别', '栏目', '视频分类', 'category']);
            var result = [];
            var seen = Object.create(null);
            function add(title, url, category) {
                var cleanUrl = extractUrl(url);
                if (!cleanUrl) return;
                var cleanCat = String(category || '').trim();
                if (VIDEO_CATEGORIES.indexOf(cleanCat) === -1) cleanCat = VIDEO_CATEGORIES[0];
                var key = cleanUrl + '|' + cleanCat;
                if (seen[key]) return;
                seen[key] = true;
                result.push({
                    title: cleanVideoTitle(title) || 'B 站视频',
                    category: cleanCat,
                    url: cleanUrl
                });
            }
            if (nameIndex !== -1 && urlIndex !== -1) {
                for (var r = 1; r < rows.length; r++) {
                    add(rows[r][nameIndex], rows[r][urlIndex], categoryIndex === -1 ? VIDEO_CATEGORIES[0] : rows[r][categoryIndex]);
                }
            } else {
                for (var rowIndex = 1; rowIndex < rows.length; rowIndex++) {
                    var cells = rows[rowIndex];
                    for (var col = 0; col < cells.length; col++) {
                        var cat = headers[col];
                        if (VIDEO_CATEGORIES.indexOf(cat) === -1) continue;
                        var cell = String(cells[col] || '').trim();
                        var url = extractUrl(cell);
                        if (!url) continue;
                        add(cell.replace(url, ''), url, cat);
                    }
                }
            }
            videos = result;
        });
    }

    function getTerms() {
        return input.value.trim().toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
    }

    function updateSearchUrl() {
        if (activePanel !== 'search') {
            try {
                window.history.replaceState(null, '', window.location.pathname);
            } catch (error) {
                /* 忽略不支持 history 的环境 */
            }
            return;
        }

        var parts = ['=' + encodeURIComponent(input.value.trim())];
        if (activeType !== 'library') parts.push('type=' + activeType);
        try {
            window.history.replaceState(null, '', window.location.pathname + '?' + parts.join('&'));
        } catch (error) {
            /* 忽略不支持 history 的环境 */
        }
    }

    function setPanel(panel, updateUrl) {
        activePanel = panel === 'search' ? 'search' : 'nav';
        panelButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-navigation-panel') === activePanel));
        });
        panels.forEach(function (section) {
            section.hidden = section.getAttribute('data-navigation-panel-content') !== activePanel;
        });
        if (updateUrl) updateSearchUrl();
    }

    function bookHref(book) {
        var path = '/library/';
        if (book.library.key !== 'classic') path += book.library.key + '/';
        if ((book.library.useCategory || book.isCollection) && book.category) {
            path += encodeURIComponent(book.category) + '/';
        }
        return path + '?=' + encodeURIComponent(book.title);
    }

    function articleHref(article) {
        return '/article/' + encodeURIComponent(article.category) + '/' + encodeURIComponent(article.title);
    }

    function titleScore(title, terms, rawQuery) {
        var lower = String(title || '').toLowerCase();
        if (!lower) return 0;
        if (rawQuery && lower === rawQuery) return 5;
        if (rawQuery && lower.indexOf(rawQuery) === 0) return 4;
        if (rawQuery && lower.indexOf(rawQuery) !== -1) return 3;
        if (terms.every(function (term) { return lower.indexOf(term) !== -1; })) return 2;
        if (terms.some(function (term) { return lower.indexOf(term) !== -1; })) return 1;
        return 0;
    }

    function bookScore(book, terms, rawQuery) {
        var haystack = [
            book.title,
            book.author,
            book.category,
            book.description,
            book.quote,
            book.extraSearch || '',
            book.library.title
        ].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(book.title, terms, rawQuery);
    }

    function articleScore(article, terms, rawQuery) {
        var haystack = [article.title, article.author, article.category, article.tags || ''].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(article.title, terms, rawQuery);
    }

    function quoteScore(quote, terms, rawQuery) {
        var haystack = [quote.text, quote.source].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(quote.text, terms, rawQuery);
    }

    function resourceScore(item, terms, rawQuery) {
        var haystack = [item.name, item.description, item.url, item.access].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(item.name, terms, rawQuery);
    }

    function videoScore(video, terms, rawQuery) {
        var haystack = [video.title, video.category, video.url].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(video.title, terms, rawQuery);
    }

    function filterAndRank(list, scorer, terms, rawQuery) {
        return list.map(function (item, index) {
            return { item: item, score: scorer(item, terms, rawQuery), index: index };
        }).filter(function (entry) {
            return entry.score >= 0;
        }).sort(function (a, b) {
            if (b.score !== a.score) return b.score - a.score;
            return a.index - b.index;
        }).map(function (entry) {
            return entry.item;
        });
    }

    function setType(type) {
        activeType = type;
        userPickedType = true;
        typeButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === type));
        });
        updateSearchUrl();
        render();
    }

    function makeMeta(texts) {
        var meta = document.createElement('div');
        meta.className = 'navigation-result-meta';
        texts.filter(Boolean).forEach(function (text) {
            var span = document.createElement('span');
            span.textContent = text;
            meta.appendChild(span);
        });
        return meta;
    }

    function renderBook(book) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var link = document.createElement('a');
        link.className = 'navigation-result-title';
        link.href = bookHref(book);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = book.title;

        main.appendChild(link);
        main.appendChild(makeMeta([
            '文库：' + book.library.title,
            book.category ? '分类：' + book.category : '',
            book.author ? '作者：' + book.author : ''
        ]));

        if (book.description) {
            var desc = document.createElement('p');
            desc.className = 'navigation-result-desc';
            desc.textContent = book.description;
            main.appendChild(desc);
        }

        var go = document.createElement('span');
        go.className = 'navigation-result-go';
        go.setAttribute('aria-hidden', 'true');
        go.textContent = '↗';

        item.appendChild(main);
        item.appendChild(go);
        return item;
    }

    function renderArticle(article) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var link = document.createElement('a');
        link.className = 'navigation-result-title';
        link.href = articleHref(article);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = article.title;

        main.appendChild(link);
        main.appendChild(makeMeta([
            '分类：' + article.category,
            article.author ? '作者：' + article.author : '',
            article.published ? '刊登：' + article.published : ''
        ]));

        var go = document.createElement('span');
        go.className = 'navigation-result-go';
        go.setAttribute('aria-hidden', 'true');
        go.textContent = '↗';

        item.appendChild(main);
        item.appendChild(go);
        return item;
    }

    function renderQuote(quote) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var title = document.createElement('div');
        title.className = 'navigation-result-title';
        title.textContent = '“' + quote.text + '”';

        main.appendChild(title);
        if (quote.source) {
            main.appendChild(makeMeta(['来源：' + quote.source]));
        }

        item.appendChild(main);
        return item;
    }

    function renderResource(resItem, categoryLabel) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var isUrl = /^https?:\/\//i.test(resItem.url || '');
        var titleEl = document.createElement(isUrl ? 'a' : 'div');
        titleEl.className = 'navigation-result-title';
        titleEl.textContent = resItem.name;
        if (isUrl) {
            titleEl.href = resItem.url;
            titleEl.target = '_blank';
            titleEl.rel = 'noopener noreferrer';
        }
        main.appendChild(titleEl);
        main.appendChild(makeMeta([categoryLabel, resItem.access || '']));

        if (resItem.description) {
            var desc = document.createElement('p');
            desc.className = 'navigation-result-desc';
            desc.textContent = resItem.description;
            main.appendChild(desc);
        }

        item.appendChild(main);
        if (isUrl) {
            var go = document.createElement('span');
            go.className = 'navigation-result-go';
            go.setAttribute('aria-hidden', 'true');
            go.textContent = '↗';
            item.appendChild(go);
        }
        return item;
    }

    function renderVideo(video) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var link = document.createElement('a');
        link.className = 'navigation-result-title';
        link.href = '/resources/video/?=' + encodeURIComponent(video.title);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = video.title;

        main.appendChild(link);
        main.appendChild(makeMeta(['资源：视频', '分类：' + video.category]));

        var go = document.createElement('span');
        go.className = 'navigation-result-go';
        go.setAttribute('aria-hidden', 'true');
        go.textContent = '↗';

        item.appendChild(main);
        item.appendChild(go);
        return item;
    }

    function render() {
        var terms = getTerms();
        var rawQuery = input.value.trim().toLowerCase();
        clearButton.hidden = !input.value;
        results.innerHTML = '';
        empty.hidden = true;
        status.classList.remove('is-loading');

        var matchedBooks = terms.length ? filterAndRank(books, bookScore, terms, rawQuery) : [];
        var matchedArticles = terms.length ? filterAndRank(articles, articleScore, terms, rawQuery) : [];
        var matchedQuotes = terms.length ? filterAndRank(quotes, quoteScore, terms, rawQuery) : [];
        var matchedWebsites = terms.length ? filterAndRank(websites, resourceScore, terms, rawQuery) : [];
        var matchedVideos = terms.length ? filterAndRank(videos, videoScore, terms, rawQuery) : [];
        var matchedMedias = terms.length ? filterAndRank(medias, resourceScore, terms, rawQuery) : [];
        var matchedDatabases = terms.length ? filterAndRank(databases, resourceScore, terms, rawQuery) : [];

        libraryCount.textContent = String(matchedBooks.length);
        articleCount.textContent = String(matchedArticles.length);
        if (quoteCount) quoteCount.textContent = String(matchedQuotes.length);
        if (websiteCount) websiteCount.textContent = String(matchedWebsites.length);
        if (videoCount) videoCount.textContent = String(matchedVideos.length);
        if (mediaCount) mediaCount.textContent = String(matchedMedias.length);
        if (databaseCount) databaseCount.textContent = String(matchedDatabases.length);

        typeButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === activeType));
        });

        if (!terms.length) {
            status.hidden = false;
            status.textContent = '输入关键词，检索全站文库、文章、箴言与四类资源。';
            return;
        }

        var map = {
            library: matchedBooks,
            article: matchedArticles,
            quote: matchedQuotes,
            website: matchedWebsites,
            video: matchedVideos,
            media: matchedMedias,
            database: matchedDatabases
        };
        if (!userPickedType && (!map[activeType] || !map[activeType].length)) {
            var order = ['library', 'article', 'quote', 'website', 'video', 'media', 'database'];
            for (var t = 0; t < order.length; t++) {
                if (map[order[t]].length) {
                    activeType = order[t];
                    typeButtons.forEach(function (button) {
                        button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === activeType));
                    });
                    break;
                }
            }
        }
        var active = map[activeType] || [];
        var totalResources = matchedWebsites.length + matchedVideos.length + matchedMedias.length + matchedDatabases.length;
        status.hidden = false;
        status.textContent = '找到 ' + matchedBooks.length + ' 本文库书籍，' + matchedArticles.length + ' 篇文章，' + matchedQuotes.length + ' 条箴言，' + totalResources + ' 条资源。';

        if (!active.length) {
            empty.hidden = false;
            return;
        }

        active.forEach(function (item) {
            if (activeType === 'library') results.appendChild(renderBook(item));
            else if (activeType === 'article') results.appendChild(renderArticle(item));
            else if (activeType === 'quote') results.appendChild(renderQuote(item));
            else if (activeType === 'website') results.appendChild(renderResource(item, '资源：网站'));
            else if (activeType === 'video') results.appendChild(renderVideo(item));
            else if (activeType === 'media') results.appendChild(renderResource(item, '资源：新闻媒体'));
            else if (activeType === 'database') results.appendChild(renderResource(item, '资源：资料库'));
        });
    }

    function setInitialQuery() {
        var params = new URLSearchParams(window.location.search);
        var query = params.get('') || params.get('q') || params.get('search') || '';
        if (!query) {
            var raw = window.location.search.replace(/^\?/, '');
            if (raw.charAt(0) === '=') {
                query = safeDecode(raw.slice(1).split('&')[0].replace(/\+/g, ' '));
            }
        }
        if (query) {
            input.value = query;
            clearButton.hidden = false;
        }
        var type = params.get('type');
        var validTypes = ['library', 'article', 'quote', 'website', 'video', 'media', 'database'];
        if (validTypes.indexOf(type) !== -1) {
            activeType = type;
            userPickedType = true;
        }
        typeButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === activeType));
        });
    }

    typeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            setType(button.getAttribute('data-type'));
        });
    });

    panelButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            setPanel(button.getAttribute('data-navigation-panel'), true);
        });
    });

    clearButton.addEventListener('click', function () {
        input.value = '';
        input.focus();
        updateSearchUrl();
        render();
    });

    input.addEventListener('input', function () {
        userPickedType = false;
        updateSearchUrl();
        render();
    });
    input.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && input.value) {
            input.value = '';
            updateSearchUrl();
            render();
        }
    });

    setInitialQuery();
    var initialParams = new URLSearchParams(window.location.search);
    var hasSearchLink = initialParams.has('') || initialParams.has('q') ||
        initialParams.has('search') || initialParams.has('type');
    setPanel(hasSearchLink ? 'search' : 'nav', false);
    if (hasSearchLink) updateSearchUrl();
    status.hidden = false;
    status.textContent = '正在加载全站文库、文章、箴言与资源…';

    Promise.all([
        loadBooks(),
        loadArticles(),
        loadQuotes(),
        loadResourceCsv(WEBSITE_CONFIG, ['网站名称', '名称'], function (items) { websites = items; }),
        loadVideos(),
        loadResourceCsv(MEDIA_CONFIG, ['媒体名称', '名称'], function (items) { medias = items; }),
        loadResourceCsv(DATABASE_CONFIG, ['资料库名称', '名称'], function (items) { databases = items; })
    ]).then(function () {
        status.classList.remove('is-loading');
        var resTotal = websites.length + videos.length + medias.length + databases.length;
        if (dataNote) {
            dataNote.textContent = '已载入 ' + books.length + ' 本书、' + articles.length + ' 篇文章、' + quotes.length + ' 条箴言、' + resTotal + ' 条资源';
        }
        if (input.value) render();
        else {
            libraryCount.textContent = '0';
            articleCount.textContent = '0';
            if (quoteCount) quoteCount.textContent = '0';
            if (websiteCount) websiteCount.textContent = '0';
            if (videoCount) videoCount.textContent = '0';
            if (mediaCount) mediaCount.textContent = '0';
            if (databaseCount) databaseCount.textContent = '0';
            status.textContent = '输入关键词，检索全站文库、文章、箴言与四类资源。';
        }
    }).catch(function (error) {
        console.warn('全站检索数据加载失败:', error);
        status.classList.remove('is-loading');
        status.textContent = '全站检索数据加载失败，请尝试刷新网页。';
    });
})();
