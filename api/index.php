<?php
/**
 * API 路由分发器
 *
 * 所有功能通过 GET 参数 action 分发到对应的 PHP 文件。
 */

// ========== 输出缓冲 & 错误抑制（必须在最顶层）==========
ob_start();
ini_set('display_errors', '0');
error_reporting(E_ALL);

header('Content-Type: application/json; charset=utf-8');

/**
 * 安全输出 JSON（清空缓冲区中的所有内容后输出干净 JSON）
 */
function safeJsonOut($data) {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
}

$action = $_GET['action'] ?? '';
$validActions = [
    'random',
    'search',
    'query',
    'inner_level',
    'fortune',
    'score_line',
    'b40',
    'b50',
    'query_player_raw',
    'cover',
    'turnstile_config',
];

if ($action === '') {
    safeJsonOut([
        'status' => 'ok',
        'message' => '舞萌DX 助手 Web API',
        'commands' => [
            ['action' => 'random',     'description' => '随机一首歌（支持 type/diff/level 参数筛选）'],
            ['action' => 'search',     'description' => '查歌（参数 keyword=乐曲标题关键词）'],
            ['action' => 'query',      'description' => '查询乐曲/谱面信息（参数 id=歌曲编号[&diff=绿黄红紫白]）'],
            ['action' => 'inner_level','description' => '定数查歌（参数 ds=定数 或 ds_min+ds_max）'],
            ['action' => 'fortune',    'description' => '今日舞萌运势（参数 qq=QQ号）'],
            ['action' => 'score_line', 'description' => '分数线计算（参数 chart=难度id&line=分数线，help=1 显示帮助）'],
            ['action' => 'b40',        'description' => 'Best 40 成绩单（参数 username=玩家名 或 qq=QQ号）'],
            ['action' => 'b50',        'description' => 'Best 50 成绩单（参数 username=玩家名 或 qq=QQ号）'],
        ],
    ]);
    exit;
}

if (!in_array($action, $validActions)) {
    http_response_code(400);
    safeJsonOut([
        'status' => 'error',
        'message' => '未知的 action',
        'valid_actions' => $validActions,
    ]);
    exit;
}

// Turnstile 前端配置
if ($action === 'turnstile_config') {
    $_secrets_file = __DIR__ . '/config.secrets.php';
    $_secrets = file_exists($_secrets_file) ? require $_secrets_file : [];
    safeJsonOut([
        'status' => 'ok',
        'site_key' => $_secrets['turnstile_site_key'] ?? '',
    ]);
    exit;
}

// 路由分发：同目录下的功能文件
$targetFile = __DIR__ . '/' . $action . '.php';
if (!file_exists($targetFile)) {
    http_response_code(500);
    safeJsonOut([
        'status' => 'error',
        'message' => "功能模块 {$action} 暂未实现",
    ]);
    exit;
}

require_once $targetFile;
