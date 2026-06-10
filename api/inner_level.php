<?php
/**
 * 定数查歌功能
 * 对应 Python 版本的 inner_level:
 *   "定数查歌 <定数>" 或 "定数查歌 <定数下限> <定数上限>"
 *
 * 用法：
 *   ?action=inner_level&ds=13.5           - 定数恰好为 13.5 的曲目
 *   ?action=inner_level&ds_min=13&ds_max=14 - 定数在 13~14 范围内的曲目
 */

require_once __DIR__ . '/MusicData.php';

$musicList = MusicList::load();
$action = $_GET['action'] ?? '';

if ($action !== 'inner_level') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '无效的 action'], JSON_UNESCAPED_UNICODE);
    exit;
}

$dsMin = $_GET['ds_min'] ?? null;
$dsMax = $_GET['ds_max'] ?? null;
$dsSingle = $_GET['ds'] ?? null;

$diffLabel = ['Bas', 'Adv', 'Exp', 'Mst', 'ReM'];

if ($dsSingle !== null && $dsMin === null) {
    // 单一定数
    $resultSet = innerLevelQuery($musicList, (float)$dsSingle);
} elseif ($dsMin !== null) {
    // 定数区间（只有下限时视为 >= 下限）
    $max = ($dsMax !== null) ? (float)$dsMax : 999;
    $resultSet = innerLevelQuery($musicList, (float)$dsMin, $max);
} else {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '命令格式：\n定数查歌?ds=<定数>\n或 定数查歌?ds_min=<下限>[&ds_max=<上限>]'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (count($resultSet) > 50) {
    echo json_encode([
        'status' => 'ok',
        'data' => sprintf('结果过多（%d 条），请缩小搜索范围。', count($resultSet))
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$s = '';
foreach ($resultSet as $elem) {
    $s .= sprintf("%s. %s %s %s(%s)\n", $elem['id'], $elem['title'], $elem['diff_label'], $elem['level'], $elem['ds']);
}

echo json_encode(['status' => 'ok', 'data' => trim($s)], JSON_UNESCAPED_UNICODE);

/**
 * 执行定数查询，返回结果数组
 */
function innerLevelQuery(MusicList $musicList, float $ds1, ?float $ds2 = null): array
{
    $result = [];

    if ($ds2 !== null) {
        $filtered = $musicList->filter(ds: [$ds1, $ds2]);
    } else {
        $filtered = $musicList->filter(ds: $ds1);
    }

    foreach ($filtered as $music) {
        foreach ($music->diff as $i) {
            $result[] = [
                'id' => $music->id,
                'title' => $music->title,
                'ds' => $music->ds[$i],
                'diff_label' => $GLOBALS['diffLabel'][$i],
                'level' => $music->level[$i]
            ];
        }
    }

    // 按 id 排序
    usort($result, fn($a, $b) => (int)$a['id'] <=> (int)$b['id']);

    return $result;
}
