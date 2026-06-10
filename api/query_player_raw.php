<?php
/**
 * 查询玩家原始数据（供浏览器端渲染使用）
 *
 * 与 b50.php / b40.php 的区别：
 * - 不需要 Turnstile 验证
 * - 不生成 PNG 图片
 * - 直接返回查分器 API 的原始 JSON 数据
 *
 * 用法：
 *   ?action=query_player_raw&username=玩家用户名
 *   ?action=query_player_raw&username=玩家用户名&b50=true    (B50 模式)
 */

header('Content-Type: application/json; charset=utf-8');

$username = trim($_GET['username'] ?? '');
$qq = $_GET['qq'] ?? '';
$b50 = isset($_GET['b50']) && $_GET['b50'];

if ($username === '' && $qq === '') {
    echo json_encode(['status' => 'error', 'data' => '请提供 username 或 qq 参数'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 构建请求 payload
$payload = [];
if ($username !== '') {
    $payload['username'] = $username;
} else {
    $payload['qq'] = $qq;
}
if ($b50) {
    $payload['b50'] = true;
}

// 调用查分器 API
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
    echo json_encode([
        'status' => 'error',
        'data' => '未找到此玩家，请确保此玩家的用户名和查分器中的用户名相同。<br><br>请确认您在 <a href="https://maimai.diving-fish.com/" target="_blank" style="color:#e94560;text-decoration:underline">https://maimai.diving-fish.com/</a> 注册并上传了您的成绩'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}
if ($httpCode === 403) {
    echo json_encode(['status' => 'error', 'data' => '该用户禁止了其他人获取数据。'], JSON_UNESCAPED_UNICODE);
    exit;
}

$data = json_decode($response, true);
if (!$data) {
    echo json_encode(['status' => 'error', 'data' => '查询失败，请稍后重试'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 直接返回原始数据（包含 charts.sd / charts.dx / nickname / plate 等）
echo json_encode(['status' => 'ok', 'data' => $data], JSON_UNESCAPED_UNICODE);
