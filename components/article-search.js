/* 文章标题搜索页 */
(function () {
    'use strict';

    var CSV_URL = '/data/文章.csv';
    var input = document.getElementById('articleSearchInput');
    var clearButton = document.getElementById('articleSearchClear');
    var status = document.getElementById('articleSearchStatus');
    var list = document.getElementById('articleSearchResults');
    var empty = document.getElementById('articleSearchEmpty');
    var tagBox = document.getElementById('articleSearchTags');
    var tagList = document.getElementById('articleSearchTagList');
    var articles = [];
    var loaded = false;
    var activeTag = '';

    function safeDecode(value) {
        try {
            return decodeURIComponent(value);
        } catch (error) {
            return String(value || '');
        }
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

    function column(headers, names) {
        for (var i = 0; i < names.length; i++) {
            var index = headers.indexOf(names[i]);
            if (index !== -1) return index;
        }
        return -1;
    }

    function getTerms() {
        return input.value.trim().toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
    }

    function articleHref(article) {
        return '/article/' + encodeURIComponent(article.category) + '/' + encodeURIComponent(article.title);
    }

    function splitTags(value) {
        return String(value || '')
            .split(/[，,、;；]+/)
            .map(function (tag) { return tag.trim(); })
            .filter(Boolean);
    }

    function getTagCounts() {
        var counts = Object.create(null);
        articles.forEach(function (article) {
            article.tags.forEach(function (tag) {
                counts[tag] = (counts[tag] || 0) + 1;
            });
        });
        return Object.keys(counts).map(function (tag) {
            return { name: tag, count: counts[tag] };
        }).sort(function (a, b) {
            return b.count - a.count || a.name.localeCompare(b.name, 'zh-CN');
        });
    }

    function makeTagButton(tag, count) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'article-search-tag' + (tag === activeTag ? ' is-active' : '');
        button.dataset.tag = tag;
        button.appendChild(document.createTextNode(tag));
        if (count) {
            var badge = document.createElement('span');
            badge.className = 'article-search-tag-count';
            badge.textContent = count;
            button.appendChild(badge);
        }
        return button;
    }

    function renderTagBar() {
        if (!tagBox || !tagList) return;
        var tags = getTagCounts();
        tagBox.hidden = tags.length === 0;
        if (!tags.length) return;

        tagList.innerHTML = '';
        var all = makeTagButton('', 0);
        all.textContent = '全部';
        all.classList.toggle('is-active', !activeTag);
        tagList.appendChild(all);

        tags.forEach(function (item) {
            tagList.appendChild(makeTagButton(item.name, item.count));
        });
    }

    function updateSearchUrl() {
        var terms = input.value.trim();
        var params = new URLSearchParams();
        if (terms) params.set('q', terms);
        if (activeTag) params.set('tag', activeTag);
        var query = params.toString();
        var url = '/article/search/' + (query ? '?' + query : '');
        try {
            window.history.replaceState(null, '', url);
        } catch (error) {
            /* 忽略不支持 history 的环境 */
        }
    }

    function render() {
        var terms = getTerms();
        clearButton.hidden = !input.value && !activeTag;
        list.innerHTML = '';
        empty.hidden = true;
        status.classList.remove('is-loading');

        renderTagBar();
        status.hidden = false;

        if (!loaded) {
            status.textContent = '正在加载文章…';
            return;
        }

        if (!articles.length) {
            status.textContent = '文章正在整理中，敬请期待。';
            return;
        }

        var filtered = articles.filter(function (article) {
            if (activeTag && article.tags.indexOf(activeTag) === -1) return false;
            if (!terms.length) return true;
            var haystack = (article.title + ' ' + article.category + ' ' + article.author + ' ' + article.tags.join(' ')).toLowerCase();
            return terms.every(function (term) { return haystack.indexOf(term) !== -1; });
        });

        if (terms.length && activeTag) {
            status.textContent = '标签「' + activeTag + '」中找到 ' + filtered.length + ' 篇文章';
        } else if (terms.length) {
            status.textContent = '找到 ' + filtered.length + ' 篇文章';
        } else if (activeTag) {
            status.textContent = '标签「' + activeTag + '」下共 ' + filtered.length + ' 篇文章';
        } else {
            status.textContent = '共 ' + filtered.length + ' 篇文章';
        }

        empty.hidden = filtered.length > 0;

        filtered.forEach(function (article) {
            var item = document.createElement('li');
            item.className = 'article-search-result';

            var link = document.createElement('a');
            link.className = 'article-search-result-title';
            link.href = articleHref(article);
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = article.title;

            var meta = document.createElement('div');
            meta.className = 'article-search-result-meta';

            if (article.category) {
                var category = document.createElement('span');
                category.textContent = '分类：' + article.category;
                meta.appendChild(category);
            }
            if (article.author) {
                var author = document.createElement('span');
                author.textContent = '作者：' + article.author;
                meta.appendChild(author);
            }
            if (article.publishedDate) {
                var date = document.createElement('span');
                date.textContent = '刊登：' + article.publishedDate;
                meta.appendChild(date);
            }
            if (article.tags.length) {
                var tags = document.createElement('span');
                tags.className = 'article-search-result-tags';
                var label = document.createElement('span');
                label.textContent = '标签：';
                tags.appendChild(label);
                article.tags.forEach(function (tag) {
                    var button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'article-search-tag';
                    button.dataset.tag = tag;
                    button.textContent = tag;
                    tags.appendChild(button);
                });
                meta.appendChild(tags);
            }

            item.appendChild(link);
            item.appendChild(meta);
            list.appendChild(item);
        });
    }

    function setInitialQuery() {
        var params = new URLSearchParams(window.location.search);
        var query = params.get('q') || params.get('') || params.get('search') || '';
        activeTag = params.get('tag') || '';
        if (!query) {
            var raw = window.location.search.replace(/^\?/, '');
            if (raw.charAt(0) === '=') {
                query = safeDecode(raw.slice(1).split('&')[0].replace(/\+/g, ' '));
            }
        }
        if (query) {
            input.value = query;
        }
        clearButton.hidden = !input.value && !activeTag;
    }

    fetch(CSV_URL + '?t=' + Date.now(), { cache: 'no-store' })
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        })
        .then(function (text) {
            var rows = parseCsv(text);
            if (rows.length < 2) {
                status.classList.remove('is-loading');
                status.textContent = '文章正在整理中，敬请期待。';
                return;
            }

            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var titleIndex = column(headers, ['文章名', '标题', 'title']);
            var categoryIndex = column(headers, ['分类', '类别']);
            var authorIndex = column(headers, ['作者']);
            var tagsIndex = column(headers, ['标签', 'tag', 'tags']);
            var publishedIndex = column(headers, ['刊登日期', '日期']);
            if (titleIndex === -1 || categoryIndex === -1) {
                throw new Error('文章表缺少“文章名”或“分类”列');
            }

            articles = rows.slice(1).map(function (cells) {
                var title = String(cells[titleIndex] || '').trim();
                var category = String(cells[categoryIndex] || '').trim();
                if (!title || !category) return null;
                return {
                    title: title,
                    category: category,
                    author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                    tags: tagsIndex === -1 ? [] : splitTags(cells[tagsIndex]),
                    publishedDate: publishedIndex === -1 ? '' : String(cells[publishedIndex] || '').trim()
                };
            }).filter(Boolean);

            loaded = true;
            render();
        })
        .catch(function (error) {
            console.warn('文章搜索数据加载失败:', error);
            status.classList.remove('is-loading');
            status.textContent = '文章数据加载失败，请尝试刷新网页。';
            empty.hidden = true;
        });

    setInitialQuery();
    if (input.value) updateSearchUrl();
    input.addEventListener('input', function () {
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
    clearButton.addEventListener('click', function () {
        if (input.value) {
            input.value = '';
        } else {
            activeTag = '';
        }
        input.focus();
        updateSearchUrl();
        render();
    });

    tagList.addEventListener('click', function (event) {
        var button = event.target.closest('[data-tag]');
        if (!button) return;
        var tag = button.getAttribute('data-tag');
        activeTag = tag && tag !== activeTag ? tag : '';
        updateSearchUrl();
        render();
    });

    list.addEventListener('click', function (event) {
        var button = event.target.closest('.article-search-result-tags [data-tag]');
        if (!button) return;
        activeTag = button.getAttribute('data-tag');
        updateSearchUrl();
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    if (!window.SiteFont || !window.SiteFont.isTouch()) {
        input.focus({ preventScroll: true });
    }
})();
