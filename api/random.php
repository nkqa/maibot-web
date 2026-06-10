<?php
/**
 * 随机歌曲功能
 * 对应 Python 版本：
 *   - mr: "XXXmaimaiXXX什么" -> 随机一首歌
 *   - spec_rand: "随个[dx/标准][绿黄红紫白]<难度>" -> 按条件随机
 *
 * 用法：
 *   ?action=random                    - 完全随机
 *   ?action=random&type=dx&level=13+  - DX 13+ 随机
 *   &action=random&diff=紫&level=14   - 紫 14 随机
 */

require_once __DIR__ . '/MusicData.php';
require_once __DIR__ . '/tool.php';

$config = require __DIR__ . '/config.php';
$musicList = MusicList::load();

$action = $_GET['action'] ?? '';

// "XXXmaimaiXXX什么" -> 完全随机一首歌
if ($action === 'random') {
    $type = $_GET['type'] ?? '';
    $level = $_GET['level'] ?? '';
    $diff = $_GET['diff'] ?? ''; // 绿黄红紫白

    if ($type || $level || $diff) {
        // 带条件的随机（spec_rand）
        $levelLabels = ['绿', '黄', '红', '紫', '白'];

        $tp = [];
        $typeLower = strtolower($type);
        if ($typeLower === 'dx') {
            $tp = ['DX'];
        } elseif ($typeLower === 'sd' || $typeLower === '标准') {
            $tp = ['SD'];
        }

        $filterParams = [];
        if ($level !== '') {
            $filterParams['level'] = $level;
        }
        if (!empty($tp)) {
            $filterParams['type'] = $tp;
        }
        if ($diff !== '' && false !== ($idx = array_search($diff, $levelLabels))) {
            $filterParams['diff'] = [$idx];
        }

        $filtered = $musicList->filter(...$filterParams);
        if (count($filtered) === 0) {
            json_response('error', '没有这样的乐曲哦。');
            exit;
        }
        $music = $filtered->random();
    } else {
        // 完全随机（mr）
        $music = $musicList->random();
    }

    json_response('ok', format_song($music));
}

/**
 * 格式化乐曲信息为可读文本
 */
function format_song(Music $music): string
{
    global $config;
    $coverId = get_cover_len5_id($music->id);
    $coverUrl = sprintf($config['cover_url_template'], $coverId);
    $levels = implode('/', $music->level);

    return sprintf(
        "%s. %s\n封面: %s\n难度: %s",
        $music->id,
        $music->title,
        $coverUrl,
        $levels
    );
}

function json_response(string $status, string $data): void
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => $status, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
