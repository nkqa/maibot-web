<?php
/**
 * Best 50 成绩单功能
 * 对应 Python 版本的 best_50_pic: "b50 [用户名]"
 *
 * 用法：
 *   ?action=b50                    - 使用当前 QQ 号查询（需传入 qq 参数）
 *   ?action=b50&username=玩家用户名 - 按用户名查询
 *
 * 注意：B50 的 Rating 算法与 B40 不同！
 */

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/MusicData.php';
require_once __DIR__ . '/tool.php';

$config = require __DIR__ . '/config.php';
$action = $_GET['action'] ?? '';

if ($action !== 'b50') {
    http_response_code(400);
    safeJsonOut(['status' => 'error', 'data' => '无效的 action']);
    exit;
}

// 验证 Cloudflare Turnstile
$turnstileToken = $_POST['turnstile_token'] ?? $_GET['turnstile_token'] ?? '';
if (!verify_turnstile($turnstileToken)) {
    http_response_code(403);
    echo json_encode(['status' => 'error', 'data' => '人机验证失败，请重新验证后重试'], JSON_UNESCAPED_UNICODE);
    exit;
}

$username = trim($_GET['username'] ?? '');
$qq = $_GET['qq'] ?? '';

// 构建请求 payload（b50 需要额外传 b50=true）
if ($username !== '') {
    $payload = ['username' => $username, 'b50' => true];
} elseif ($qq !== '') {
    $payload = ['qq' => $qq, 'b50' => true];
} else {
    http_response_code(400);
    safeJsonOut(['status' => 'error', 'data' => '请提供 username 或 qq 参数']);
    exit;
}

// 调用查分器 API
$result = queryPlayerDataB50($payload);

if ($result['code'] === 400) {
    safeJsonOut(['status' => 'error', 'data' => '未找到此玩家，请确保此玩家的用户名和查分器中的用户名相同。<br><br>请确认您在 <a href="https://maimai.diving-fish.com/" target="_blank" style="color:#e94560;text-decoration:underline">https://maimai.diving-fish.com/</a> 注册并上传了您的成绩']);
    exit;
}
if ($result['code'] === 403) {
    safeJsonOut(['status' => 'error', 'data' => '该用户禁止了其他人获取数据。']);
    exit;
}

$data = $result['data'];

// 检查是否有成绩记录
$hasSdRecords = !empty($data['charts']['sd']);
$hasDxRecords = !empty($data['charts']['dx']);
if (!$hasSdRecords && !$hasDxRecords) {
    safeJsonOut(['status' => 'error', 'data' => '该用户暂无任何成绩记录。<br><br>请确认您在 <a href="https://maimai.diving-fish.com/" target="_blank" style="color:#e94560;text-decoration:underline">https://maimai.diving-fish.com/</a> 注册并上传了您的成绩']);
    exit;
}

// 构建成绩列表
$sdBest = buildBestListB50($data['charts']['sd'], 35);
$dxBest = buildBestListB50($data['charts']['dx'], 15);

// B50 自行计算评分（不依赖 API 返回的 rating）
$sdRating = 0;
foreach ($sdBest as $item) {
    $sdRating += computeRaB50($item['ds'], $item['achievement']);
}
$dxRating = 0;
foreach ($dxBest as $item) {
    $dxRating += computeRaB50($item['ds'], $item['achievement']);
}
$playerRating = $sdRating + $dxRating;

// 生成图片并转为 base64
$imageResult = generateBestImageB50(
    $sdBest,
    $dxBest,
    $data['nickname'],
    $data['plate'] ?? '',
    $sdRating,
    $dxRating,
    $playerRating
);

$base64Image = null;
if ($imageResult !== null) {
    $base64Image = base64_encode($imageResult);
}

safeJsonOut([
    'status' => 'ok',
    'data' => [
        'nickname' => $data['nickname'],
        'player_rating' => $playerRating,
        'sd_rating' => $sdRating,
        'dx_rating' => $dxRating,
        'sd_best' => $sdBest,
        'dx_best' => $dxBest,
        'image_base64' => $base64Image,
    ]
]);

/**
 * 调用查分器 API 获取玩家数据（B50 模式）
 */
function queryPlayerDataB50(array $payload): array
{
    $url = 'https://www.diving-fish.com/api/maimaidxprober/query/player';
    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => $url,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode === 400) {
        return ['code' => 400, 'data' => null];
    }
    if ($httpCode === 403) {
        return ['code' => 403, 'data' => null];
    }

    return ['code' => $httpCode, 'data' => json_decode($response, true)];
}

/**
 * 构建 B50 Best 列表（按 RA 排序，取前 N 个）
 * B50 使用自己的 RA 算法
 */
function buildBestListB50(array $charts, int $size): array
{
    $list = [];
    foreach ($charts as $c) {
        $ds = $c['ds'];
        $achievement = $c['achievements'];
        $ra = computeRaB50($ds, $achievement);

        $rateMap = ['d' => 0, 'c' => 1, 'b' => 2, 'bb' => 3, 'bbb' => 4, 'a' => 5, 'aa' => 6, 'aaa' => 7, 's' => 8, 'sp' => 9, 'ss' => 10, 'ssp' => 11, 'sss' => 12, 'sssp' => 13];
        $fcMap = ['', 'fc', 'fcp', 'ap', 'app'];

        $list[] = [
            'id' => findMusicIdByTitleB50($c['title']),
            'title' => $c['title'],
            'diff' => $c['level_index'],
            'ds' => $ds,
            'level' => $c['level'],
            'achievement' => $achievement,
            'ra' => $ra,
            'combo_id' => array_search($c['fc'] ?? '', $fcMap) ?: 0,
            'score_id' => $rateMap[$c['rate']] ?? 0,
            'type' => strtolower($c['type'] ?? 'sd'),
            // 新增字段
            'level_label' => $c['level_label'] ?? '',
            'dxScore' => (int)($c['dxScore'] ?? 0),
            'fc' => strtolower($c['fc'] ?? ''),
            'fs' => strtolower($c['fs'] ?? ''),
            'rate' => $c['rate'] ?? '',
        ];
    }

    usort($list, fn($a, $b) => $b['ra'] <=> $a['ra']);

    return array_slice($list, 0, $size);
}

function findMusicIdByTitleB50(string $title): string
{
    static $musicList = null;
    if ($musicList === null) {
        $musicList = MusicList::load();
    }
    $music = $musicList->byTitle($title);
    return $music ? $music->id : '00000';
}

/**
 * 计算 B50 版本的 DX Rating（对应 maimai_best_50.py 的 computeRa）
 * 注意：B50 的 Rating 基础系数与 B40 不同！
 */
function computeRaB50(float $ds, float $achievement): int
{
    $baseRa = 22.4;

    if ($achievement < 50) {
        $baseRa = 7.0;
    } elseif ($achievement < 60) {
        $baseRa = 8.0;
    } elseif ($achievement < 70) {
        $baseRa = 9.6;
    } elseif ($achievement < 75) {
        $baseRa = 11.2;
    } elseif ($achievement < 80) {
        $baseRa = 12.0;
    } elseif ($achievement < 90) {
        $baseRa = 13.6;
    } elseif ($achievement < 94) {
        $baseRa = 15.2;
    } elseif ($achievement < 97) {
        $baseRa = 16.8;
    } elseif ($achievement < 98) {
        $baseRa = 20.0;
    } elseif ($achievement < 99) {
        $baseRa = 20.3;
    } elseif ($achievement < 99.5) {
        $baseRa = 20.8;
    } elseif ($achievement < 100) {
        $baseRa = 21.1;
    } elseif ($achievement < 100.5) {
        $baseRa = 21.6;
    }

    return (int)floor($ds * (min(100.5, $achievement) / 100) * $baseRa);
}

/**
 * 生成 Best 50 成绩单图片（卡片式布局，每行5首）
 *
 * 布局：
 * ┌─────────────────────────────────────────────────────────────┐
 * │  名字                    八段          10000+2500=12500      │
 * ├──────┬──────┬──────┬──────┬──────┐
 * │ [封面]│ [封面]│ [封面]│ [封面]│ [封面]│
 * │ DX R:M│ SD Mst│ ...  │      │      │
 * │ 曲名..│ 曲名..│      │      │      │
 * │ 99.45%│ 98.76%│      │      │      │
 * │ R:125 │ R:80  │      │      │      │
 * ├──────┼──────┼──────┼──────┼──────┤
 * └─────────────────────────────────────────────────────────────┘
 * Generated by mcneko.com/tools/maimai/
 */
function generateBestImageB50(
    array $sdBest,
    array $dxBest,
    string $userName,
    string $plateRank,
    int $sdRating,
    int $dxRating,
    int $playerRating
): ?string {
    // ===== 字体 =====
    $fontDir = __DIR__ . '/../static/font';
    $fontPath = $fontDir . '/ChildFunSans.ttf';
    if (!file_exists($fontPath)) {
        $fontPath = $fontDir . '/975MaruSC-Bold-2.ttf';
    }
    if (!file_exists($fontPath)) {
        return null;
    }

    // ===== 布局常量 =====
    $colsPerRow = 5;
    $canvasW = 1240;
    $marginX = 16;
    $gapX = 10;
    $gapY = 10;
    $headerH = 72;
    $footerH = 40;

    // 卡片尺寸
    $cardW = (int)(($canvasW - $marginX * 2 - $gapX * ($colsPerRow - 1)) / $colsPerRow); // ~224
    $coverSize = 64;       // 封面图尺寸
    $cardPad = 8;          // 卡片内边距（缩小以容纳更多文字）
    $cardH = 120;          // 卡片高度增加，容纳更多信息

    // 合并所有成绩（SD在前，DX在后）
    $allSongs = array_merge($sdBest, $dxBest);
    $totalSongs = count($allSongs);
    if ($totalSongs === 0) return null;

    $rows = (int)ceil($totalSongs / $colsPerRow);
    $gridH = $rows * $cardH + ($rows - 1) * $gapY;
    $canvasH = $headerH + $gridH + 12 + $footerH;

    // ===== 创建画布 =====
    $img = imagecreatetruecolor($canvasW, $canvasH);

    // 深色渐变背景
    for ($y = 0; $y < $canvasH; $y++) {
        $r = (int)(18 + ($y / $canvasH) * 15);
        $g = (int)(12 + ($y / $canvasH) * 8);
        $b = (int)(38 + ($y / $canvasH) * 30);
        $color = imagecolorallocate($img, $r, $g, $b);
        imageline($img, 0, $y, $canvasW, $y, $color);
    }
    // 填充可能的空隙行
    for ($yy = 0; $yy < $canvasH; $yy++) {
        if (imagecolorat($img, 0, $yy) === 0) {
            $nearY = max(0, $yy - 1);
            imageline($img, 0, $yy, $canvasW, $yy, imagecolorat($img, 0, $nearY));
        }
    }

    // ===== 预定义颜色 =====
    $white       = imagecolorallocate($img, 255, 255, 255);
    $lightGray   = imagecolorallocate($img, 180, 180, 190);
    $darkGray    = imagecolorallocate($img, 100, 100, 115);
    $gold        = imagecolorallocate($img, 255, 210, 60);
    $accentRed   = imagecolorallocate($img, 233, 69, 96);

    // 难度底色
    $bgColors = [
        imagecolorallocate($img, 45, 160, 35),   // 0 绿 Basic
        imagecolorallocate($img, 200, 165, 0),    // 1 黄 Adv
        imagecolorallocate($img, 200, 55, 70),    // 2 红 Exp
        imagecolorallocate($img, 130, 45, 185),   // 3 紫 Master
        imagecolorallocate($img, 205, 188, 220),  // 4 白紫 Re:Master
    ];

    $diffLabels = ['Basic', 'Adv', 'Exp', 'Master', 'Re:Master'];
    $typeLabels = ['sd' => '标准', 'dx' => 'DX'];

    // 评分等级显示
    $rateLabels = [
        'd' => 'D', 'c' => 'C', 'b' => 'B', 'bb' => 'BB',
        'bbb' => 'BBB', 'a' => 'A', 'aa' => 'AA', 'aaa' => 'AAA',
        's' => 'S', 'sp' => 'S+', 'ss' => 'SS', 'ssp' => 'SS+',
        'sss' => 'SSS', 'sssp' => 'SSS+',
    ];
    // FC 显示映射
    $fcLabels = ['fc' => 'FC', 'fcp' => 'FC+', 'ap' => 'AP', 'app' => 'AP+'];
    // FS 显示映射
    $fsLabels = ['fs' => 'FS', 'fsp' => 'FS+', 'fsd' => 'FSD', 'fsdp' => 'FSD+', 'sync' => 'SYNC'];

    // 类型标签颜色
    $typeBgColors = [
        'sd' => imagecolorallocate($img, 30, 80, 180),   // 标准：蓝底
        'dx' => imagecolorallocate($img, 40, 40, 40),     // DX：黑底
    ];
    $typeTextColors = [
        'sd' => $white,                                    // 标准：白字
        'dx' => imagecolorallocate($img, 230, 60, 70),    // DX：红字
    ];

    // ===== 顶部标题栏 =====
    // 半透明深色背景条
    $headerBg = imagecolorallocatealpha($img, 0, 0, 0, 90);
    imagefilledrectangle($img, 0, 0, $canvasW, $headerH, $headerBg);

    // 名字（左）
    imagettftext($img, 26, 0, $marginX + 4, 46, $white, $fontPath, $userName);

    // Rating 计算（紧挨着名字右侧）
    $ratingText = "{$sdRating}+{$dxRating}={$playerRating}";
    $nameBox = imagettfbbox(26, 0, $fontPath, $userName);
    $nameW = $nameBox[2] - $nameBox[0];
    imagettftext($img, 18, 0, $marginX + 4 + $nameW + 16, 44, $lightGray, $fontPath, $ratingText);

    // 段位（右）
    imagettftext($img, 18, 0, $canvasW - 120, 44, $gold, $fontPath, $plateRank);

    // 分隔线
    $sepColor = imagecolorallocate($img, 55, 42, 75);
    imagefilledrectangle($img, $marginX, $headerH - 3, $canvasW - $marginX, $headerH, $sepColor);

    // ===== 预加载封面图 =====
    $coverUrlTemplate = $config['cover_url_template'] ?? 'https://www.diving-fish.com/covers/%s.png';
    $covers = [];
    foreach ($allSongs as $idx => $song) {
        $covers[$idx] = loadCoverImage($coverUrlTemplate, $song['id']);
    }

    // ===== 绘制卡片网格 =====
    $gridStartY = $headerH + 12;
    $sdCount = count($sdBest); // B50: SD=35, DX=15

    // B35/B15 分隔线位置
    $separatorRow = (int)ceil($sdCount / $colsPerRow); // SD 最后一行的下一行开始是 DX

    for ($i = 0; $i < $totalSongs; $i++) {
        // ===== B35/B15 区域分隔 =====
        if ($i === $sdCount && $sdCount > 0 && $sdCount < $totalSongs) {
            $sepLineY = $gridStartY + $separatorRow * ($cardH + $gapY) - $gapY / 2;
            imagefilledrectangle($img, $marginX, $sepLineY - 1, $canvasW - $marginX, $sepLineY + 1, $gold);

            // 分隔标签 "Best 15"
            $labelText = 'Best ' . (count($dxBest));
            $labelBox = imagettfbbox(12, 0, $fontPath, $labelText);
            $labelW = $labelBox[2] - $labelBox[0];
            $labelX = ($canvasW - $labelW) / 2;

            // 标签背景
            imagefilledrectangle($img, $labelX - 8, $sepLineY - 12, $labelX + $labelW + 8, $sepLineY + 6,
                imagecolorallocate($img, 40, 40, 45));
            imagerectangle($img, $labelX - 8, $sepLineY - 12, $labelX + $labelW + 8, $sepLineY + 6, $gold);
            imagettftext($img, 12, 0, $labelX, $sepLineY + 3, $gold, $fontPath, $labelText);

            // 调整后续卡片起始位置
            $gridStartY = $sepLineY + 14;
        }

        $row = (int)floor(($i >= $sdCount && $sdCount > 0 ? $i : $i) / $colsPerRow);
        if ($i >= $sdCount && $sdCount > 0) {
            $row = (int)(($i - $sdCount) / $colsPerRow);
        } else {
            $row = (int)($i / $colsPerRow);
        }
        $col = $i % $colsPerRow;

        $cx = $marginX + $col * ($cardW + $gapX);
        $cy = $gridStartY + $row * ($cardH + $gapY);

        $song = $allSongs[$i];
        $diffIdx = min(max(0, (int)$song['diff']), 4);
        $bgColor = $bgColors[$diffIdx];

        // --- 卡片背景（圆角矩形） ---
        drawRoundRect($img, $cx, $cy, $cx + $cardW, $cy + $cardH, 6, $bgColor);

        // --- 白色边框 ---
        imagerectangle($img, $cx, $cy, $cx + $cardW, $cy + $cardH, $white);

        // --- 封面图 ---
        $coverImg = $covers[$i] ?? null;
        if ($coverImg !== null) {
            $coverX = $cx + $cardPad - 2;
            $coverY = $cy + $cardPad - 2;
            imagecopyresampled($img, $coverImg, $coverX, $coverY, 0, 0, $coverSize, $coverSize,
                imagesx($coverImg), imagesy($coverImg));
            imagedestroy($coverImg);
        } else {
            // 无封面时画占位方块
            $placeholder = imagecolorallocatealpha($img, 80, 80, 95, 60);
            imagefilledrectangle($img, $cx + $cardPad, $cy + $cardPad,
                $cx + $cardPad + $coverSize, $cy + $cardPad + $coverSize, $placeholder);
        }

        // --- 文字区域 ---
        $textX = $cx + $cardPad + $coverSize + 6;
        $textTop = $cy + $cardPad + 1;
        // 文字区域右边界（留出padding）
        $textRight = $cx + $cardW - $cardPad;

        // 第1行：类型标签（带背景色）+ 难度（更小字号）
        $songType = $song['type'] ?? 'sd';
        $typeLabel = $typeLabels[$songType] ?? '标准';
        $typeBgColor = $typeBgColors[$songType] ?? $typeBgColors['sd'];
        $typeTextColor = $typeTextColors[$songType] ?? $white;

        // 优先使用 API 返回的 level_label，否则用本地映射
        $diffStr = $song['level_label'] ?? ($diffLabels[$diffIdx] ?? '???');

        // 绘制类型标签背景
        $typeBox = imagettfbbox(10, 0, $fontPath, $typeLabel);
        $typeW = $typeBox[2] - $typeBox[0];
        $typeH = $typeBox[1] - $typeBox[7];
        $typeLabelX = $textX;
        $typeLabelY = $textTop + 4;

        imagefilledrectangle($img, $typeLabelX - 3, $typeLabelY - $typeH + 3,
            $typeLabelX + $typeW + 5, $typeLabelY + 5, $typeBgColor);
        imagerectangle($img, $typeLabelX - 3, $typeLabelY - $typeH + 3,
            $typeLabelX + $typeW + 5, $typeLabelY + 5, $white);
        imagettftext($img, 10, 0, $typeLabelX, $typeLabelY + 3, $typeTextColor, $fontPath, $typeLabel);

        // 难度标签（紧跟在类型后面，字号更小）
        imagettftext($img, 9, 0, $typeLabelX + $typeW + 9, $textTop + 12, $lightGray, $fontPath, $diffStr);

        // 第2行：乐曲名（截断） + 评分等级（右侧，安全对齐）
        $title = $song['title'] ?? '';
        $rateKey = strtolower($song['rate'] ?? '');
        $rateText = $rateLabels[$rateKey] ?? strtoupper($song['rate'] ?? '');
        if ($rateText) {
            $rateBox = imagettfbbox(10, 0, $fontPath, $rateText);
            $rateW = $rateBox[2] - $rateBox[0];
            $titleMaxW = ($textRight - $textX) - $rateW - 8;
            imagettftext($img, 10, 0, $textRight - $rateW, $textTop + 26, $gold, $fontPath, $rateText);
        } else {
            $titleMaxW = $textRight - $textX;
        }
        $truncatedTitle = truncateText($img, $fontPath, 10, $title, max(20, $titleMaxW));
        imagettftext($img, 10, 0, $textX, $textTop + 26, $white, $fontPath, $truncatedTitle);

        // 第3行：达成率
        $achieveText = sprintf("%.4f%%", $song['achievement']);
        imagettftext($img, 10, 0, $textX, $textTop + 42, $white, $fontPath, $achieveText);

        // 第4行：DX 分数
        $dxScoreVal = (int)($song['dxScore'] ?? 0);
        if ($dxScoreVal > 0) {
            imagettftext($img, 9, 0, $textX, $textTop + 57, $accentRed, $fontPath, "DX分数: {$dxScoreVal}");
        }

        // 第5行：FC / FS 信息（FS 紧跟 FC 右侧）
        $fcKey = strtolower($song['fc'] ?? '');
        $fsKey = strtolower($song['fs'] ?? '');
        $fcText = $fcLabels[$fcKey] ?? '';
        $fsText = $fsLabels[$fsKey] ?? '';
        if ($fcText || $fsText) {
            $fcFsY = $textTop + 72;
            if ($fcText) {
                imagettftext($img, 9, 0, $textX, $fcFsY, $gold, $fontPath, $fcText);
            }
            if ($fsText) {
                // FS 紧跟在 FC 右侧
                if ($fcText) {
                    $fcBox = imagettfbbox(9, 0, $fontPath, $fcText);
                    $fcW = $fcBox[2] - $fcBox[0];
                    imagettftext($img, 9, 0, $textX + $fcW + 10, $fcFsY, imagecolorallocate($img, 100, 200, 255), $fontPath, $fsText);
                } else {
                    imagettftext($img, 9, 0, $textX, $fcFsY, imagecolorallocate($img, 100, 200, 255), $fontPath, $fsText);
                }
            }
        }

        // 右下角：Rating（安全右对齐）
        $raText = "Rating：" . ((int)$song['ra']);
        $raBox = imagettfbbox(9, 0, $fontPath, $raText);
        $raW = $raBox[2] - $raBox[0];
        imagettftext($img, 9, 0, $textRight - $raW, $cy + $cardH - 7,
            $gold, $fontPath, $raText);
    }

    // ===== 底部信息 =====
    $footerY = $canvasH - $footerH + 24;
    imagefilledrectangle($img, $marginX, $footerY - 14, $canvasW - $marginX, $footerY - 12, $sepColor);
    imagettftext($img, 10, 0, $marginX + 4, $footerY + 4, $darkGray, $fontPath,
        "Generated by mcneko.com/tools/maimai/");

    // 输出
    ob_start();
    imagepng($img);
    $imgData = ob_get_clean();
    imagedestroy($img);

    return $imgData;
}

/**
 * 从 URL 加载封面图片（带本地文件系统缓存）
 *
 * 缓存规则：
 * - 缓存目录：/cache/cover-image/
 * - 文件名：{歌曲ID}.png
 * - 有效期：1 年（31536000 秒）
 * - 未缓存或已过期时重新下载
 */
function loadCoverImage(string $urlTemplate, string $musicId): ?\GdImage
{
    // ===== 缓存目录设置 =====
    $cacheDir = __DIR__ . '/../cache/cover-image';
    $cacheFile = $cacheDir . '/' . $musicId . '.png';
    $cacheExpiry = 31536000; // 1 年（秒）

    // 确保缓存目录存在
    if (!is_dir($cacheDir)) {
        @mkdir($cacheDir, 0755, true);
    }

    // ===== 检查本地缓存 =====
    if (file_exists($cacheFile)) {
        $fileTime = filemtime($cacheFile);
        $now = time();

        // 缓存未过期，直接从本地读取
        if (($now - $fileTime) < $cacheExpiry) {
            $img = @imagecreatefrompng($cacheFile);
            if ($img !== false) {
                return cloneImage($img);
            }
        }

        // 缓存已过期，删除旧文件
        @unlink($cacheFile);
    }

    // ===== 从网络下载（带重试机制） =====
    $url = sprintf($urlTemplate, $musicId);
    $maxRetries = 3;
    $timeout = 12;

    for ($attempt = 1; $attempt <= $maxRetries; $attempt++) {
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 3,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ]);
        $data = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_errno($ch);
        curl_close($ch);

        // 成功获取数据
        if ($curlErr === 0 && $httpCode === 200 && !empty($data)) {
            $tmpImg = @imagecreatefromstring($data);
            if ($tmpImg !== false) {
                // 保存到本地缓存
                @file_put_contents($cacheFile, $data);
                return cloneImage($tmpImg);
            }
        }

        // 最后一次尝试不再等待
        if ($attempt < $maxRetries) {
            usleep(300000); // 等待 300ms 后重试
        }
    }

    // 所有尝试都失败
    return null;
}

/**
 * 克隆 GD 图片资源
 */
function cloneImage(?\GdImage $src): ?\GdImage
{
    if ($src === null) return null;
    $w = imagesx($src);
    $h = imagesy($src);
    $new = imagecreatetruecolor($w, $h);
    imagealphablending($new, false);
    imagesavealpha($new, true);
    imagecopy($new, $src, 0, 0, 0, 0, $w, $h);
    return $new;
}

/**
 * 截断文字到指定宽度（超出部分替换为省略号）
 */
function truncateText(\GdImage $img, string $font, float $size, string $text, int $maxWidth): string
{
    if (empty($text)) return '';

    // 测试完整文字
    $box = imagettfbbox($size, 0, $font, $text);
    $textW = $box[2] - $box[0];
    if ($textW <= $maxWidth) return $text;

    // 二分查找最大可显示长度
    $ellipsis = '...';
    $ellipsisBox = imagettfbbox($size, 0, $font, $ellipsis);
    $ellipsisW = $ellipsisBox[2] - $ellipsisBox[0];
    $availableW = $maxWidth - $ellipsisW;

    if ($availableW <= 0) return $ellipsis;

    $lo = 0;
    $hi = mb_strlen($text);
    while ($lo < $hi) {
        $mid = (int)(($lo + $hi + 1) / 2);
        $test = mb_substr($text, 0, $mid);
        $testBox = imagettfbbox($size, 0, $font, $test);
        $testW = $testBox[2] - $testBox[0];
        if ($testW <= $availableW) {
            $lo = $mid;
        } else {
            $hi = $mid - 1;
        }
    }

    return mb_substr($text, 0, $lo) . $ellipsis;
}

/**
 * 绘制圆角矩形填充
 */
function drawRoundRect(\GdImage $img, int $x1, int $y1, int $x2, int $y2, int $radius, int $color): void
{
    $w = $x2 - $x1;
    $h = $y2 - $y1;
    $radius = min($radius, (int)($w / 2), (int)($h / 2));

    imagefilledrectangle($img, $x1 + $radius, $y1, $x2 - $radius, $y2, $color);
    imagefilledrectangle($img, $x1, $y1 + $radius, $x2, $y2 - $radius, $color);

    imagefilledarc($img, $x1 + $radius, $y1 + $radius, $radius * 2, $radius * 2, 180, 270, $color, IMG_ARC_PIE);
    imagefilledarc($img, $x2 - $radius, $y1 + $radius, $radius * 2, $radius * 2, 270, 360, $color, IMG_ARC_PIE);
    imagefilledarc($img, $x1 + $radius, $y2 - $radius, $radius * 2, $radius * 2, 90, 180, $color, IMG_ARC_PIE);
    imagefilledarc($img, $x2 - $radius, $y2 - $radius, $radius * 2, $radius * 2, 0, 90, $color, IMG_ARC_PIE);
}
