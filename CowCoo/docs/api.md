# HTTP API 直供（可选）

启用后监听 `127.0.0.1:3323`，路径前缀 `/api/panel/v1`。

## 与宿主图源共存

HTTP API 不提供独立开关，只能随宿主图源启停：选择 `M0`、`M1+M0` 或 `M2+M0` 时接口开启，选择 `M1` 或 `M2` 时接口关闭。

| 复合态 | 宿主供图 | HTTP API | 说明 |
| :--- | :--- | :--- | :--- |
| `M0` | 无 | 开 | 空载运行，仅 API 直供 |
| `M1` / `M2` | 创建副本 / 动态注入 | 关 | 仅喵喵插件读取 |
| `M1+M0` / `M2+M0` | 创建副本 / 动态注入 | 开 | 宿主供图与 API 同时可用 |

切换指令（接口状态由模式决定）：

```text
#咕咕牛设置图源0       模式零，API 开启
#咕咕牛设置图源1       模式一，API 关闭
#咕咕牛设置图源2       模式二，API 关闭
#咕咕牛设置图源1+0     模式一 + 模式零，API 开启
#咕咕牛设置图源2+0     模式二 + 模式零，API 开启
```

`/health` 中的 `mode` 始终表示宿主模式，`composite` 表示复合态，`api` 给出接口的启停状态与监听地址。

## 端点

| 端点 | 说明 |
| :--- | :--- |
| `GET /health` | 存活与统计 |
| `GET /games` | 各游戏、各来源的图片数与比例 |
| `GET /chars` | 全部角色及每个角色的图片数 |
| `GET /random` | 随机返回 JSON（含 `urlPath`、`rated`、`gen` 等） |
| `GET /image` | 随机返回单张图片字节流 |

## 响应格式

除 `/image` 直接返回图片字节流外，所有端点统一使用如下 JSON 外壳：

```json
{
  "success": true,
  "data": {}
}
```

出错时返回 `success: false` 与 `error` 文案，状态码约定：`400` 请求内容有误、`401` 令牌缺失或无效、`404` 无匹配图片或没有该接口、`500` 服务端处理失败。

```json
{
  "success": false,
  "error": "没有符合条件的面板图"
}
```

## 配置项

| 配置项 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PanelApiEnabled` | `true` | 由 `#咕咕牛设置图源` 自动写入，无独立指令；`M0` / `M1+M0` / `M2+M0` 为 `true`，`M1` / `M2` 为 `false`，宿主为 `M0` 时强制为 `true` |
| `PanelApiHost` / `PanelApiPort` | `127.0.0.1` / `3323` | 监听地址 |
| `PanelApiToken` | 空 | 为空时仅允许回环地址匿名访问；非空时必须携带 `Authorization: Bearer <token>` |
| `PanelApiGames` | `gs, sr` | 允许请求的游戏 |
| `PanelApiMax` | `10` | 单次最多返回张数（服务端硬上限 50） |
| `PanelApiRatioRepo` / `PanelApiRatioCommunity` | `7` / `3` | 按来源比例取样时的权重 |

## 查询参数

| 参数 | 取值 | 说明 |
| :--- | :--- | :--- |
| `game` / `games` | `gs` / `sr` | 游戏，可用逗号分隔多个；未指定时取 `PanelApiGames` |
| `char` / `chars` / `name` | 角色名（子串匹配，忽略大小写） | 配合 `exact=1` 精确匹配 |
| `file` / `fileName` / `img` / `urlPath` | 文件名或逻辑路径 | 精确指定图片（如 `雷电将军Gu1.webp` 或 `repo/雷电将军/雷电将军Gu1.webp`） |
| `panel` / `panels` | `1`~`999` 或 `Gu1` | 面板编号，可多个 |
| `source` | `repo` / `community` | 只取某一来源 |
| `repo` / `storageBox` | 存储仓名 | 指定主库下的子仓 |
| `num` / `count` | 正整数 ≤ `PanelApiMax` | 返回张数 |
| `distinct` | 默认 `1` | 同角色只保留 1 张，传 `0` 关闭 |
| `seed` | 整数 | 固定随机种子，可复现；指定后自动关闭反重复 |
| `antirepeat` / `noRepeat` | 默认 `1` | 反重复冷却，传 `0` 关闭 |
| `pfl` | `0` / `1` / `2` | 净化等级（服务端过滤恒开，只能更严） |
| `ai` / `egg` / `layout` | `1` | 过滤 Ai / 彩蛋 / 横屏图 |
| `gen` | 如 `1-3`、`>=2`、`<=1`、`2` | 生成批次筛选 |
| `balance` / `fair` | `source` / `none` | 按来源比例取样（默认）/ 完全均匀 |

> `safe` 已不再支持，传入会直接返回 `400`。

## 调用示例

### 1. 健康检查

```bash
curl -s "http://127.0.0.1:3323/api/panel/v1/health"
```

```json
{
  "success": true,
  "data": {
    "ok": true,
    "enabled": true,
    "mode": "M2",
    "composite": "M2+M0",
    "api": {
      "enabled": true,
      "running": true,
      "host": "127.0.0.1",
      "port": 3323,
      "max": 10
    },
    "compression": ["br", "gzip", "deflate"],
    "startedAt": 1730000000000,
    "served": 128,
    "uptimeMs": 3600000
  }
}
```

### 2. 查看图库统计

```bash
curl -s "http://127.0.0.1:3323/api/panel/v1/games"
curl -s "http://127.0.0.1:3323/api/panel/v1/chars"
```

```json
{
  "success": true,
  "data": {
    "enabled": true,
    "games": [
      { "game": "gs", "images": 1024, "characters": 80 },
      { "game": "sr", "images": 640, "characters": 52 }
    ],
    "sources": [
      { "bucket": "repo", "images": 1200, "characters": 96, "ratio": 7 },
      { "bucket": "community", "images": 464, "characters": 40, "ratio": 3 }
    ],
    "maxCount": 10
  }
}
```

### 3. 随机取 3 张星铁社区图

```bash
curl -s "http://127.0.0.1:3323/api/panel/v1/random?game=sr&count=3&source=community"
```

返回的 `items` 每项都带 `urlPath`、`fileName`、`char`、`rated`、`gen` 等字段：

```json
{
  "success": true,
  "data": {
    "total": 64,
    "count": 3,
    "query": {
      "games": ["sr"],
      "chars": [],
      "exactChar": false,
      "file": null,
      "repo": null,
      "source": "community",
      "panels": [],
      "gen": [],
      "num": 3,
      "distinct": true,
      "seed": null,
      "antirepeat": true,
      "balance": "source"
    },
    "items": [
      {
        "game": "community",
        "char": "雷电将军",
        "fileName": "雷电将军Gu2.webp",
        "panel": 2,
        "repo": null,
        "source": "community",
        "bucket": "community",
        "alias": null,
        "rated": "none",
        "picType": "tp",
        "gen": 2,
        "urlPath": "community/雷电将军/雷电将军Gu2.webp",
        "url": "/api/panel/v1/image",
        "size": 286400,
        "mtime": 1730000000000
      }
    ]
  }
}
```

### 4. 按角色精确取原神单张图

`char` 默认是子串匹配；加 `exact=1` 只匹配完全同名的角色文件夹。`panel=3` 限定第 3 面板，`pfl=2` 强制最高净化。

```bash
curl -s "http://127.0.0.1:3323/api/panel/v1/random?game=gs&char=桑多涅&exact=1&panel=3&pfl=2&num=1"
```

### 5. 按文件名或逻辑路径取指定图片

`file` 支持纯文件名、逻辑路径或 URL 路径，三者任一命中即可：

```bash
curl -s "http://127.0.0.1:3323/api/panel/v1/random?file=雷电将军Gu1.webp"
curl -s "http://127.0.0.1:3323/api/panel/v1/random?file=repo/雷电将军/雷电将军Gu1.webp"
```

### 6. 可复现的随机结果

固定 `seed` 后同一组参数会返回同一批图片，便于测试与截图；此时反重复自动关闭。

```bash
curl -s "http://127.0.0.1:3323/api/panel/v1/random?game=gs&num=5&seed=42&balance=none"
```

### 7. 下载图片字节流

`/image` 每次随机返回一张图片的原始字节，响应头包含 `X-Panel-Image`（URL 编码的逻辑路径）、`ETag` 与 `Cache-Control`。

```bash
curl -s -H "Authorization: Bearer <token>" \
  "http://127.0.0.1:3323/api/panel/v1/image?game=gs&char=桑多涅" -o sanduonie.webp
```

查看响应头：

```bash
curl -s -D - -o /dev/null \
  "http://127.0.0.1:3323/api/panel/v1/image?file=repo/桑多涅/桑多涅Gu1.webp"
```

### 8. 条件请求避免重复下载

把上一次拿到的 `ETag` 回传，命中时服务端返回 `304` 且不带响应体：

```bash
curl -s -H 'If-None-Match: W/"345678-1730000000000"' \
  "http://127.0.0.1:3323/api/panel/v1/image?game=sr&char=流萤" -o liuying.webp
```

### 9. 携带令牌访问

`PanelApiToken` 非空时，所有请求都必须带 `Authorization: Bearer <token>`，否则返回 `401`：

```bash
curl -s -H "Authorization: Bearer <token>" \
  "http://127.0.0.1:3323/api/panel/v1/games"
```

### 10. 传输压缩

客户端声明 `Accept-Encoding` 即可获得 Brotli / Gzip / Deflate 压缩响应，`Content-Encoding` 会标明实际算法：

```bash
curl -s --compressed "http://127.0.0.1:3323/api/panel/v1/chars"
```
