# 舞萌DX 助手 (PHP Edition)

基于 Diving-Fish 查分器 API 的舞萌DX 网页工具，前端纯静态 + PHP 后端架构，无需数据库即可运行。

## 功能

- **随机歌曲** — 按类型/难度/等级筛选后随机抽取乐曲（浏览器端本地运行，无需请求后端）
- **单曲查询** — 输入关键词或歌曲ID查询曲目详情
- **定数查询** — 查询指定难度的定数与分数线
- **运势** — 每日舞萌人品值、宜忌事项与推荐曲目
- **分数线** — 根据难度和目标达成率计算所需音符数
- **Best 成绩单** — 双模式生成：
  - 服务端生成：PNG 图片（需要 Cloudflare Turnstile 验证）
  - 浏览器生成：HTML 卡片 + 支持导出为 PNG 图片下载

## 环境要求

- PHP >= 7.4
- PHP 扩展：`curl`, `json`, `gd`, `mbstring`
- Web 服务器：Nginx / Apache / PHP 内置服务器均可
- 无需数据库

## 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/nkqa/maibot-web.git
cd maibot-web
```

### 2. 下载乐曲数据

从 Diving-Fish 公开 API 获取全量乐曲数据并保存到 `cache/` 目录：

```bash
mkdir -p cache
curl -o cache/music_data.json "https://www.diving-fish.com/api/maimaidxprober/music_data"
```

或直接在浏览器访问该链接，将返回的 JSON 内容保存为 `cache/music_data.json`。

### 3. 配置 Cloudflare Turnstile（服务端生成模式必需）

> 如果只使用「浏览器生成」模式，可跳过此步骤。

#### 3.1 注册 Cloudflare Turnstile

1. 访问 [Cloudflare Dashboard](https://dash.cloudflare.com/) → Turnstile → 创建站点
2. 选择 **Managed** 模式（免费版）
3. 填写域名（如 `your-domain.com`），获取 **Site Key** 和 **Secret Key**

#### 3.2 配置密钥

密钥**不写入代码中**，而是放在独立配置文件里（已被 `.gitignore` 忽略，不会提交到 Git）：

```bash
# 复制模板文件
cp api/config.secrets.example.php api/config.secrets.php

# 编辑填入真实密钥
```

编辑 `api/config.secrets.php`：

```php
<?php
return [
    'turnstile_site_key'  => '你的Site_Key',
    'turnstile_secret_key' => '你的Secret_Key',
];
```

**安全机制说明：**

| 文件 | 是否提交 Git | 用途 |
|------|-------------|------|
| `config.secrets.example.php` | 是（占位符） | 模板文件 |
| `config.secrets.php` | 否（`.gitignore` 忽略） | 存放真实密钥 |
| `tool.php` / `app.js` | 是（无密钥） | 运行时从 config.secrets.php 读取 |

- **服务端**：`tool.php` 启动时加载 `config.secrets.php` 获取 Secret Key
- **前端**：`app.js` 通过 API `?action=turnstile_config` 动态获取 Site Key
- **直接 `git push` 即可**，无需每次手动隐藏密钥 ✅

#### 3.3 验证域名

- Turnstile 会自动验证请求来源域名是否与注册时填写的域名匹配
- 本地开发时可在 Turnstile 控制台添加 `localhost` 或 `127.0.0.1` 作为测试域名

### 4. 启动服务

**方式一：PHP 内置服务器（开发测试）**

```bash
php -S 0.0.0.0:8080 -t .
```

然后访问 `http://localhost:8080`

**方式二：Nginx（生产环境）**

```nginx
server {
    listen 80;
    server_name your-domain.com;
    root /path/to/maibot-web;
    index index.php;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        fastcgi_pass unix:/run/php/php-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        include fastcgi_params;
    }

    location /cache/ {
        expires 7d;
        add_header Cache-Control "public, immutable";
    }
}
```

**方式三：Apache（生产环境）**

确保启用了 `mod_rewrite`，创建 `.htaccess`：

```apache
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteRule ^(.*)$ index.php [QSA,L]
</IfModule>
```

## 目录结构

```
.
├── index.html              # 主页面
├── agreement.html          # 用户协议 & 隐私政策
├── index.php               # API 路由入口
├── .gitignore              # Git 忽略规则
├── README.md               # 本文件
├── api/
│   ├── config.php          # API 配置
│   ├── config.secrets.example.php  # 密钥模板
│   ├── tool.php            # 工具函数
│   ├── search.php          # 单曲搜索
│   ├── query.php           # 单曲成绩查询
│   ├── inner_level.php     # 定数查询
│   ├── score_line.php      # 分数线计算
│   ├── fortune.php         # 运势生成
│   ├── b50.php             # Best 50 PNG 生成
│   ├── b40.php             # Best 40 PNG 生成
│   └── cover.php           # 封面图代理
├── static/
│   ├── css/style.css       # 页面样式
│   ├── font/               # 字体文件
│   └── js/app.js           # 前端逻辑
└── cache/                  # 缓存目录（Git 忽略）
    ├── music_data.json     # 全量乐曲数据
    └── cover-image/        # 封面图本地缓存
```

## 外部依赖（CDN）

| 用途 | 来源 |
|------|------|
| 人机验证 | [Cloudflare Turnstile](https://challenges.cloudflare.com/) |
| 截图导出 | [html2canvas](https://html2canvas.hertzen.com/) |
| 字体 | [nkqa/lang-font](https://cdn.jsdmirror.com/gh/nkqa/static) |
| 曲目封面 | [nkqa/maimai-cover-images](https://cdn.jsdmirror.com/gh/nkqa/maimai-cover-images) |

## 数据源

- **乐曲数据**：[Diving-Fish 查分器 API](https://maimai.diving-fish.com/manual/docs/developer/zh-api-document/)
- **玩家成绩**：[query/player](https://maimai.diving-fish.com/manual/docs/developer/zh-api-document/)
- **封面图片**：CDN 直连（无需中转）

## 注意事项

1. **乐曲数据更新**：当舞萌DX版本更新新增曲目时，需要重新从 API 下载最新的 `music_data.json`
2. **Turnstile 额度**：免费版每月有请求数限制，如超出可考虑完全使用「浏览器生成」模式
3. **封面图 CDN**：当前使用第三方 CDN 托管封面图，如需自建可修改 `app.js` 中的封面 URL 前缀
4. **缓存清理**：`cache/cover-image/` 目录下的封面图缓存会持续增长，可定期清理或配合 cron 清理过期文件

## License

本项目仅供学习交流使用。舞萌DX (maimai DX) 为 SEGA / 世嘉娱乐的注册商标。
