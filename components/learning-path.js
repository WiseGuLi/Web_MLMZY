/* 从零学习马列毛主义：第一轮十篇的阅读进度与读后笔记 */
(function () {
    'use strict';

    var READINGS = [
        {
            title: '《共产党宣言》',
            note: '1848年，马克思、恩格斯为共产主义者同盟起草的纲领。先抓住：阶级斗争、无产阶级的历史使命、资产阶级社会的内在矛盾。'
        },
        {
            title: '《社会主义从空想到科学的发展》',
            note: '1880年，恩格斯把空想社会主义到科学社会主义的发展讲清楚。注意唯物史观和剩余价值学说为什么是“科学”的基础。'
        },
        {
            title: '《雇佣劳动与资本》',
            note: '1849年，马克思用工人听得懂的语言解释工资、劳动和资本的关系。带着一个问题读：工资真的是劳动的全部报酬吗？'
        },
        {
            title: '《哥达纲领批判》',
            note: '1875年，马克思批判拉萨尔主义的机会主义观点。重点看：共产主义两个阶段、按劳分配、国家与过渡时期。'
        },
        {
            title: '《家庭、私有制和国家的起源》',
            note: '1884年，恩格斯从历史人类学材料出发说明私有制、阶级和国家的产生。注意国家不是从来就有的，也不会永远存在。'
        },
        {
            title: '列宁《卡尔·马克思》',
            note: '1914年，列宁为理解马克思学说写的简明概述。可以把它当作一张地图：马克思主义的三个来源和三个组成部分。'
        },
        {
            title: '《国家与革命》',
            note: '1917年，列宁在革命前夕系统讨论国家与革命。抓住：国家是阶级统治的工具、打碎旧国家机器、无产阶级专政。'
        },
        {
            title: '毛泽东《实践论》',
            note: '1937年，毛泽东从认识论上反对教条主义。带着问题读：人的正确认识从哪里来，又怎样回到实践中去？'
        },
        {
            title: '毛泽东《矛盾论》',
            note: '1937年，毛泽东系统讲对立统一规律。重点看：矛盾的普遍性与特殊性、主要矛盾和矛盾的主要方面。'
        },
        {
            title: '《中国社会各阶级的分析》',
            note: '1925年，毛泽东用阶级分析回答“谁是我们的敌人，谁是我们的朋友”。注意他从经济地位和革命态度出发划分阶级。'
        }
    ];

    var QUESTIONS = [
        '这篇文本在回答什么问题？',
        '它主要在反驳谁、反驳什么？',
        '它留下了哪些概念或判断，今天仍能用来分析现实？'
    ];

    var list = document.getElementById('roundList');
    var progressFill = document.getElementById('learningProgressFill');
    var progressTrack = document.getElementById('learningProgressTrack');
    var progressCount = document.getElementById('learningProgressCount');
    var TOTAL = READINGS.length;

    function read(key, fallback) {
        try {
            var value = window.localStorage.getItem(key);
            return value === null ? fallback : value;
        } catch (error) {
            return fallback;
        }
    }

    function write(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch (error) {
            /* 隐私模式下仅保留本次页面内的状态 */
        }
    }

    function updateProgress() {
        var done = list.querySelectorAll('.round-check input:checked').length;
        var percent = TOTAL ? Math.round(done / TOTAL * 100) : 0;
        progressFill.style.width = percent + '%';
        progressCount.textContent = done + ' / ' + TOTAL + ' 已完成';
        if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(done));
    }

    READINGS.forEach(function (reading, index) {
        var item = document.createElement('li');
        item.className = 'round-item';

        var main = document.createElement('div');
        main.className = 'round-item-main';

        var number = document.createElement('span');
        number.className = 'round-number';
        number.setAttribute('aria-hidden', 'true');

        var body = document.createElement('div');
        body.className = 'round-body';

        var title = document.createElement('div');
        title.className = 'round-title';
        title.textContent = reading.title;

        var note = document.createElement('div');
        note.className = 'round-note';
        note.textContent = '读前三十秒：' + reading.note;

        body.appendChild(title);
        body.appendChild(note);

        var checkWrap = document.createElement('label');
        checkWrap.className = 'round-check';

        var checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('data-reading-done', String(index));
        checkbox.checked = read('mlmzy-learning-done-' + index, '') === '1';

        var checkText = document.createElement('span');
        checkText.textContent = '已完成';

        checkWrap.appendChild(checkbox);
        checkWrap.appendChild(checkText);

        main.appendChild(number);
        main.appendChild(body);
        main.appendChild(checkWrap);

        var details = document.createElement('details');
        details.className = 'round-questions';

        var summary = document.createElement('summary');
        summary.textContent = '读后三问 · 笔记';

        var detailsBody = document.createElement('div');
        detailsBody.className = 'round-questions-body';

        var questionList = document.createElement('ol');
        questionList.className = 'round-question-list';
        QUESTIONS.forEach(function (question) {
            var questionItem = document.createElement('li');
            questionItem.textContent = question;
            questionList.appendChild(questionItem);
        });

        var textarea = document.createElement('textarea');
        textarea.className = 'round-note-input';
        textarea.placeholder = '写下一句话也可以，关键是留下自己的思考。';
        textarea.setAttribute('aria-label', reading.title + ' 的读后笔记');
        textarea.value = read('mlmzy-learning-note-' + index, '');

        detailsBody.appendChild(questionList);
        detailsBody.appendChild(textarea);
        details.appendChild(summary);
        details.appendChild(detailsBody);

        item.appendChild(main);
        item.appendChild(details);
        list.appendChild(item);

        function syncTitle() {
            title.classList.toggle('completed', checkbox.checked);
        }

        syncTitle();
        checkbox.addEventListener('change', function () {
            write('mlmzy-learning-done-' + index, checkbox.checked ? '1' : '0');
            syncTitle();
            updateProgress();
        });

        textarea.addEventListener('input', function () {
            write('mlmzy-learning-note-' + index, textarea.value);
        });
    });

    updateProgress();
})();
