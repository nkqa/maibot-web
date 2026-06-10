<?php
/**
 * 乐曲封面图代理（解决跨域 CORS 问题 + 本地文件缓存）
 *
 * 用法：
 *   ?action=cover&id=歌曲编号（如 799 → 00799.png）
 *   ?action=cover&file=00799.png
 *
 * 逻辑：
 *   1. 先检查本地缓存 /cache/cover-image/{filename} 是否存在
 *   2. 存在 → 直接读取返回（加 CORS 头）
 *   3. 不存在 → 从远程获取，写入缓存后返回
 */

$id = trim($_GET['id'] ?? '');
$file = trim($_GET['file'] ?? '');

// 构建文件名：5位数字补零，后缀 .png
if ($file !== '') {
    $filename = $file;
} elseif ($id !== '') {
    $filename = str_pad($id, 5, '0', STR_PAD_LEFT) . '.png';
} else {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'error', 'message' => '缺少 id 或 file 参数'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ====== 缓存目录设置 ======
$cacheDir = __DIR__ . '/../cache/cover-image';
$cachePath = $cacheDir . '/' . $filename;

// 确保缓存目录存在
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0755, true);
}

// ====== 第1步：检查本地缓存 ======
if (file_exists($cachePath) && is_readable($cachePath)) {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET');
    header('Cache-Control: public, max-age=86400'); // 浏览器端缓存1天
    // 根据扩展名判断 Content-Type
    $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    if ($ext === 'png') {
        header('Content-Type: image/png');
    } elseif ($ext === 'jpg' || $ext === 'jpeg') {
        header('Content-Type: image/jpeg');
    } else {
        header('Content-Type: image/png');
    }
    readfile($cachePath);
    exit;
}

// ====== 第2步：远程获取 + 写入缓存 ======
$remoteUrl = 'https://www.diving-fish.com/covers/' . $filename;

$ch = curl_init();
curl_setopt_array($ch, [
    CURLOPT_URL => $remoteUrl,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_MAXREDIRS => 3,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_USERAGENT => 'MaimaiDX-Bot/1.0 (Cover Proxy)',
]);
$imageData = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
curl_close($ch);

// 远程获取失败 → 返回占位图
if ($httpCode !== 200 || !$imageData) {
    http_response_code(404);
    header('Content-Type: image/png');
    echo base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==');
    exit;
}

// 写入缓存文件
@file_put_contents($cachePath, $imageData);

// 设置响应头并输出
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET');
header('Cache-Control: public, max-age=86400');
header('Content-Type: ' . $contentType);
echo $imageData;
