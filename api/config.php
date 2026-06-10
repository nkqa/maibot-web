<?php
/**
 * 配置文件
 */

return [
    // 舞萌乐曲数据 API
    'music_api' => 'https://www.diving-fish.com/api/maimaidxprober/music_data',

    // 查分器 API (用于 Best 40/50)
    'probe_api' => 'https://www.diving-fish.com/api/maimaidxprober/query/player',

    // 封面图地址模板
    'cover_url_template' => 'https://www.diving-fish.com/covers/%s.png',

    // 乐曲数据缓存路径（相对于本文件目录，cache 文件夹保持在 web/ 下）
    'cache_path' => __DIR__ . '/../cache/music_data.json',

    // 缓存时间（秒），默认 24 小时
    'cache_ttl' => 86400,
];
