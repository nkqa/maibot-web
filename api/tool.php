<?php
/**
 * 工具函数
 */

// 从密钥配置文件加载 Turnstile 密钥（config.secrets.php 已被 gitignore）
$_secrets_file = __DIR__ . '/config.secrets.php';
$_secrets = file_exists($_secrets_file) ? require $_secrets_file : [];
define('TURNSTILE_SECRET', $_secrets['turnstile_secret_key'] ?? '');

/**
 * 验证 Cloudflare Turnstile token
 * @param string $token 前端提交的 turnstile_token
 * @return bool 验证是否通过
 */
function verify_turnstile(string $token): bool
{
    if (empty($token)) return false;

    $url = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => $url,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'secret' => TURNSTILE_SECRET,
            'response' => $token,
            'remoteip' => $_SERVER['REMOTE_ADDR'] ?? '',
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $response = curl_exec($ch);
    curl_close($ch);

    if ($response === false) return false;

    $result = json_decode($response, true);
    return ($result['success'] ?? false) === true;
}

// ========== reCAPTCHA（已停用）==========
/*
const RECAPTCHA_SECRET = '6LequxUtAAAAAFd7WZu1yoTPYZlvUfbyYtpQaGaz';

function verify_recaptcha(string $token): bool
{
    if (empty($token)) return false;

    $url = 'https://www.recaptcha.net/recaptcha/api/siteverify';
    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => $url,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'secret' => RECAPTCHA_SECRET,
            'response' => $token,
            'remoteip' => $_SERVER['REMOTE_ADDR'] ?? '',
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $response = curl_exec($ch);
    curl_close($ch);

    if ($response === false) return false;

    $result = json_decode($response, true);
    return ($result['success'] ?? false) === true;
}
*/

/**
 * 计算用户今日舞萌运势的哈希值
 * 对应 Python 版本的 tool.hash()
 */
function maimai_hash(int $qq): int
{
    $days = (int)date('d') + 31 * (int)date('m') + 77;
    return ($days * $qq) >> 8;
}

/**
 * 获取封面图的 5 位 ID
 * 对应 Python 版本的 get_cover_len5_id()
 */
function get_cover_len5_id(string $mid): string
{
    $mid = (int)$mid;
    if ($mid > 10000 && $mid <= 11000) {
        $mid -= 10000;
    }
    return sprintf('%05d', $mid);
}

/**
 * 将文本转为图片（使用 GD 库）
 * 对应 Python 版本的 text_to_image() + image_to_base64()
 */
function text_to_image_base64(string $text): string
{
    // 自定义字体（优先使用 ChildFunSans，回退到 975MaruSC）
    $fontDir = __DIR__ . '/../static/font';
    $fontPath = $fontDir . '/ChildFunSans.ttf';
    if (!file_exists($fontPath)) {
        $fontPath = $fontDir . '/975MaruSC-Bold-2.ttf';
    }
    if (!file_exists($fontPath)) {
        // 最终回退到系统字体
        $fontPath = 'C:/Windows/Fonts/msyh.ttc';
    }
    $fontSize = 18;
    $padding = 10;
    $margin = 4;

    $lines = explode("\n", $text);
    $maxWidth = 0;

    // 计算最大宽度
    foreach ($lines as $line) {
        $bbox = imagettfbbox($fontSize, 0, $fontPath, $line);
        $w = $bbox[2] - $bbox[0];
        $maxWidth = max($maxWidth, $w);
    }

    $lineHeight = $fontSize + 6;
    $width = $maxWidth + $padding * 2;
    $height = $lineHeight * count($lines) + $margin * (count($lines) - 1) + $padding * 2;

    $img = imagecreatetruecolor($width, $height);
    $bgColor = imagecolorallocate($img, 255, 255, 255);
    $textColor = imagecolorallocate($img, 0, 0, 0);

    imagefill($img, 0, 0, $bgColor);

    foreach ($lines as $i => $line) {
        imagettftext($img, $fontSize, 0, $padding, $padding + ($i + 1) * $lineHeight, $textColor, $fontPath, $line);
    }

    ob_start();
    imagepng($img);
    $imageData = ob_get_clean();
    imagedestroy($img);

    return base64_encode($imageData);
}
