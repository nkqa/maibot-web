/**
 * 舞萌DX 助手 - 前端交互逻辑
 */

// ========== Tab 切换 ==========
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
    });
});

/**
 * 跳转到乐曲详情面板（从随机/搜索结果点击"详情"时调用）
 */
function goQuery(id) {
    var queryBtn = document.querySelector('[data-tab="query"]');
    if (queryBtn) queryBtn.click();
    document.getElementById('query-id').value = id;
    doQuery();
}

// ========== 通用请求工具 ==========
const API = 'api/index.php?action=';

async function apiGet(action, params) {
    const qs = new URLSearchParams(params).toString();
    const url = `${API}${action}${qs ? '&' + qs : ''}`;
    try {
        const res = await fetch(url);
        if (!res.ok) {
            var errText = await res.text().catch(() => '');
            return { status: 'error', data: '服务器返回 HTTP ' + res.status + (errText ? ': ' + errText.slice(0, 200) : '') };
        }
        var ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('json') === -1 && ct.indexOf('image') === -1) {
            var body = await res.text().catch(() => '');
            console.error('[apiGet] 非JSON响应:', url, '\n状态:', res.status, '\nContent-Type:', ct, '\nBody:', body.slice(0, 500));
            return { status: 'error', data: '服务器返回了异常内容（Content-Type: ' + ct + '），请检查控制台' };
        }
        return await res.json();
    } catch (e) {
        console.error('[apiGet] 请求失败:', e.message, '\nURL:', url);
        return { status: 'error', data: '网络请求失败: ' + e.message };
    }
}

function showResult(id, html, isError) {
    const el = document.getElementById(id);
    el.innerHTML = '<div class="result-box' + (isError ? ' error' : '') + '">' + html + '</div>';
}

function showLoading(id) {
    document.getElementById(id).innerHTML =
        '<div class="loading-wrap">' +
        '<div class="loading-spinner"></div>' +
        '<span class="loading-text">正在查询中...</span>' +
        '</div>';
}

// ========== 难度标签渲染 ==========
function renderLevels(levels) {
    const cls = ['lv-bas', 'lv-adv', 'lv-exp', 'lv-mst', 'lv-re'];
    return levels.map(function (lv, i) {
        return '<span class="level-tag ' + cls[i] + '">' + lv + '</span>';
    }).join('');
}

// ========== 谱面类型标签（DX / 标准） ==========
function renderTypeBadge(songType) {
    if (!songType) return '';
    var isDx = (songType.toUpperCase() === 'DX');
    var label = isDx ? 'DX' : '标准';
    var cls = isDx ? 'type-dx' : 'type-sd';
    return '<span class="type-badge ' + cls + '">' + label + '</span>';
}

// ========== 1. 随机歌曲（纯浏览器本地运行） ==========

/** 难度名称 → 索引映射 */
const DIFF_MAP = { '绿': 0, '黄': 1, '红': 2, '紫': 3, '白': 4 };
const DIFF_LABELS = ['Basic', 'Adv', 'Exp', 'Mst', 'Re:M'];

/**
 * 解析等级筛选条件（如 "13+"、"14"、"12.9"）
 * @param {string} input 用户输入的等级字符串
 * @returns {function(Music): boolean}
 */
function parseLevelFilter(input) {
    if (!input) return null;
    var s = input.trim().toLowerCase();
    // 匹配 "13+" 或 "13.5+" 或 "14"
    var m = s.match(/^(\d+(?:\.\d+)?)(\+)?$/);
    if (!m) return null;
    var base = parseFloat(m[1]);
    var hasPlus = !!m[2];
    return function (songLv) {
        if (songLv === '-' || songLv === '') return false;
        var v = parseFloat(songLv);
        if (isNaN(v)) return false;
        return hasPlus ? (v >= base && v < base + 1) : Math.abs(v - base) < 0.01;
    };
}

async function doRandom() {
    showLoading('res-random');

    var typeVal = document.getElementById('rand-type').value.trim().toLowerCase();
    var diffVal = document.getElementById('rand-diff').value.trim();
    var levelVal = document.getElementById('rand-level').value.trim();

    // 加载本地乐曲数据
    var musicList = await loadMusicData();
    if (!musicList.length) {
        return showResult('res-random', '乐曲数据加载失败，请检查网络连接后重试', true);
    }

    // 1. 类型过滤
    var candidates = musicList;
    if (typeVal === 'dx') {
        candidates = candidates.filter(function (s) { return s.type && s.type.toUpperCase() === 'DX'; });
    } else if (typeVal === 'sd') {
        candidates = candidates.filter(function (s) { return !s.type || s.type.toUpperCase() !== 'DX'; });
    }

    // 2. 难度颜色过滤（对应某个难度槽位有值）
    if (diffVal && DIFF_MAP.hasOwnProperty(diffVal)) {
        var diffIdx = DIFF_MAP[diffVal];
        candidates = candidates.filter(function (s) {
            var lv = (s.level || []);
            return lv.length > diffIdx && lv[diffIdx] && lv[diffIdx] !== '-';
        });
    }

    // 3. 等级过滤
    var levelFn = parseLevelFilter(levelVal);
    if (levelFn) {
        candidates = candidates.filter(function (s) {
            var lv = s.level || [];
            for (var i = 0; i < lv.length; i++) {
                if (levelFn(lv[i])) return true;
            }
            return false;
        });
    }

    // 4. 随机抽取一首
    if (candidates.length === 0) {
        return showResult('res-random', '没有符合条件的乐曲哦，请放宽筛选条件试试~', true);
    }
    var music = candidates[Math.floor(Math.random() * candidates.length)];

    // 构建显示数据
    var id = music.id;
    var title = music.title;
    var coverUrl = 'https://cdn.jsdmirror.com/gh/nkqa/maimai-cover-images@main/covers/' + getCoverLen5Id(id) + '.png';
    var levels = music.level || [];

    showResult('res-random',
        '<div class="song-card">' +
            '<img class="song-cover" src="' + coverUrl + '" alt="cover" onerror="this.style.display=\'none\'">' +
            '<div class="song-info">' +
                '<h3>' + renderTypeBadge(music.type) + title + '</h3>' +
                '<p>ID: ' + id + (music.artist ? ' | 艺术家: ' + music.artist : '') + '</p>' +
                '<div class="song-levels">' + renderLevels(levels) + '</div>' +
            '</div>' +
            '<button class="btn-detail" onclick="goQuery(' + id + ')">详情</button>' +
        '</div>'
    );
}

// ========== 2. 查歌 ==========
async function doSearch() {
    var kw = document.getElementById('search-keyword').value.trim();
    if (!kw) return showResult('res-search', '请输入关键词', true);
    showLoading('res-search');

    var r = await apiGet('search', { keyword: kw });
    if (r.status !== 'ok') return showResult('res-search', r.data, true);

    if (!r.data.includes('\n') && !r.data.includes('.')) {
        return showResult('res-search', r.data, true);
    }

    var items = r.data.split('\n').filter(function (l) { return l.trim(); });
    var html = '<p style="color:#aaa;margin-bottom:8px;">找到 ' + items.length + ' 条结果：</p>';
    items.forEach(function (item) {
        var m = item.match(/^(\d+)\.\s+(.+)$/);
        if (m) {
            html += '<div class="search-item" onclick="document.getElementById(\'query-id\').value=\'' + m[1] + '\';document.querySelector(\'[data-tab=query]\').click();">' + item + '</div>';
        } else {
            html += '<div class="search-item">' + item + '</div>';
        }
    });
    showResult('res-search', html);
}

// ========== 3. 乐曲/谱面查询 ==========
async function doQuery() {
    var id = document.getElementById('query-id').value.trim();
    var diff = document.getElementById('query-diff').value;
    if (!id) return showResult('res-query', '请输入歌曲编号', true);
    showLoading('res-query');

    var params = { id: id };
    if (diff) params.diff = diff;
    var r = await apiGet('query', params);
    if (r.status !== 'ok') return showResult('res-query', r.data, true);

    var d = r.data;

    if (typeof d === 'object' && d.title) {
        // 乐曲基本信息
        var levels = d.levels.split('/');
        showResult('res-query',
            '<div class="song-card">' +
                '<img class="song-cover" src="' + d.cover + '" alt="cover" onerror="this.style.display=\'none\'">' +
                '<div class="song-info">' +
                    '<h3>' + renderTypeBadge(d.type) + d.title + '</h3>' +
                    '<p>ID: ' + d.id + ' | 艺术家: ' + d.artist + '</p>' +
                    '<p>分类: ' + d.genre + ' | BPM: ' + d.bpm + ' | 版本: ' + d.version + '</p>' +
                    '<div class="song-levels">' + renderLevels(levels) + '</div>' +
                '</div>' +
            '</div>'
        );
    } else if (typeof d === 'string' || d.chart_info) {
        // 谱面详情
        var info = typeof d === 'string' ? d : d.title + '\n' + d.id + '\n' + d.cover + '\n' + d.chart_info;
        showResult('res-query', info.replace(/\n/g, '<br>'));
    } else {
        showResult('res-query', JSON.stringify(d, null, 2));
    }
}

// ========== 4. 定数查歌 ==========
async function doInnerLevel() {
    var min = document.getElementById('il-min').value;
    var max = document.getElementById('il-max').value;
    if (!min) return showResult('res-inner_level', '请输入定数下限', true);
    showLoading('res-inner_level');

    var params = { ds_min: min };
    if (max) {
        params.ds_max = max;
    } else {
        params.ds = min;
    }

    var r = await apiGet('inner_level', params);
    if (r.status !== 'ok') return showResult('res-inner_level', r.data, true);

    var items = r.data.split('\n').filter(function (l) { return l.trim(); });
    if (items[0] && items[0].indexOf('结果过多') !== -1) {
        return showResult('res-inner_level', r.data);
    }

    var html = '<p style="color:#aaa;margin-bottom:8px;">找到 ' + items.length + ' 条结果：</p>';
    html += '<table class="ds-table"><tr><th>#ID</th><th>曲名</th><th>难度</th><th>等级</th><th>定数</th></tr>';
    items.forEach(function (line) {
        var m = line.match(/^(\d+)\.\s+(.+?)\s+(Bas|Adv|Exp|Mst|ReM)\s+(.+?)\(([\d.]+)\)$/);
        if (m) {
            html += '<tr><td>' + m[1] + '</td><td>' + m[2] + '</td><td>' + m[3] + '</td><td>' + m[4] + '</td><td>' + m[5] + '</td></tr>';
        }
    });
    html += '</table>';
    showResult('res-inner_level', html);
}

// ========== 5. 今日运势（纯浏览器本地运行，缓存至次日0点） ==========

/**
 * 舞萌哈希函数（与 PHP 端 maimai_hash 一致）
 * @param {number} qq QQ号
 * @returns {number}
 */
function maimaiHash(qq) {
    var now = new Date();
    var days = now.getDate() + 31 * (now.getMonth() + 1) + 77;
    return (days * qq) >> 8;
}

/**
 * 获取封面图 5 位 ID（与 PHP 端 get_cover_len5_id 一致）
 */
function getCoverLen5Id(mid) {
    mid = parseInt(mid, 10);
    if (mid > 10000 && mid <= 11000) mid -= 10000;
    var s = String(mid);
    while (s.length < 5) s = '0' + s;
    return s;
}

/**
 * 加载乐曲数据（首次从服务器获取，之后缓存到 localStorage）
 */
var _musicDataCache = null;
async function loadMusicData() {
    // 先检查内存缓存
    if (_musicDataCache) return _musicDataCache;

    // 再检查 localStorage 缓存（带版本号，方便更新时失效）
    var lsKey = 'mai_music_data';
    var cached = localStorage.getItem(lsKey);
    if (cached) {
        try {
            _musicDataCache = JSON.parse(cached);
            return _musicDataCache;
        } catch (e) {}
    }

    // 从服务器加载
    try {
        var res = await fetch('cache/music_data.json');
        _musicDataCache = await res.json();
        localStorage.setItem(lsKey, JSON.stringify(_musicDataCache));
        return _musicDataCache;
    } catch (e) {
        console.warn('加载乐曲数据失败:', e.message);
        return [];
    }
}

/**
 * 计算运势数据（纯本地计算）
 */
function calcFortune(qq) {
    var h = maimaiHash(qq);
    var rp = ((h % 100) + 100) % 100; // 保证非负

    var wmList = ['拼机', '推分', '越级', '下埋', '夜勤', '练底力', '练手法', '打旧框', '干饭', '抓绝赞', '收歌'];
    var wmValue = [];
    for (var i = 0; i < 11; i++) {
        wmValue.push(h & 3);
        h >>= 2;
    }

    var yiList = [], jiList = [];
    for (var j = 0; j < 11; j++) {
        if (wmValue[j] === 3) yiList.push(wmList[j]);
        else if (wmValue[j] === 0) jiList.push(wmList[j]);
    }

    return {
        rp: rp,
        yiList: yiList,
        jiList: jiList,
        rawHash: Math.abs(maimaiHash(qq))
    };
}

/**
 * 获取今天的日期字符串 YYYY-MM-DD
 */
function getTodayStr() {
    var d = new Date();
    return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

/**
 * 距离今天午夜0点还剩多少毫秒
 */
function msUntilMidnight() {
    var now = new Date();
    var tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return tomorrow.getTime() - now.getTime();
}

/**
 * 获取当前浏览器的固定用户ID（基于 localStorage 持久化）
 * 同一浏览器、同一天 → 相同运势
 * 不同浏览器/清除缓存后 → 不同运势（但当天固定）
 */
function getLocalUserId() {
    var key = 'mai_fortune_uid';
    var uid = localStorage.getItem(key);
    if (!uid) {
        // 生成一个随机整数作为该浏览器的固定 ID
        uid = String(Math.floor(Math.random() * 2147483647));
        localStorage.setItem(key, uid);
    }
    return parseInt(uid, 10);
}

/**
 * 主入口：查看今日运势（无需输入，点击即出）
 */
async function doFortune() {
    var qq = getLocalUserId();
    var today = getTodayStr();
    var cacheKey = 'fortune_' + today + '_' + qq;

    // 检查缓存
    var cachedResult = localStorage.getItem(cacheKey);

    if (cachedResult) {
        try {
            var parsed = JSON.parse(cachedResult);
            renderFortune(parsed);
            return;
        } catch (e) {}
    }

    showLoading('res-fortune');

    // 本地计算运势
    var fortune = calcFortune(qq);

    // 加载乐曲数据取推荐曲
    var musicList = await loadMusicData();
    var recIdx = fortune.rawHash % musicList.length;
    var music = musicList[recIdx];

    var result = {
        rp: fortune.rp,
        yiList: fortune.yiList,
        jiList: fortune.jiList,
        songId: music.id,
        songTitle: music.title,
        songType: music.type,
        coverUrl: 'https://cdn.jsdmirror.com/gh/nkqa/maimai-cover-images@main/covers/' + getCoverLen5Id(music.id) + '.png',
        levels: music.level || []
    };

    // 写入缓存（随自然过期：次日查询时 key 不同，旧的不会被读取）
    localStorage.setItem(cacheKey, JSON.stringify(result));

    renderFortune(result);
}

/**
 * 渲染运势结果
 */
function renderFortune(data) {
    var fortuneLines = '';
    data.yiList.forEach(function (item) {
        fortuneLines += '<div class="yi">&#x2713; 宜 ' + item + '</div>';
    });
    data.jiList.forEach(function (item) {
        fortuneLines += '<div class="ji">&#x2717; 忌 ' + item + '</div>';
    });

    var recHtml = '';
    if (data.songTitle) {
        recHtml =
            '<div class="song-card" style="max-width:500px;margin:16px auto 0">' +
                '<img class="song-cover" src="' + data.coverUrl + '" onerror="this.style.display=\'none\'">' +
                '<div class="song-info">' +
                    '<h3>' + renderTypeBadge(data.songType) + data.songTitle + '</h3>' +
                    '<p>ID: ' + data.songId + '</p>' +
                    '<div class="song-levels">' + renderLevels(data.levels) + '</div>' +
                '</div>' +
            '</div>';
    }

    // 显示缓存提示
    var expireHint = '<span style="font-size:11px;color:#666;display:block;margin-top:6px;">' +
        '(本地缓存 · 有效至今日 23:59:59)</span>';

    showResult('res-fortune',
        '<div class="fortune-box">' +
            '<div style="font-size:14px;color:#aaa;">今日人品值</div>' +
            '<div class="fortune-rp">' + data.rp + '</div>' +
            '<div class="fortune-list">' + fortuneLines + '</div>' +
            recHtml +
            '<p style="font-size:12px;color:#777;margin-top:10px;">千雪提醒您：打机时不要大力拍打或滑动哦</p>' +
            expireHint +
        '</div>'
    );
}

// ========== 6. 分数线 ==========
async function doScoreLine() {
    var diff = document.getElementById('sl-diff').value;
    var id = document.getElementById('sl-id').value.trim();
    var line = document.getElementById('sl-line').value;
    if (!id || !line) return showResult('res-score_line', '请填写完整参数', true);
    showLoading('res-score_line');

    // 拼接为后端期望的格式：如 "紫799"
    var chart = diff + id;

    var r = await apiGet('score_line', { chart: chart, line: line });
    if (r.status !== 'ok') return showResult('res-score_line', r.data, true);

    if (r.type === 'image_base64') {
        showResult('res-score_line', '<img class="result-img" src="data:image/png;base64,' + r.data + '" alt="分数线帮助">');
    } else {
        showResult('res-score_line', r.data.replace(/\n/g, '<br>'));
    }
}

async function doScoreLineHelp() {
    showLoading('res-score_line');
    var r = await apiGet('score_line', { help: 1 });
    if (r.type === 'image_base64') {
        showResult('res-score_line', '<img class="result-img" src="data:image/png;base64,' + r.data + '" alt="分数线帮助">');
    } else {
        showResult('res-score_line', '<pre class="help-text">' + r.data + '</pre>');
    }
}

// ========== 7. Best 成绩单（双模式：服务端PNG / 浏览器HTML卡片） ==========

/** B50 Rating 算法（与 PHP 端 computeRaB50 一致） */
function computeRaB50(ds, achievement) {
    var baseRa = 22.4;
    if (achievement < 50) baseRa = 7.0;
    else if (achievement < 60) baseRa = 8.0;
    else if (achievement < 70) baseRa = 9.6;
    else if (achievement < 75) baseRa = 11.2;
    else if (achievement < 80) baseRa = 12.0;
    else if (achievement < 90) baseRa = 13.6;
    else if (achievement < 94) baseRa = 15.2;
    else if (achievement < 97) baseRa = 16.8;
    else if (achievement < 98) baseRa = 20.0;
    else if (achievement < 99) baseRa = 20.3;
    else if (achievement < 99.5) baseRa = 20.8;
    else if (achievement < 100) baseRa = 21.1;
    else if (achievement < 100.5) baseRa = 21.6;
    return Math.floor(ds * (Math.min(100.5, achievement) / 100) * baseRa);
}

/** B40 Rating 算法（与 PHP 端 computeRa 一致） */
function computeRaB40(ds, achievement) {
    var baseRa = 15.0;
    if (achievement >= 50 && achievement < 60) baseRa = 5.0;
    else if (achievement < 70) baseRa = 6.0;
    else if (achievement < 75) baseRa = 7.0;
    else if (achievement < 80) baseRa = 7.5;
    else if (achievement < 90) baseRa = 8.0;
    else if (achievement < 94) baseRa = 9.0;
    else if (achievement < 97) baseRa = 9.4;
    else if (achievement < 98) baseRa = 10.0;
    else if (achievement < 99) baseRa = 11.0;
    else if (achievement < 99.5) baseRa = 12.0;
    else if (achievement < 99.99) baseRa = 13.0;
    else if (achievement < 100) baseRa = 13.5;
    else if (achievement < 100.5) baseRa = 14.0;
    return Math.floor(ds * (Math.min(100.5, achievement) / 100) * baseRa);
}

/**
 * 从查分器原始数据构建 Best 列表（浏览器端，与 PHP 端 buildBestList 一致）
 * @param {Array} charts - 原始成绩数组（来自查分器 API）
 * @param {number} size - 取前 N 个
 * @param {boolean} isB50 - 是否 B50 模式（影响 Rating 算法）
 * @param {Object} titleToIdMap - 曲名 → ID 的映射表（从 music_data 构建）
 */
function buildBestListBrowser(charts, size, isB50, titleToIdMap) {
    var rateMap = { 'd': 0, 'c': 1, 'b': 2, 'bb': 3, 'bbb': 4, 'a': 5, 'aa': 6, 'aaa': 7, 's': 8, 'sp': 9, 'ss': 10, 'ssp': 11, 'sss': 12, 'sssp': 13 };
    var fcMap = ['', 'fc', 'fcp', 'ap', 'app'];
    var list = [];
    for (var i = 0; i < charts.length; i++) {
        var c = charts[i];
        var ds = c.ds;
        var achievement = c.achievements;
        var ra = isB50 ? computeRaB50(ds, achievement) : computeRaB40(ds, achievement);
        // 通过曲名查找歌曲 ID（用于封面图和详情跳转）
        var musicId = c.id || (titleToIdMap ? (titleToIdMap[c.title] || '') : '');
        list.push({
            id: musicId,
            title: c.title,
            diff: c.level_index,
            ds: ds,
            level: c.level,
            achievement: achievement,
            ra: ra,
            fc: (c.fc || '').toLowerCase(),
            fs: (c.fs || '').toLowerCase(),
            rate: c.rate || '',
            type: (c.type || 'sd').toLowerCase(),
            level_label: c.level_label || '',
            dxScore: parseInt(c.dxScore || 0, 10)
        });
    }
    list.sort(function (a, b) { return b.ra - a.ra; });
    return list.slice(0, size);
}

/**
 * 从缓存的乐曲数据中构建 曲名→ID 映射表
 * （与 PHP 端 findMusicIdByTitle 一致）
 */
function buildTitleToIdMap(musicData) {
    var map = {};
    for (var i = 0; i < musicData.length; i++) {
        var m = musicData[i];
        if (m.title && m.id) {
            map[m.title] = String(m.id);
        }
    }
    return map;
}

/**
 * 浏览器端渲染 Best 成绩单（HTML 卡片式布局）
 * 需要加载乐曲数据以获取歌曲 ID（用于封面图显示）
 */
async function renderBestCards(data, mode, username) {
    var isB50 = (mode === 'b50');
    var sdLimit = isB50 ? 35 : 25;
    var dxLimit = 15;

    // 加载乐曲数据，构建 曲名→ID 映射表（用于封面图）
    var musicData = await loadMusicData();
    var titleToIdMap = buildTitleToIdMap(musicData);

    var sdCharts = data.charts.sd || [];
    var dxCharts = data.charts.dx || [];
    var sdBest = buildBestListBrowser(sdCharts, sdLimit, isB50, titleToIdMap);
    var dxBest = buildBestListBrowser(dxCharts, dxLimit, isB50, titleToIdMap);

    // 计算 Rating
    var sdRating = 0;
    for (var si = 0; si < sdBest.length; si++) {
        sdRating += isB50 ? computeRaB50(sdBest[si].ds, sdBest[si].achievement) : computeRaB40(sdBest[si].ds, sdBest[si].achievement);
    }
    var dxRating = 0;
    for (var di = 0; di < dxBest.length; di++) {
        dxRating += isB50 ? computeRaB50(dxBest[di].ds, dxBest[di].achievement) : computeRaB40(dxBest[di].ds, dxBest[di].achievement);
    }
    var playerRating = sdRating + dxRating;

    // 难度颜色映射
    var bgColors = ['#2da023', '#c8a500', '#c83746', '#822db9', '#cdbcdc'];
    var diffLabels = ['Basic', 'Adv', 'Exp', 'Master', 'Re:Master'];
    var typeLabels = { 'sd': '标准', 'dx': 'DX' };
    var rateLabels = { 'd':'D','c':'C','b':'B','bb':'BB','bbb':'BBB','a':'A','aa':'AA','aaa':'AAA','s':'S','sp':'S+','ss':'SS','ssp':'SS+','sss':'SSS','sssp':'SSS+' };
    var fcLabels = { 'fc':'FC','fcp':'FC+','ap':'AP','app':'AP+' };
    var fsLabels = { 'fs':'FS','fsp':'FS+','fsd':'FSD','fsdp':'FSD+','sync':'SYNC' };

    function makeCard(song) {
        var dIdx = Math.min(Math.max(0, parseInt(song.diff, 10)), 4);
        var bgColor = bgColors[dIdx];
        var typeLabel = typeLabels[song.type] || '标准';
        var typeCls = song.type === 'dx' ? 'type-dx' : 'type-sd';
        var diffStr = song.level_label || (diffLabels[dIdx] || '???');
        var rateKey = (song.rate || '').toLowerCase();
        var rateText = rateLabels[rateKey] || '';
        var fcText = fcLabels[song.fc] || '';
        var fsText = fsLabels[song.fs] || '';

        return '<div class="best-card" style="background:' + bgColor + '">' +
            '<img class="best-cover" src="https://cdn.jsdmirror.com/gh/nkqa/maimai-cover-images@main/covers/' + getCoverLen5Id(song.id) + '.png" alt="" crossorigin="anonymous" onerror="this.style.display=\'none\'">' +
            '<div class="best-info">' +
                '<div class="best-row1"><span class="best-type-badge ' + typeCls + '">' + typeLabel + '</span><span class="best-diff">' + diffStr + '</span></div>' +
                '<div class="best-row2"><span class="best-title">' + song.title + '</span>' + (rateText ? '<span class="best-rate">' + rateText + '</span>' : '') + '</div>' +
                '<div class="best-row3">' + parseFloat(song.achievement).toFixed(4) + '%</div>' +
                (song.dxScore > 0 ? '<div class="best-row4">DX分数: ' + song.dxScore + '</div>' : '') +
                ((fcText || fsText) ? '<div class="best-row5">' +
                    (fcText ? '<span class="best-fc">' + fcText + '</span>' : '') +
                    (fsText ? '<span class="best-fs">' + fsText + '</span>' : '') +
                '</div>' : '') +
                '<div class="best-ra">R:' + song.ra + '</div>' +
            '</div>' +
        '</div>';
    }

    var html =
        '<div class="best-browser-header">' +
            '<div class="best-header-left">' +
                '<span class="best-nickname">' + (data.nickname || username) + '</span>' +
                '<span class="best-rating-text">' + sdRating + '+' + dxRating + '=' + playerRating + '</span>' +
            '</div>' +
            (data.plate ? '<span class="best-plate">' + data.plate + '</span>' : '') +
        '</div>';

    if (sdBest.length > 0) {
        html += '<div class="best-section-label">Best ' + sdBest.length + ' (SD)</div>';
        html += '<div class="best-grid">';
        for (var s = 0; s < sdBest.length; s++) { html += makeCard(sdBest[s]); }
        html += '</div>';
    }

    if (sdBest.length > 0 && dxBest.length > 0) {
        html += '<div class="best-separator"><span>Best ' + dxBest.length + ' (DX)</span></div>';
    }

    if (dxBest.length > 0) {
        html += '<div class="best-grid">';
        for (var d = 0; d < dxBest.length; d++) { html += makeCard(dxBest[d]); }
        html += '</div>';
    }

    html += '<div class="best-footer-note">Generated by <a href="https://mcneko.com/tools/maimai/" target="_blank" style="color:#888;text-decoration:none">mcneko.com/tools/maimai/</a></div>';

    // 输出成绩单（不含下载按钮）
    showResult('res-best', '<div class="best-result-wrap" id="best-screenshot-target">' + html + '</div>');

    // 显示"生成图片并下载"按钮（在查询按钮下方）
    var btnWrap = document.getElementById('btn-best-download-wrap');
    if (btnWrap) btnWrap.style.display = '';
}

/**
 * 使用 html2canvas 将浏览器端渲染的成绩单转为 PNG 图片并触发下载
 */
async function downloadBestImage() {
    var btn = document.getElementById('btn-best-download');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-icon btn-spinner"></span> 正在生成图片...';
    }

    try {
        var target = document.getElementById('best-screenshot-target');
        if (!target) {
            alert('未找到成绩单内容');
            return;
        }

        // 检查 html2canvas 是否已加载
        if (typeof html2canvas === 'undefined') {
            alert('图片生成库尚未加载完成，请稍后再试');
            return;
        }

        var canvas = await html2canvas(target, {
            backgroundColor: '#121226',
            scale: 2,
            useCORS: true,
            allowTaint: false,
            logging: false
        });

        // 触发下载（文件名从当前查询参数获取）
        var mode = (document.getElementById('best-mode') || {}).value || 'b50';
        var user = (document.getElementById('best-user') || {}).value || 'player';
        var link = document.createElement('a');
        link.download = 'best_' + mode + '_' + user + '.png';
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } catch (e) {
        console.error('[downloadBestImage] 生成失败:', e);
        alert('图片生成失败: ' + e.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<span class="btn-icon">&#x2B07;</span> 生成图片并下载';
        }
    }
}

// ========== Best 面板：生成方式切换时控制提示文字和 Turnstile 显隐 ==========
(function () {
    var modeSelect = document.getElementById('best-render-mode');
    var hintEl = document.getElementById('best-browser-hint');
    var turnstileContainer = document.getElementById('recaptcha-container');

    function updateBestUI() {
        if (!modeSelect || !hintEl || !turnstileContainer) return;
        var isBrowser = (modeSelect.value === 'browser');
        // 提示文字：仅浏览器模式显示
        hintEl.style.display = isBrowser ? '' : 'none';
        // Turnstile：仅服务端模式显示
        turnstileContainer.style.display = isBrowser ? 'none' : '';
        // 下载按钮：切换模式时始终隐藏，仅 renderBestCards 渲染完成后显示
        var btnWrap = document.getElementById('btn-best-download-wrap');
        if (btnWrap) btnWrap.style.display = 'none';
    }

    if (modeSelect) {
        modeSelect.addEventListener('change', updateBestUI);
        // 初始化执行一次
        updateBestUI();
    }
})();

async function doBest() {
    var mode = document.getElementById('best-mode').value;
    var user = document.getElementById('best-user').value.trim();
    var renderMode = document.getElementById('best-render-mode').value;
    if (!user) return showResult('res-best', '请输入用户名或QQ号', true);

    // ====== 服务端生成模式（需要 Turnstile） ======
    if (renderMode === 'server') {
        try {
            var turnstileToken = '';
            if (typeof window.turnstile !== 'undefined' && typeof turnstile.getResponse === 'function') {
                turnstileToken = turnstile.getResponse();
            }
            if (!turnstileToken) {
                return showResult('res-best', '请先完成人机验证（Turnstile）', true);
            }
        } catch (e) {
            return showResult('res-best', 'Turnstile 加载异常，请刷新页面重试: ' + e.message, true);
        }

        showLoading('res-best');

        try {
            var r = await apiGet(mode, { username: user, turnstile_token: turnstileToken });

            if (r.status !== 'ok') {
                return showResult('res-best', r.data || '查询失败，请重试', true);
            }

            resetTurnstile();

            if (r.data && r.data.image_base64) {
                showResult('res-best',
                    '<div style="text-align:center">' +
                    '<img src="data:image/png;base64,' + r.data.image_base64 + '" style="max-width:100%;border-radius:8px;" alt="Best成绩单">' +
                    '<br><br><a href="data:image/png;base64,' + r.data.image_base64 + '" download="best_' + mode + '_' + encodeURIComponent(user) + '.png" ' +
                    'style="color:#e94560;text-decoration:none;padding:8px 20px;border:1px solid #e94560;border-radius:6px;display:inline-block">下载图片</a>' +
                    '</div>'
                );
                return;
            }

            if (typeof r.data === 'object') {
                var d = r.data;
                var playerRating = d.player_rating || (d.sd_rating + d.dx_rating);
                var h =
                    '<div style="margin-bottom:12px">' +
                        '<strong style="font-size:16px;color:#fff">' + (d.nickname || user) + '</strong>' +
                        '<span style="color:#e94560;font-weight:bold;margin-left:12px">Rating: ' + playerRating + '</span>' +
                    '</div>';
                ['sd_best', 'dx_best'].forEach(function (key) {
                    var list = d[key];
                    if (!list || !list.length) return;
                    var label = key === 'sd_best' ? 'SD Best (' + list.length + ')' : 'DX Best (' + list.length + ')';
                    h += '<p style="color:#aaa;margin:14px 0 6px;font-weight:bold">' + label + '</p>';
                    h += '<table class="ds-table"><tr><th>#</th><th>曲目</th><th>难度</th><th>达成率</th><th>RA</th></tr>';
                    list.forEach(function (item, i) {
                        var diffs = ['Basic', 'Adv', 'Exp', 'Mst', 'Re:M'];
                        h += '<tr><td>' + (i + 1) + '</td><td>' + item.title + '</td><td>' + diffs[item.diff] + ' ' + item.level + '</td><td>' + item.achievement + '%</td><td style="color:#e94560;font-weight:bold">' + item.ra + '</td></tr>';
                    });
                    h += '</table>';
                });
                showResult('res-best', h);
            } else {
                showResult('res-best', r.data);
            }
        } catch (e) {
            showResult('res-best', '查询出错: ' + (e.message || '未知错误'), true);
        }

    } else {
        // ====== 浏览器生成模式（无需 Turnstile，直接从浏览器请求查分器 API） ======
        showLoading('res-best');

        try {
            var payload = { username: user };
            if (mode === 'b50') payload.b50 = true;

            // 直接向 diving-fish 查分器 API 请求，不经过本地 PHP 中转
            var r = await fetch('https://www.diving-fish.com/api/maimaidxprober/query/player', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!r.ok) {
                if (r.status === 400) {
                    return showResult('res-best', '未找到此玩家，请确保此玩家的用户名和查分器中的用户名相同。<br><br>请确认您在 <a href="https://maimai.diving-fish.com/" target="_blank" style="color:#e94560;text-decoration:underline">https://maimai.diving-fish.com/</a> 注册并上传了您的成绩', true);
                }
                if (r.status === 403) {
                    return showResult('res-best', '该用户禁止了其他人获取数据。', true);
                }
                return showResult('res-best', '查询失败（HTTP ' + r.status + '），请重试', true);
            }

            var data = await r.json();

            await renderBestCards(data, mode, user);

        } catch (e) {
            showResult('res-best', '查询出错: ' + (e.message || '未知错误'), true);
        }
    }
}

// ========== Cloudflare Turnstile 管理 ==========
var turnstileWidgetId = null;
var _turnstileSiteKey = '';
var _turnstileRetryCount = 0;
const _TURNSTILE_MAX_RETRY = 10;

/**
 * 从后端获取 Turnstile Site Key（密钥不硬编码在前端代码中）
 */
async function loadTurnstileSiteKey() {
    try {
        var r = await apiGet('turnstile_config');
        if (r.status === 'ok' && r.site_key) {
            _turnstileSiteKey = r.site_key;
            console.log('[Turnstile] Site Key 已加载');
        }
    } catch (e) {
        console.warn('[Turnstile] Site Key 加载失败:', e.message);
    }
}

/**
 * Turnstile API 加载完成后的回调（由 <script onload=...> 触发）
 */
window.onTurnstileLoadCallback = async function () {
    console.log('[Turnstile] API 已加载，开始渲染组件...');
    await loadTurnstileSiteKey();
    if (!_turnstileSiteKey) {
        console.error('[Turnstile] Site Key 为空，跳过渲染');
        return;
    }
    var container = document.getElementById('recaptcha-container');
    if (!container) return;

    try {
        turnstileWidgetId = turnstile.render(container, {
            sitekey: _turnstileSiteKey,
            theme: 'dark',
            callback: function () { /* 验证通过 */ }
        });
        console.log('[Turnstile] 组件渲染成功, widgetId=' + turnstileWidgetId);
    } catch (e) {
        console.error('[Turnstile] 渲染失败:', e.message);
    }
};

/**
 * 重置 Turnstile（每次查询成功后调用）
 */
function resetTurnstile() {
    if (turnstileWidgetId !== null && window.turnstile) {
        try {
            turnstile.remove(turnstileWidgetId);
            turnstileWidgetId = null;
            // 重新渲染
            var container = document.getElementById('recaptcha-container');
            if (container && typeof turnstile.render === 'function') {
                turnstileWidgetId = turnstile.render(container, {
                    sitekey: _turnstileSiteKey,
                    theme: 'dark'
                });
            }
        } catch (e) {}
    }
}
