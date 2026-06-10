<?php
/**
 * 查歌功能
 * 对应 Python 版本的 search_music: "查歌<乐曲标题的一部分>"
 *
 * 用法：?action=search&keyword=标题关键词
 */

require_once __DIR__ . '/MusicData.php';

$musicList = MusicList::load();

$action = $_GET['action'] ?? '';
if ($action !== 'search') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '无效的 action'], JSON_UNESCAPED_UNICODE);
    exit;
}

$keyword = trim($_GET['keyword'] ?? '');
if ($keyword === '') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '请输入查询关键词'], JSON_UNESCAPED_UNICODE);
    exit;
}

$res = $musicList->filter(title_search: $keyword);

if (count($res) === 0) {
    echo json_encode(['status' => 'ok', 'data' => '没有找到这样的乐曲。'], JSON_UNESCAPED_UNICODE);
} elseif (count($res) >= 50) {
    echo json_encode([
        'status' => 'ok',
        'data' => sprintf('结果过多（%d 条），请缩小查询范围。', count($res))
    ], JSON_UNESCAPED_UNICODE);
} else {
    $result = '';
    foreach ($res as $music) {
        $result .= sprintf("%s. %s\n", $music->id, $music->title);
    }
    echo json_encode(['status' => 'ok', 'data' => trim($result)], JSON_UNESCAPED_UNICODE);
}
