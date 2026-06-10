<?php
/**
 * 密钥配置文件（包含敏感信息，已加入 .gitignore，不会提交到 Git）
 *
 * 部署时将此文件中的占位符替换为真实值
 * 或复制 config.secrets.example.php 为 config.secrets.php 后修改
 */

return [
    // Cloudflare Turnstile
    'turnstile_site_key'  => 'YOUR_SITE_KEY_HERE',
    'turnstile_secret_key' => 'YOUR_SECRET_KEY_HERE',
];
