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

// ========== LXNS API（浏览器直接请求） ==========
const LXNS_BASE = 'https://maimai.lxns.net/api/v0/maimai';

/** 缓存：别名列表 { songId: [alias1, alias2, ...] } */
var _lxnsAliasCache = null;

/** 获取 LXNS 单曲详情（含各难度谱师、notes 等） */
async function fetchLxnsSong(songId) {
    try {
        var res = await fetch(LXNS_BASE + '/song/' + songId);
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        console.warn('[LXNS] 获取曲目详情失败:', e.message);
        return null;
    }
}

/** 获取 LXNS 别名列表（全局缓存一次） */
async function fetchLxnsAliases() {
    if (_lxnsAliasCache) return _lxnsAliasCache;
    try {
        var res = await fetch(LXNS_BASE + '/alias/list');
        if (!res.ok) { _lxnsAliasCache = {}; return _lxnsAliasCache; }
        var list = await res.json();
        var map = {};
        // 实际格式：{ aliases: [{ song_id: 8, aliases: ["别名1", "别名2"] }, ...] }
        (list.aliases || []).forEach(function (a) {
            map[a.song_id] = a.aliases || [];
        });
        _lxnsAliasCache = map;
        return map;
    } catch (e) {
        console.warn('[LXNS] 获取别名列表失败:', e.message);
        _lxnsAliasCache = {};
        return _lxnsAliasCache;
    }
}

/** 获取 LXNS 完整曲目列表（用于查歌） */
async function fetchLxnsSongList() {
    try {
        var res = await fetch(LXNS_BASE + '/song/list');
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        console.warn('[LXNS] 获取曲目列表失败:', e.message);
        return null;
    }
}

/** 版本号 → 中文名映射 */
const VERSION_MAP = {
    'maimai': '舞萌', 'maimaiPLUS': '舞萌+',
    'maimaiGreeN': '舞萌 GreeN', 'maimaiGreeNPLUS': '舞萌 GreeN+',
    'maimaiORANGE': '舞萌 ORANGE', 'maimaiORANGEPLUS': '舞萌 ORANGE+',
    'maimaiPiNK': '舞萌 PiNK', 'maimaiPiNKPLUS': '舞萌 PiNK+',
    'maimaiMURASAKi': '舞萌 MURASAKi', 'maimaiMURASAKiPLUS': '舞萌 MURASAKi+',
    'maimaiMiLK': '舞萌 MiLK', 'maimaiMiLKPLUS': '舞萌 MiLK+',
    'maimaiFiNALE': '舞萌 FiNALE',
    'maimaiDX': 'maimai DX', 'maimaiDXPLUS': 'maimai DX+',
    'maimaiDX2021': 'maimai DX 2021', 'maimaiDX2022': 'maimai DX 2022',
    'maimaiDX2023': 'maimai DX 2023', 'maimaiDX2024': 'maimai DX 2024',
    'maimaiDX2025': 'maimai DX 2025'
};

/** 版本号 → 简称 */
const VERSION_SHORT = {
    'maimai': '初代', 'maimaiPLUS': '+', 'maimaiGreeN': 'G', 'maimaiGreeNPLUS': 'G+',
    'maimaiORANGE': 'O', 'maimaiORANGEPLUS': 'O+', 'maimaiPiNK': 'P', 'maimaiPiNKPLUS': 'P+',
    'maimaiMURASAKi': 'M', 'maimaiMURASAKiPLUS': 'M+', 'maimaiMiLK': 'MiLK', 'maimaiMiLKPLUS': 'MiLK+',
    'maimaiFiNALE': 'FiNALE', 'maimaiDX': 'DX', 'maimaiDXPLUS': 'DX+',
    'maimaiDX2021': '2021', 'maimaiDX2022': '2022', 'maimaiDX2023': '2023',
    'maimaiDX2024': '2024', 'maimaiDX2025': '2025'
};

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
    var coverUrl = 'https://rhythm-games-cover-images.mcneko.com/maimai/' + getCoverLen5Id(id) + '.png';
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

// ========== 2. 查歌（LXNS 完整曲目列表 + 多字段搜索） ==========
var _lxnsSongListCache = null;

/** 获取封面 URL（与后端 get_cover_len5_id 逻辑一致：DX ID 减 10000 后补零） */
function getCoverUrl(songId) {
    return 'https://rhythm-games-cover-images.mcneko.com/maimai/' + getCoverLen5Id(songId) + '.png';
}

/** 从 LXNS difficulties 对象中提取指定类型的难度等级 */
function extractLevelsByType(difficulties, typeKey) {
    var levels = [];
    var list = difficulties[typeKey] || [];
    for (var i = 0; i < list.length; i++) levels.push(list[i].level);
    return levels;
}

async function doSearch() {
    var kw = document.getElementById('search-keyword').value.trim();
    if (!kw) return showResult('res-search', '请输入关键词', true);
    showLoading('res-search');

    // 从 LXNS 获取完整曲目列表（缓存）
    if (!_lxnsSongListCache) {
        var listData = await fetchLxnsSongList();
        if (!listData || !listData.songs) return showResult('res-search', '无法获取曲目数据，请稍后重试', true);
        _lxnsSongListCache = listData.songs;
    }

    // 同时获取别名列表（用于别名搜索）
    var aliasMap = await fetchLxnsAliases();

    var songs = _lxnsSongListCache;
    var q = kw.toLowerCase();

    // 多字段模糊匹配：曲名、ID、BPM、艺术家、谱师、别名
    var results = [];
    for (var i = 0; i < songs.length; i++) {
        var s = songs[i];
        var hit = false;
        var fields = [
            String(s.id || ''),
            (s.title || '').toLowerCase(),
            (s.artist || '').toLowerCase(),
            String(s.bpm || '')
        ];
        for (var f = 0; f < fields.length; f++) {
            if (fields[f].indexOf(q) !== -1) { hit = true; break; }
        }
        // 谱师匹配（note_designer 字段）
        if (!hit && s.difficulties) {
            var allDiff = [];
            if (s.difficulties.standard) allDiff = allDiff.concat(s.difficulties.standard);
            if (s.difficulties.dx) allDiff = allDiff.concat(s.difficulties.dx);
            for (var c = 0; c < allDiff.length; c++) {
                if ((allDiff[c].note_designer || '').toLowerCase().indexOf(q) !== -1) { hit = true; break; }
            }
        }
        // 别名匹配（alias 列表）
        if (!hit && aliasMap[String(s.id)]) {
            var aliases = aliasMap[String(s.id)];
            for (var a = 0; a < aliases.length; a++) {
                if (aliases[a].toLowerCase().indexOf(q) !== -1) { hit = true; break; }
            }
        }
        if (hit) results.push(s);
    }

    if (results.length === 0) {
        return showResult('res-search', '没有找到匹配的乐曲', true);
    }
    if (results.length >= 100) {
        return showResult('res-search', '结果过多（' + results.length + ' 条），请缩小查询范围', true);
    }

    // 展开结果：同时有标准+DX的曲目拆为两条
    var displayItems = [];
    for (var j = 0; j < results.length; j++) {
        var song = results[j];
        var hasStd = song.difficulties && song.difficulties.standard && song.difficulties.standard.length > 0;
        var hasDx = song.difficulties && song.difficulties.dx && song.difficulties.dx.length > 0;
        if (hasStd && hasDx) {
            // 拆成两条
            displayItems.push({ song: song, mode: 'std' });
            displayItems.push({ song: song, mode: 'dx' });
        } else {
            displayItems.push({ song: song, mode: hasDx ? 'dx' : 'std' });
        }
    }

    var html = '<p style="color:#aaa;margin-bottom:10px;">找到 ' + displayItems.length + ' 条结果：</p>';
    html += '<div class="search-list">';

    for (var k = 0; k < displayItems.length; k++) {
        var item = displayItems[k];
        var song = item.song;
        var sid = String(song.id);
        var isDxMode = (item.mode === 'dx');

        // DX 模式下用 Diving-Fish 风格的 ID（原ID + 10000）
        var dfQueryId = isDxMode ? (parseInt(sid) + 10000) : sid;

        // 封面：直接用 getCoverUrl（与后端 get_cover_len5_id 逻辑一致，DX ID 自动减10000）
        var coverUrl = getCoverUrl(dfQueryId);
        var ver = song.version || '';
        // version 是数字（如 10000=初代, 11000=+, ...），转简称
        var verName = ver;
        if (ver >= 10000 && ver < 20000) verName = VERSION_SHORT['maimai'] || '初代';
        else if (ver >= 11000 && ver < 12000) verName = VERSION_SHORT['maimaiPLUS'] || '+';
        else if (ver >= 12000 && ver < 13000) verName = VERSION_SHORT['maimaiGreeN'] || 'G';
        else if (ver >= 12500 && ver < 12600) verName = VERSION_SHORT['maimaiGreeNPLUS'] || 'G+';
        else if (ver >= 13000 && ver < 14000) verName = VERSION_SHORT['maimaiORANGE'] || 'O';
        else if (ver >= 13500 && ver < 13600) verName = VERSION_SHORT['maimaiORANGEPLUS'] || 'O+';
        else if (ver >= 14000 && ver < 15000) verName = VERSION_SHORT['maimaiPiNK'] || 'P';
        else if (ver >= 14500 && ver < 14600) verName = VERSION_SHORT['maimaiPiNKPLUS'] || 'P+';
        else if (ver >= 15000 && ver < 16000) verName = VERSION_SHORT['maimaiMURASAKi'] || 'M';
        else if (ver >= 15500 && ver < 15600) verName = VERSION_SHORT['maimaiMURASAKiPLUS'] || 'M+';
        else if (ver >= 16000 && ver < 17000) verName = VERSION_SHORT['maimaiMiLK'] || 'MiLK';
        else if (ver >= 16500 && ver < 16600) verName = VERSION_SHORT['maimaiMiLKPLUS'] || 'MiLK+';
        else if (ver >= 17000 && ver < 18000) verName = VERSION_SHORT['maimaiFiNALE'] || 'FiNALE';
        else if (ver >= 19000 && ver < 19100) verName = VERSION_SHORT['maimaiDX'] || 'DX';
        else if (ver >= 19100 && ver < 19200) verName = VERSION_SHORT['maimaiDXPLUS'] || 'DX+';
        else if (ver >= 19200 && ver < 19300) verName = VERSION_SHORT['maimaiDX2021'] || '2021';
        else if (ver >= 19300 && ver < 19400) verName = VERSION_SHORT['maimaiDX2022'] || '2022';
        else if (ver >= 19400 && ver < 19500) verName = VERSION_SHORT['maimaiDX2023'] || '2023';
        else if (ver >= 19500 && ver < 19600) verName = VERSION_SHORT['maimaiDX2024'] || '2024';
        else if (ver >= 19600) verName = VERSION_SHORT['maimaiDX2025'] || '2025';

        var typeBadge = renderTypeBadge(isDxMode ? 'DX' : 'SD');

        // 难度等级（按模式只显示对应类型的难度）
        var lvHtml = '';
        var lvCls = ['lv-bas', 'lv-adv', 'lv-exp', 'lv-mst', 'lv-re'];
        var levels = extractLevelsByType(song.difficulties, isDxMode ? 'dx' : 'standard');
        for (var li = 0; li < levels.length && li < 5; li++) {
            lvHtml += '<span class="level-tag ' + lvCls[li] + '">' + levels[li] + '</span>';
        }

        // 封面：直接用完整 URL
        html += '<div class="search-item-rich" onclick="goQuery(' + dfQueryId + ')">' +
            '<img class="search-cover" src="' + coverUrl + '" alt="" onerror="this.style.display=\'none\'">' +
            '<div class="search-body">' +
                '<div class="search-title-row">' + typeBadge + '<strong>' + (song.title || '') + '</strong></div>' +
                '<div class="search-meta">ID:' + dfQueryId + ' | ' + verName + ' | ' + (isDxMode ? 'DX' : '标准') + ' | BPM:' + (song.bpm || '-') + '</div>' +
                '<div class="search-levels">' + lvHtml + '</div>' +
            '</div>' +
        '</div>';
    }
    html += '</div>';

    showResult('res-search', html);
}

// ========== 3. 乐曲/谱面查询（Diving-Fish 基础信息 + LXNS 谱师/别名） ==========
async function doQuery() {
    var id = document.getElementById('query-id').value.trim();
    var diff = document.getElementById('query-diff').value;
    if (!id) return showResult('res-query', '请输入歌曲编号', true);
    showLoading('res-query');

    // 并行请求 Diving-Fish 和 LXNS 数据
    var params = { id: id };
    if (diff) params.diff = diff;
    var dfPromise = apiGet('query', params);

    // LXNS 查询：DX ID（>=10000）需转回原始 ID（-10000）
    var lxnsId = (parseInt(id) >= 10000) ? String(parseInt(id) - 10000) : id;
    var lxnsPromise = fetchLxnsSong(lxnsId);
    var aliasPromise = fetchLxnsAliases();

    var r = await dfPromise;
    if (r.status !== 'ok') return showResult('res-query', r.data, true);

    var d = r.data;
    var lxnsData = await lxnsPromise;
    var aliasMap = await aliasPromise;

    if (typeof d === 'object' && d.title) {
        // ===== 乐曲基本信息 =====
        var levels = d.levels.split('/');
        var html = '';

        // 主信息卡片
        html += '<div class="song-card">' +
            '<img class="song-cover" src="' + d.cover + '" alt="cover" onerror="this.style.display=\'none\'">' +
            '<div class="song-info">' +
                '<h3>' + renderTypeBadge(d.type) + d.title + '</h3>' +
                '<p>ID: ' + d.id + ' | 艺术家: ' + d.artist + '</p>' +
                '<p>分类: ' + d.genre + ' | BPM: ' + d.bpm + ' | 版本: ' + (VERSION_SHORT[d.version] || d.version) + '</p>' +
                '<div class="song-levels">' + renderLevels(levels) + '</div>' +
            '</div>' +
        '</div>';

        // 音频播放
        html += '<audio class="song-audio" controls preload="none" style="width:100%;margin-top:10px;">' +
            '<source src="https://assets2.lxns.net/maimai/music/' + parseInt(d.id, 10) + '.mp3" type="audio/mpeg">' +
            '您的浏览器不支持音频播放' +
        '</audio>';

        // ===== LXNS 补充信息：各难度谱师（标准/DX 分开显示） =====
        if (lxnsData && lxnsData.id) {
            var diffNames = ['Basic', 'Advanced', 'Expert', 'Master', 'Re:MASTER'];
            var diffCls = ['lv-bas', 'lv-adv', 'lv-exp', 'lv-mst', 'lv-re'];

            /** 渲染单个谱面表格 */
            function renderCharterTable(charts, label) {
                if (!charts || charts.length === 0) return '';
                var h = '<div class="song-section"><h4 class="section-title-sm">' + label + '</h4><table class="charter-table">';
                h += '<tr><th>难度</th><th>等级</th><th>定数</th><th>谱师</th></tr>';
                for (var ci = 0; ci < charts.length && ci < 5; ci++) {
                    var ch = charts[ci];
                    var di = ch.difficulty;
                    h += '<tr>' +
                        '<td><span class="level-tag ' + diffCls[di] + '">' + diffNames[di] + '</span></td>' +
                        '<td>' + (ch.level || '-') + '</td>' +
                        '<td>' + (ch.level_value != null ? ch.level_value : '-') + '</td>' +
                        '<td>' + (ch.note_designer || '-') + '</td>' +
                    '</tr>';
                }
                h += '</table></div>';
                return h;
            }

            // 标准谱面
            var stdCharts = lxnsData.difficulties ? lxnsData.difficulties.standard : [];
            html += renderCharterTable(stdCharts, '各难度谱面信息（标准）');

            // DX 谱面
            var dxCharts = lxnsData.difficulties ? lxnsData.difficulties.dx : [];
            html += renderCharterTable(dxCharts, '各难度谱面信息（DX）');
        }

        // ===== 别名（用原始 ID 查找） =====
        var aliases = aliasMap[lxnsId];
        if (aliases && aliases.length > 0) {
            var aliasStr = aliases.map(function(a){ return '<span class="alias-tag">' + a + '</span>'; }).join('');
            html += '<div class="song-section"><h4 class="section-title-sm">乐曲别名</h4><div class="alias-list">' + aliasStr + '</div></div>';
        }

        showResult('res-query', html);
    } else if (typeof d === 'string' || d.chart_info) {
        // 谱面详情（原有逻辑保持不变）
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
    if (!mid || mid === '' || mid === 'undefined' || mid === 'null') return '00000';
    mid = parseInt(mid, 10);
    if (isNaN(mid) || !isFinite(mid)) return '00000';
    if (mid > 10000 && mid <= 11000) mid -= 10000;
    var s = String(mid);
    while (s.length < 5) s = '0' + s;
    return s;
}

/**
 * 加载乐曲数据（直接从 Diving-Fish 公开 API 获取，缓存到 localStorage）
 */
var _musicDataCache = null;
var MUSIC_DATA_VERSION = '2026-06b'; // 更新此值可强制刷新缓存
var MUSIC_DATA_API = 'https://www.diving-fish.com/api/maimaidxprober/music_data';
async function loadMusicData() {
    // 内存缓存
    if (_musicDataCache) return _musicDataCache;

    // localStorage 缓存（带版本号）
    var lsKey = 'mai_music_data';
    var verKey = 'mai_music_data_ver';
    var cached = localStorage.getItem(lsKey);
    var savedVer = localStorage.getItem(verKey);

    if (cached && savedVer === MUSIC_DATA_VERSION) {
        try {
            _musicDataCache = JSON.parse(cached);
            console.log('[乐曲数据] 从 localStorage 加载 (' + _musicDataCache.length + ' 首)');
            return _musicDataCache;
        } catch (e) {}
    }

    // 从 Diving-Fish API 获取最新数据
    console.log('[乐曲数据] 正在从 Diving-Fish API 获取...');
    try {
        var res = await fetch(MUSIC_DATA_API);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        _musicDataCache = await res.json();
        try {
            localStorage.setItem(lsKey, JSON.stringify(_musicDataCache));
            localStorage.setItem(verKey, MUSIC_DATA_VERSION);
        } catch (e) {
            console.warn('[乐曲数据] 缓存写入失败:', e.message);
        }
        console.log('[乐曲数据] 已缓存 (' + _musicDataCache.length + ' 首)');
        return _musicDataCache;
    } catch (e) {
        console.error('[乐曲数据] 获取失败:', e.message);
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
        coverUrl: 'https://rhythm-games-cover-images.mcneko.com/maimai/' + getCoverLen5Id(music.id) + '.png',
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
        // 4级匹配：原始ID → 精确标题 → 规范化标题 → 子串模糊
        var musicId = c.id || '';
        if (!musicId && titleToIdMap) {
            musicId = (titleToIdMap.exact && titleToIdMap.exact[c.title]) || '';
        }
        if (!musicId && titleToIdMap && titleToIdMap.norm) {
            musicId = titleToIdMap.norm[normalizeTitle(c.title)] || '';
        }
        // 子串兜底：取规范化后最长的子串去查
        if (!musicId && titleToIdMap && titleToIdMap.substr) {
            var qNorm = normalizeTitle(c.title);
            if (qNorm && qNorm.length >= 4) {
                // 从长到短尝试子串匹配（越长越精确）
                for (var sl = Math.min(qNorm.length, 12); sl >= 4; sl--) {
                    for (var sp = 0; sp <= qNorm.length - sl; sp++) {
                        var sub = qNorm.substr(sp, sl);
                        if (titleToIdMap.substr[sub] && titleToIdMap.substr[sub].length === 1) {
                            musicId = titleToIdMap.substr[sub][0];
                            break;
                        }
                    }
                    if (musicId) break;
                }
            }
        }
        if (!musicId) console.warn('[Best封面] 未匹配到ID:', c.title, '| 原始ID:', c.id);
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
 * 规范化曲名（去空格、统一标点、去除版本后缀，用于模糊匹配）
 */
function normalizeTitle(title) {
    if (!title) return '';
    return String(title)
        .replace(/[\s\u3000\u00A0]+/g, '')           // 去除全角/半角空格
        .replace(/[。．.]+$/, '')                      // 去除末尾句号
        .replace(/[（）\(\)\[\]【】\{\}]/g, '')         // 去除各类括号
        .replace(/^[Ａ-Ｚａ-ｚ０-９]+$/, function(s) {  // 全角字母数字转半角
            var r = '';
            for (var i = 0; i < s.length; i++) {
                var c = s.charCodeAt(i);
                if (c >= 0xFF10 && c <= 0xFF19) r += String.fromCharCode(c - 0xFEE0);  // 全角数字
                else if (c >= 0xFF21 && c <= 0xFF3A || c >= 0xFF41 && c <= 0xFF5A) r += String.fromCharCode(c - 0xFEE0);  // 全角字母
                else r += s[i];
            }
            return r;
        })
        .toLowerCase();
}

/**
 * 从缓存的乐曲数据中构建 曲名→ID 映射表
 * 同时构建规范化版本 + 子串索引用于多级模糊匹配
 */
function buildTitleToIdMap(musicData) {
    var exactMap = {};
    var normMap = {};       // 规范化标题 → ID
    var substrMap = {};     // 子串 → [ID]（长度>=4的子串）
    for (var i = 0; i < musicData.length; i++) {
        var m = musicData[i];
        if (m.title && m.id) {
            var sid = String(m.id);
            exactMap[m.title] = sid;
            var norm = normalizeTitle(m.title);
            if (norm && !normMap[norm]) {
                normMap[norm] = sid;
            }
            // 构建子串索引（长度 >= 4 的连续子串）
            if (norm && norm.length >= 4) {
                for (var len = 4; len <= norm.length; len++) {
                    for (var start = 0; start <= norm.length - len; start++) {
                        var sub = norm.substr(start, len);
                        if (!substrMap[sub]) substrMap[sub] = [];
                        if (substrMap[sub].indexOf(sid) === -1) substrMap[sub].push(sid);
                    }
                }
            }
        }
    }
    return { exact: exactMap, norm: normMap, substr: substrMap };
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
            '<img class="best-cover" src="https://rhythm-games-cover-images.mcneko.com/maimai/' + getCoverLen5Id(song.id) + '.png" alt="" crossorigin="anonymous" onerror="this.style.display=\'none\'">' +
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

    // 输出成绩单（包裹在等比缩放容器内）
    showResult('res-best', '<div class="best-scaling-wrap"><div class="best-result-wrap" id="best-screenshot-target">' + html + '</div></div>');

    // 显示"生成图片并下载"按钮（在查询按钮下方）
    var btnWrap = document.getElementById('btn-best-download-wrap');
    if (btnWrap) btnWrap.style.display = '';
}

/**
 * 使用 html2canvas 将浏览器端渲染的成绩单转为 PNG 图片并触发下载
 * 参考 EasyMai 方案：临时修改样式截图，完成后恢复，确保任何屏幕输出一致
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

        if (typeof html2canvas === 'undefined') {
            alert('图片生成库尚未加载完成，请稍后再试');
            return;
        }

        // ===== 仿 EasyMai：临时修改样式进行截图 =====
        var wrap = target.closest('.best-scaling-wrap');

        // 保存原始样式
        var savedWrapTransform = wrap ? wrap.style.transform : '';
        var savedTargetWidth = target.style.width;
        var savedTargetMaxWidth = target.style.maxWidth;

        // 1. 移除父容器缩放（让内部以原始尺寸渲染）
        if (wrap) wrap.style.transform = 'none';

        // 2. 强制目标固定宽度
        target.style.width = '1200px';
        target.style.maxWidth = 'none';

        // 3. 等待浏览器重绘
        await new Promise(function(r) { return setTimeout(r, 100); });

        // 4. 截图（固定尺寸 + 2x 分辨率）
        var canvas = await html2canvas(target, {
            width: 1200,
            scale: 2,
            backgroundColor: '#121226',
            useCORS: true,
            allowTaint: false,
            logging: false
        });

        // 5. 恢复原始样式
        if (wrap) wrap.style.transform = savedWrapTransform;
        target.style.width = savedTargetWidth;
        target.style.maxWidth = savedTargetMaxWidth;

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
