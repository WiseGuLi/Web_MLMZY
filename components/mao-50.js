/*
 * 纪念毛泽东逝世50周年专题
 *
 * 四份配置文件放在 /topics/mao-50/ 下：
 *   介绍.yml
 *   诗词.yml
 *   歌词.yml
 *   纪念词.yml
 *
 * 支持直接写一段文字，也支持 { 标题, 内容 } 结构；
 * 诗词和歌词支持数组，每项可为 { 标题/歌名, 作者, 内容/歌词 }。
 */
(function () {
    'use strict';

    var BASE = '/topics/mao-50/';
    var DEFAULT_AUDIO = '太阳最红，毛主席最亲.mp3';
    var CONFIG_FILES = {
        intro: '介绍.yml',
        poems: '诗词.yml',
        lyrics: '歌词.yml',
        memorial: '纪念词.yml'
    };

    var introTitle = document.getElementById('maoIntroTitle');
    var introText = document.getElementById('maoIntroText');
    var introPlaceholder = document.getElementById('maoIntroPlaceholder');
    var poemsBox = document.getElementById('maoPoems');
    var poemsPlaceholder = document.getElementById('maoPoemsPlaceholder');
    var lyricsBox = document.getElementById('maoLyrics');
    var lyricsPlaceholder = document.getElementById('maoLyricsPlaceholder');
    var memorialTitle = document.getElementById('maoMemorialTitle');
    var memorialText = document.getElementById('maoMemorialText');
    var memorialPlaceholder = document.getElementById('maoMemorialPlaceholder');
    var memorialCard = document.getElementById('maoMemorialCard');
    var musicTitle = document.getElementById('maoMusicTitle');
    var audio = document.getElementById('maoAudio');

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function pick(object, keys) {
        if (!isObject(object)) return undefined;
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            if (Object.prototype.hasOwnProperty.call(object, key)) {
                var value = object[key];
                if (value !== null && value !== undefined && value !== '') return value;
            }
        }
        return undefined;
    }

    function toText(value) {
        if (value === null || value === undefined) return '';
        if (typeof value === 'string') {
            return value.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').trim();
        }
        if (typeof value === 'number' || typeof value === 'boolean') return String(value);
        if (Array.isArray(value)) {
            return value.map(toText).filter(Boolean).join('\n\n');
        }
        if (isObject(value)) {
            var direct = pick(value, ['内容', '正文', 'text', 'content', 'body', '歌词', '诗词', '纪念词', '介绍']);
            if (direct !== undefined) return toText(direct);
            return Object.keys(value).map(function (key) {
                var text = toText(value[key]);
                return text ? key + '\n' + text : '';
            }).filter(Boolean).join('\n\n');
        }
        return '';
    }

    function hasBlockKeys(value) {
        return isObject(value) && (
            pick(value, ['标题', '题目', '篇名', 'title', 'name', '歌名', '名称']) !== undefined ||
            pick(value, ['内容', '正文', 'text', 'content', 'body', '歌词', '诗词', '纪念词', '介绍']) !== undefined
        );
    }

    function normalizeBlock(value) {
        if (value === null || value === undefined) return null;
        if (!isObject(value)) {
            var plain = toText(value);
            return plain ? { title: '', author: '', content: plain } : null;
        }

        var title = toText(pick(value, ['标题', '题目', '篇名', 'title', 'name', '歌名', '名称']));
        var author = toText(pick(value, ['作者', 'author']));
        var content = pick(value, ['内容', '正文', 'text', 'content', 'body', '歌词', '诗词', '纪念词', '介绍']);

        if (content === undefined) {
            var paragraphs = pick(value, ['段落', 'sections', 'paragraphs']);
            if (paragraphs !== undefined) content = paragraphs;
        }

        var text = content === undefined ? toText(value) : toText(content);
        if (!text) return null;
        return { title: title, author: author, content: text };
    }

    function normalizeList(value, listKeys) {
        if (value === null || value === undefined) return [];

        if (Array.isArray(value)) {
            return value.map(normalizeBlock).filter(Boolean);
        }

        if (!isObject(value)) {
            var single = normalizeBlock(value);
            return single ? [single] : [];
        }

        var nested = pick(value, listKeys);
        if (Array.isArray(nested)) return normalizeList(nested, listKeys);
        if (nested !== undefined && isObject(nested)) return normalizeList(nested, listKeys);

        if (hasBlockKeys(value)) {
            var block = normalizeBlock(value);
            return block ? [block] : [];
        }

        return Object.keys(value).map(function (key) {
            var item = normalizeBlock(value[key]);
            if (!item) return null;
            if (!item.title) item.title = key;
            return item;
        }).filter(Boolean);
    }

    function findAudioFile(value) {
        if (Array.isArray(value)) {
            for (var i = 0; i < value.length; i++) {
                var found = findAudioFile(value[i]);
                if (found) return found;
            }
            return '';
        }
        if (!isObject(value)) return '';
        var direct = pick(value, ['音频', '音频文件', '文件名', '文件', 'audio', 'mp3', 'filename']);
        if (typeof direct === 'string' && direct.trim()) return direct.trim();
        var keys = Object.keys(value);
        for (var j = 0; j < keys.length; j++) {
            var nested = findAudioFile(value[keys[j]]);
            if (nested) return nested;
        }
        return '';
    }

    function fetchYaml(fileName) {
        if (!window.jsyaml || typeof window.jsyaml.load !== 'function') {
            return Promise.resolve(null);
        }

        var url = BASE + encodeURIComponent(fileName) + '?t=' + Date.now();
        return fetch(url, { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) {
                    if (response.status !== 404) throw new Error('HTTP ' + response.status);
                    return null;
                }
                return response.text();
            })
            .then(function (text) {
                if (!text) return null;
                return window.jsyaml.load(text.replace(/^\uFEFF/, ''));
            })
            .catch(function (error) {
                console.warn('专题配置加载失败：' + fileName, error);
                return null;
            });
    }

    function showIntro(data) {
        var block = normalizeBlock(data);
        if (!block) {
            introPlaceholder.hidden = false;
            return;
        }
        introPlaceholder.hidden = true;
        if (block.title) introTitle.textContent = block.title;
        introText.textContent = block.content;
        introTitle.hidden = !block.title;
    }

    function showPoems(data) {
        var blocks = normalizeList(data, ['诗词', '诗', 'poems', 'items', '列表']);
        poemsBox.innerHTML = '';
        if (!blocks.length) {
            poemsPlaceholder.hidden = false;
            return;
        }
        poemsPlaceholder.hidden = true;

        blocks.forEach(function (block) {
            var article = document.createElement('article');
            article.className = 'mao-poem';

            if (block.title) {
                var title = document.createElement('h3');
                title.className = 'mao-poem-title';
                title.textContent = block.title;
                article.appendChild(title);
            }

            if (block.author) {
                var author = document.createElement('p');
                author.className = 'mao-poem-author';
                author.textContent = block.author;
                article.appendChild(author);
            }

            var text = document.createElement('p');
            text.className = 'mao-poem-text';
            text.textContent = block.content;
            article.appendChild(text);
            poemsBox.appendChild(article);
        });
    }

    function showLyrics(data) {
        var blocks = normalizeList(data, ['歌曲', '曲目', 'songs', 'items', '列表']);
        lyricsBox.innerHTML = '';

        if (!blocks.length) {
            lyricsPlaceholder.hidden = false;
        } else {
            lyricsPlaceholder.hidden = true;
            blocks.forEach(function (block) {
                var item = document.createElement('div');
                item.className = 'mao-lyrics-item';

                if (block.title) {
                    var title = document.createElement('h3');
                    title.className = 'mao-lyrics-title';
                    title.textContent = block.title;
                    item.appendChild(title);
                }

                var text = document.createElement('p');
                text.className = 'mao-lyrics-text';
                text.textContent = block.content;
                item.appendChild(text);
                lyricsBox.appendChild(item);
            });
        }

        if (blocks.length && blocks[0].title) {
            musicTitle.textContent = blocks[0].title;
        }

        var audioFile = findAudioFile(data) || DEFAULT_AUDIO;
        var source = /^https?:\/\//i.test(audioFile)
            ? audioFile
            : BASE + audioFile.split('/').map(encodeURIComponent).join('/');
        audio.src = source;
    }

    function showMemorial(data) {
        var block = normalizeBlock(data);
        if (!block) {
            memorialCard.hidden = true;
            memorialPlaceholder.hidden = false;
            return;
        }
        memorialCard.hidden = false;
        memorialPlaceholder.hidden = true;
        if (block.title) memorialTitle.textContent = block.title;
        memorialText.textContent = block.content;
        memorialTitle.hidden = !block.title;
    }

    audio.setAttribute('preload', 'none');
    audio.removeAttribute('autoplay');

    Promise.all([
        fetchYaml(CONFIG_FILES.intro),
        fetchYaml(CONFIG_FILES.poems),
        fetchYaml(CONFIG_FILES.lyrics),
        fetchYaml(CONFIG_FILES.memorial)
    ]).then(function (results) {
        showIntro(results[0]);
        showPoems(results[1]);
        showLyrics(results[2]);
        showMemorial(results[3]);
    });
})();
