<?php
/**
 * 查询乐曲信息 / 谱面信息功能
 * 对应 Python 版本的 query_chart:
 *   "[绿黄红紫白]id<歌曲编号>" -> 查询乐曲信息或谱面信息
 *
 * 用法：
 *   ?action=query&id=5          - 查询乐曲基本信息
 *   ?action=query&id=5&diff=紫   - 查询指定难度的谱面信息
 */

require_once __DIR__ . '/MusicData.php';
require_once __DIR__ . '/tool.php';

$config = require __DIR__ . '/config.php';
$musicList = MusicList::load();

$action = $_GET['action'] ?? '';
$id = $_GET['id'] ?? '';
$diff = $_GET['diff'] ?? ''; // 绿黄红紫白

if ($action !== 'query' || $id === '') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '请提供歌曲 ID，格式：?action=query&id=歌曲编号[&diff=绿黄红紫白]'], JSON_UNESCAPED_UNICODE);
    exit;
}

$music = $musicList->byId($id);
if (!$music) {
    echo json_encode(['status' => 'error', 'data' => '未找到该乐曲'], JSON_UNESCAPED_UNICODE);
    exit;
}

$levelLabels = ['绿', '黄', '红', '紫', '白'];
$levelNames = ['Basic', 'Advanced', 'Expert', 'Master', 'Re: MASTER'];
$coverId = get_cover_len5_id($music->id);
$coverUrl = sprintf($config['cover_url_template'], $coverId);

if ($diff !== '') {
    // 查询谱面详情
    $idx = array_search($diff, $levelLabels);
    if ($idx === false) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'data' => '无效的难度标识，请使用 绿/黄/红/紫/白'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $chart = $music->charts[$idx] ?? null;
    if (!$chart) {
        echo json_encode(['status' => 'error', 'data' => '未找到该谱面'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $ds = $music->ds[$idx];
    $level = $music->level[$idx];
    $notes = $chart->notes;

    if (count($notes) === 4) {
        $msg = sprintf(
            "%s %s(%s)\nTAP: %d\nHOLD: %d\nSLIDE: %d\nBREAK: %d\n谱师: %s",
            $levelNames[$idx],
            $level,
            $ds,
            $notes[0],
            $notes[1],
            $notes[2],
            $notes[3],
            $chart->charter
        );
    } else {
        $msg = sprintf(
            "%s %s(%s)\nTAP: %d\nHOLD: %d\nSLIDE: %d\nTOUCH: %d\nBREAK: %d\n谱师: %s",
            $levelNames[$idx],
            $level,
            $ds,
            $notes[0],
            $notes[1],
            $notes[2],
            $notes[3],
            $notes[4],
            $chart->charter
        );
    }

    echo json_encode([
        'status' => 'ok',
        'data' => [
            'title' => $music->title,
            'id' => $music->id,
            'cover' => $coverUrl,
            'chart_info' => $msg
        ]
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} else {
    // 查询乐曲基本信息
    echo json_encode([
        'status' => 'ok',
        'data' => [
            'id' => $music->id,
            'title' => $music->title,
            'cover' => $coverUrl,
            'artist' => $music->artist,
            'genre' => $music->genre,
            'bpm' => $music->bpm,
            'version' => $music->version,
            'type' => $music->type,
            'levels' => implode('/', $music->level)
        ]
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
