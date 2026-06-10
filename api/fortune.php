<?php
/**
 * 今日舞萌运势功能
 * 对应 Python 版本的 jrwm: "今日舞萌" / "今日mai"
 *
 * 用法：?action=fortune&qq=QQ号
 */

require_once __DIR__ . '/MusicData.php';
require_once __DIR__ . '/tool.php';

$musicList = MusicList::load();
$action = $_GET['action'] ?? '';

if ($action !== 'fortune') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '无效的 action'], JSON_UNESCAPED_UNICODE);
    exit;
}

$qq = (int)($_GET['qq'] ?? 0);
if ($qq <= 0) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'data' => '请提供 QQ 号：?action=fortune&qq=QQ号'], JSON_UNESCAPED_UNICODE);
    exit;
}

$h = maimai_hash($qq);
$rp = $h % 100;

$wmList = ['拼机', '推分', '越级', '下埋', '夜勤', '练底力', '练手法', '打旧框', '干饭', '抓绝赞', '收歌'];
$wmValue = [];
for ($i = 0; $i < 11; $i++) {
    $wmValue[] = $h & 3;
    $h >>= 2;
}

$s = sprintf("今日人品值：%d\n", $rp);
for ($i = 0; $i < 11; $i++) {
    if ($wmValue[$i] === 3) {
        $s .= sprintf("宜 %s\n", $wmList[$i]);
    } elseif ($wmValue[$i] === 0) {
        $s .= sprintf("忌 %s\n", $wmList[$i]);
    }
}
$s .= "千雪提醒您：打机时不要大力拍打或滑动哦\n今日推荐歌曲：";

// 根据哈希值选一首推荐曲
$recommendIdx = abs(maimai_hash($qq)) % count($musicList);
$allMusic = iterator_to_array($musicList);
$music = $allMusic[$recommendIdx];

$coverId = get_cover_len5_id($music->id);
$coverUrl = sprintf('https://www.diving-fish.com/covers/%s.png', $coverId);

$s .= sprintf("\n%s. %s\n封面: %s\n难度: %s", $music->id, $music->title, $coverUrl, implode('/', $music->level));

echo json_encode(['status' => 'ok', 'data' => $s], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
