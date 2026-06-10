<?php
/**
 * 分数线计算功能
 * 对应 Python 版本的 query_score: "分数线 <难度+歌曲id> <分数线>"
 *
 * 用法：
 *   ?action=score_line&chart=紫799&line=100      - 计算分数线
 *   ?action=score_line&help=1                     - 显示帮助信息
 */

require_once __DIR__ . '/MusicData.php';
require_once __DIR__ . '/tool.php';

$musicList = MusicList::load();
$action = $_GET['action'] ?? '';

if ($action !== 'score_line') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '无效的 action'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 帮助模式
if (isset($_GET['help'])) {
    $helpText = <<<TXT
此功能为查找某首歌分数线设计。
命令格式：?action=score_line&chart=<难度+歌曲id>&line=<分数线>
例如：?action=score_line&chart=紫799&line=100
命令将返回分数线允许的 TAP GREAT 容错以及 BREAK 50落等价的 TAP GREAT 数。
以下为 TAP GREAT 的对应表：
GREAT/GOOD/MISS
TAP	1/2.5/5
HOLD	2/5/10
SLIDE	3/7.5/15
TOUCH	1/2.5/5
BREAK	5/12.5/25(外加200落)
TXT;

    require_once __DIR__ . '/tool.php';
    $base64 = text_to_image_base64($helpText);
    echo json_encode(['status' => 'ok', 'data' => $base64, 'type' => 'image_base64'], JSON_UNESCAPED_UNICODE);
    exit;
}

$chartParam = trim($_GET['chart'] ?? '');
$line = $_GET['line'] ?? null;

if ($chartParam === '' || $line === null) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '格式错误，添加 help=1 查看帮助信息'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 解析参数：如 "紫799" -> diff="紫", id="799"
$levelLabels = ['绿', '黄', '红', '紫', '白'];
$levelLabels2 = ['Basic', 'Advanced', 'Expert', 'Master', 'Re:MASTER'];

preg_match('/^([绿黄红紫白])(id)?([0-9]+)$/u', $chartParam, $grp);
if (empty($grp)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '格式错误，添加 help=1 查看帮助信息'], JSON_UNESCAPED_UNICODE);
    exit;
}

$levelIndex = array_search($grp[1], $levelLabels);
$chartId = $grp[3];
$lineVal = (float)$line;

$music = $musicList->byId($chartId);
if (!$music) {
    echo json_encode(['status' => 'error', 'data' => '未找到该乐曲'], JSON_UNESCAPED_UNICODE);
    exit;
}

$chart = $music->charts[$levelIndex] ?? null;
if (!$chart) {
    echo json_encode(['status' => 'error', 'data' => '未找到该谱面'], JSON_UNESCAPED_UNICODE);
    exit;
}

$tap = $chart->tap();
$slide = $chart->slide();
$hold = $chart->hold();
$touch = $chart->touch();
$brk = $chart->brk();

$totalScore = 500 * $tap + 1500 * $slide + 1000 * $hold + 500 * $touch + 2500 * $brk;
$breakBonus = 0.01 / $brk;
$break50Reduce = $totalScore * $breakBonus / 4;
$reduce = 101 - $lineVal;

if ($reduce <= 0 || $reduce >= 101) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '分数线必须在 1-100 之间'], JSON_UNESCAPED_UNICODE);
    exit;
}

$maxTapGreat = $totalScore * $reduce / 10000;
$tapGreatPct = 10000 / $totalScore;
$break50Eq = $break50Reduce / 100;
$break50Pct = $break50Reduce / $totalScore * 100;

$result = sprintf(
    "%s %s\n分数线 %.1f%% 允许的最多 TAP GREAT 数量为 %.2f(每个-%.4f%%),\nBREAK 50落(一共%d个)等价于 %.3f 个 TAP GREAT(-%.4f%%)",
    $music->title,
    $levelLabels2[$levelIndex],
    $lineVal,
    $maxTapGreat,
    $tapGreatPct,
    $brk,
    $break50Eq,
    $break50Pct
);

echo json_encode(['status' => 'ok', 'data' => $result], JSON_UNESCAPED_UNICODE);
