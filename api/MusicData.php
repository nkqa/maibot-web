<?php
/**
 * 舞萌乐曲数据模型
 * 对应 Python 版本的 maimaidx_music.php
 *
 * 从 diving-fish API 获取并缓存乐曲数据，提供过滤和查询功能。
 */

require_once __DIR__ . '/config.php';

class Chart
{
    public array $notes;
    public string $charter;

    public function __construct(array $data)
    {
        $this->notes = $data['notes'];
        $this->charter = $data['charter'] ?? '';
    }

    public function tap(): int { return $this->notes[0]; }
    public function hold(): int { return $this->notes[1]; }
    public function slide(): int { return $this->notes[2]; }
    public function touch(): int { return count($this->notes) === 5 ? $this->notes[3] : 0; }
    public function brk(): int { return $this->notes[count($this->notes) - 1]; }
}


class Music
{
    public string $id;
    public string $title;
    /** @var float[] */
    public array $ds;
    /** @var string[] */
    public array $level;
    public string $genre;
    public string $type;
    public float $bpm;
    public string $version;
    /** @var Chart[] */
    public array $charts;
    public string $release_date;
    public string $artist;
    /** @var int[] 匹配到的难度索引 */
    public array $diff = [];

    public function __construct(array $data)
    {
        $this->id = (string)$data['id'];
        $this->title = $data['title'];
        $this->ds = $data['ds'];
        $this->level = $data['level'];
        $this->genre = $data['basic_info']['genre'] ?? '';
        $this->type = $data['type'] ?? '';
        $this->bpm = (float)($data['basic_info']['bpm'] ?? 0);
        $this->version = $data['basic_info']['from'] ?? '';
        $this->release_date = $data['basic_info']['release_date'] ?? '';
        $this->artist = $data['basic_info']['artist'] ?? '';

        $this->charts = [];
        foreach ($data['charts'] as $chart) {
            $this->charts[] = new Chart($chart);
        }
    }
}


class MusicList implements Countable, IteratorAggregate
{
    /** @var Music[] */
    private array $list = [];

    /**
     * 从 API 获取数据（带缓存）
     */
    public static function load(): self
    {
        $config = require __DIR__ . '/config.php';
        $cachePath = $config['cache_path'];
        $ttl = $config['cache_ttl'];

        // 检查缓存是否有效
        $useCache = false;
        if (file_exists($cachePath)) {
            $age = time() - filemtime($cachePath);
            if ($age < $ttl) {
                $useCache = true;
            }
        }

        if ($useCache) {
            $json = file_get_contents($cachePath);
        } else {
            $json = @file_get_contents($config['music_api']);
            if ($json === false) {
                throw new RuntimeException('无法获取乐曲数据：API 请求失败');
            }
            // 写入缓存
            $dir = dirname($cachePath);
            if (!is_dir($dir)) {
                mkdir($dir, 0755, true);
            }
            file_put_contents($cachePath, $json);
        }

        $data = json_decode($json, true);
        if (!$data) {
            throw new RuntimeException('乐曲数据解析失败');
        }

        $instance = new self();
        foreach ($data as $item) {
            $instance->list[] = new Music($item);
        }

        return $instance;
    }

    public function byId(string $id): ?Music
    {
        foreach ($this->list as $music) {
            if ($music->id === $id) {
                return $music;
            }
        }
        return null;
    }

    public function byTitle(string $title): ?Music
    {
        foreach ($this->list as $music) {
            if ($music->title === $title) {
                return $music;
            }
        }
        return null;
    }

    public function random(): Music
    {
        return $this->list[array_rand($this->list)];
    }

    public function count(): int
    {
        return count($this->list);
    }

    public function getIterator(): ArrayIterator
    {
        return new ArrayIterator($this->list);
    }

    /**
     * 过滤乐曲列表
     *
     * @param string|string[]|null      $level       难度等级筛选（如 "13+", ["13+", "14"]）
     * @param float|float[]|null        $ds          定数筛选（如 13.5, [13.0, 14.0]）
     * @param string|null               $title_search 标题模糊搜索
     * @param string|string[]|null      $genre       曲风筛选
     * @param float|float[]|null        $bpm         BPM 筛选
     * @param string|string[]|null      $type        类型筛选（SD/DX）
     * @param int[]|null                $diff        难度索引筛选
     */
    public function filter(
        $level = null,
        $ds = null,
        ?string $title_search = null,
        $genre = null,
        $bpm = null,
        $type = null,
        ?array $diff = null
    ): self {
        $result = new self();
        $diffLabel = ['绿', '黄', '红', '紫', '白'];

        foreach ($this->list as $music) {
            $diff2 = $diff;

            // 难度等级过滤
            if ($level !== null && !$this->crossMatch($music->level, $level, $diff2)) {
                continue;
            }

            // 定数过滤
            if ($ds !== null && !$this->crossMatch($music->ds, $ds, $diff2)) {
                continue;
            }

            // 曲风过滤
            if ($genre !== null && !$this->inOrEqual($music->genre, $genre)) {
                continue;
            }

            // 类型过滤
            if ($type !== null && !$this->inOrEqual($music->type, $type)) {
                continue;
            }

            // BPM 过滤
            if ($bpm !== null && !$this->inOrEqual((string)$music->bpm, $bpm)) {
                continue;
            }

            // 标题搜索
            if ($title_search !== null && stripos($music->title, $title_search) === false) {
                continue;
            }

            $musicClone = clone $music;
            $musicClone->diff = $diff2 ?? [];
            $result->list[] = $musicClone;
        }

        return $result;
    }

    /**
     * 交叉匹配：检查 checker 中是否有元素满足 elem 条件
     * 对应 Python 版本的 cross()
     */
    private function crossMatch(array $checker, $elem, ?array &$diffRet): bool
    {
        $diffRet = $diffRet ?? [];

        if ($elem === null || $elem === []) {
            return true;
        }

        if (is_array($elem)) {
            $ret = false;
            foreach ($checker as $j => $val) {
                if (in_array($val, $elem, true)) {
                    $diffRet[] = $j;
                    $ret = true;
                }
            }
            return $ret;
        }

        if (is_array($elem) && isset($elem[0]) && isset($elem[1]) && is_numeric($elem[0]) && is_numeric($elem[1])) {
            // 区间匹配
            $ret = false;
            foreach ($checker as $j => $val) {
                if ((float)$val >= (float)$elem[0] && (float)$val <= (float)$elem[1]) {
                    $diffRet[] = $j;
                    $ret = true;
                }
            }
            return $ret;
        }

        // 单值匹配
        foreach ($checker as $j => $val) {
            if ($val == $elem) {
                $diffRet = [$j];
                return true;
            }
        }

        return false;
    }

    /**
     * 值包含或区间判断
     * 对应 Python 版本的 in_or_equal()
     */
    private function inOrEqual(string $checker, $elem): bool
    {
        if ($elem === null || $elem === []) {
            return true;
        }
        if (is_array($elem)) {
            return in_array($checker, $elem, true);
        }
        if (is_array($elem) && isset($elem[0]) && isset($elem[1])) {
            return (float)$checker >= (float)$elem[0] && (float)$checker <= (float)$elem[1];
        }
        return $checker == $elem;
    }
}
