![](https://files.seeusercontent.com/2026/10/26/1paE/Generated-Image-October-26-2026-.jpg)

  
 Yunzai的插件角色面板图资源补充，图库创建于2023年10月目前涵盖了**原神&星铁&绝区零&鸣潮**的面板图资源，图库使用自研工作流二次创作面板图能在减少占用体积的前提下提升相对清晰度。

自 v5.3.1 以后管理器不在强制依赖有 Miao-Plugin 才能运行的约束，使用 `#咕咕牛下载2` 可不激活面板图库功能。
 
## 内容净化与过滤

> [!WARNING]
> 为应对潜在的封号威胁建议根据自身需求配置，此功能是贯穿图库的核心优先级最高请着重考虑！

| 等级 | 效果         | 说明                                              |
|:----:|:-------------|:--------------------------------------------------|
| 0    | 无过滤       | 显示所有面板图，含敏感内容 ( 轻微露点占比0.02% )        |
| 1    | 常规净化     | 过滤全部 Rx18，保留低敏感的 Px18 内容 ( 包含了暗示、非正常行为 )    |
| 2    | 最高净化     | 严格过滤所有敏感内容（含 Rx18 + Px18）            |

此外，咕咕牛还支持元数据级的面板图封禁，配合以下指令可独立管理图片类型开关：
> Tips: 面板图内容的展示优先级： 远程封禁 > 净化等级 > 封禁一二级标签 > 封禁单张
```markdown
- #咕咕牛封禁 / 解禁 ```木偶Gu1``` (角色名可不打Gu)
- #咕咕牛设置 图库 / Ai图 / 彩蛋图 / 横屏图 ```开启|关闭``` (一级标签)
```
> Tips: 二级标签需要通过 '#咕咕牛查看' 了解有哪些标签,封禁会导致拥有该标签的图片被自动连坐封禁
```markdown
- #咕咕牛封禁 / 解禁 ```黑丝/白丝/比基尼``` (二级标签) 
```

## 调用与Api服务

咕咕牛图库支持多态模式的运行方式：M0、M1、M1+M0、M2+M0，自动评估会为你选择合适模式，具体如下：

| Mode | 原理 | 特点 |
| :---: | :--- | :--- |
| M0 | 什么都不做只开放 HTTP API 供外部请求 [API文档](./CowCoo/docs/api.md) | 早柚核心框架、二改喵喵插件使用 |
| M1 | 把图库里的图片复制一份，放进喵喵找图用的文件夹 | 兼容性最好，代价是同一张图存两份占磁盘 |
| M2 | 只在喵喵找图那一刻，把咕咕牛拼成一份列表递过去相当于一个虚拟图库 | 不占额外磁盘，图库更新后立刻生效 |

<details>
<summary>展开：调用链路示意</summary>

> [!NOTE]
> - **层级机制**：本工作链是在文件系统层（直接 Hook `fs.readdirSync` / `fs.readdir` / `fs.promises.readdir`），与通过 Miao 图源配置接入图库的插件**不在同一层级**，二者互不感知，因此本链路的过滤 / 去重 / 比例规则不会作用于后者。[PR #1291](https://github.com/yoimiya-kokomi/miao-plugin/pull/1291)
> - **角色共用**：模式二和 Api 支持星铁角色Pro、强化体角色的面板图共用一个图集文件夹，且不会受到来自 Miao-Plugin 的角色共用选项控制。 [PR #1296](https://github.com/yoimiya-kokomi/miao-plugin/pull/1296)
> - **传输优化**：HTTP API 内置了基于 `Accept-Encoding` 的无损压缩传输（Brotli / Gzip / Deflate 自动协商）。

```
    喵喵要生成立绘 → CharImg.getProfileImgPool(name, isSuper)
       │
       │  · 模式二下这个函数会被 patchReadChain 包一层：*
       │    用 AsyncLocalStorage（ReadCtx）记下 gen 与 mode，
       │    相当于给"这次读取确实来自喵喵的合法链路"留个凭证。
       │
       └─ 喵喵逐个源列目录 → fs.readdirSync(dir, options) / fs.promises.readdir
            │
            │  ★ Hook 点
            │  PanelPatch.install() 把 fs.readdirSync、fs.readdir、fs.promises.readdir
            │  换成包装函数（原函数备份在 __MBTOrig 里），
            │  每次调用先问一句 arbitrateSync(dir, options)：命中就绕开真实磁盘。
            │
            ├─ M0 · 空载（不经过这个 Hook，仅作对照）
            │    不装 Hook、不写文件，只通过 HTTP API 直供接口与图片
            │
            ├─ M1 · 创建副本
            │    arbitrate 直接回 hit:false（mode !== "M2"），落到真实 fs 读取；
            │    normal-character/<角色>/ 下是事先复制好的真实图片，照常读出 N 张
            │
            └─ M2 · 动态拼装
                 三个条件同时成立才命中：
                   · dir 位于根 MiaoCRE 之下（path.resolve 前缀匹配）
                   · inReadChain() 为真（ReadCtx 的 gen / mode 与当前一致，挡住非喵喵的读取）
                   · options.withFileTypes 不为真
                 命中之后：
                   · state.pool.get(charName) 取出该角色的 Repo + Community 条目
                   · 过滤：净化等级、远程封禁、同图 MD5 去重（dedupeByContent）
                   · 按 Ratio_Of { repo: 7, community: 3 } 经 planWindow 拼成 10 张的窗口，窗口内不重复
                   · encodeEntry() 把每张图编码成相对目录的路径，充作文件名
                   · 作为 readdir 的 entries 交给喵喵 —— 全程不落盘
                        │
                        ▼
     喵喵在拿到的 entries 上 lodash.sample 抽 1 张
       ├─ 抽到 → 渲染出角色面板
       └─ 空池 → 回落喵喵自带的 Splash 立绘
```

</details>

### 社区图库的支持项

使用一键部署命令 `#咕咕牛安装 作者名` 完成全自动管理，社区图库同样支持挂载 M0、M2 的供图模式。

| 作者 | 仓库地址 | 说明 | 预估体积 |
| :--- | :--- | :--- | :--- |
| 何日见 | [查看仓库](https://github.com/herijian1/characterpic1) | 喵喵插件原神星铁高质量面板图 | 650MB + |
| 夜 | [查看仓库](https://github.com/ye3011/normal-character) | 喵喵插件面板图 | 5.5GB + |
| 阿修 | [查看仓库](https://github.com/AxiuCN/miao-plugin-ProfileImg) | Yunzai 的原神与星铁面板图图库 | 700MB + |


## 图库的安装方式

在 Yunzai 根目录打开终端执行以下命令安装并通过管理器安装图库，部署后输入 **#咕咕牛帮助** 查看命令。<br>

```bash
curl -o "./plugins/example/咕咕牛图库管理器.js" -L "https://cdn.jsdelivr.net/gh/GuGuNiu/Miao-Plugin-MBT@main/咕咕牛图库管理器.js"
````

## 子模块中心

| 模块 | 说明 |
| :--- | :--- |
| 更新接力 | Yunzai的插件更新遭遇网络异常或断流时自动静默接力完成更新 |
| 股票大盘 | A股、港股、美股行情查询，支持板块排序、个股周期图、自选清单与大盘推送 |
| 仓库推送 | 免账户登录的仓库动态信息获取，动态获取的更快 |
| 全球天气 | 免账户登录的获取全球天气数据 |
| 视频解析 | 免账户登录，主页、直播、搜索这类页面不解析，最轻量无卡片无评论，支持超长视频自动切片发送 |
| 数字货币 | 加密货币行情查询，支持全币种排序、单币详情与每日行情推送 |
| 基金 | 基金行情、区间走势、基金档案与排行，支持自选与净值披露后推送 |
| Magpie 网关 | 接入局域网的 Magpie 网关并复用其模型，为指令意图理解、验证码视觉识别提供支持 |
| 解码器 | 请求遇到滑块、点选等验证码时自动解算，可用 `#咕咕牛解算统计` 查看记录 |

### 解码器的支持范围

基于 JavaScript 无需额外模型、容器的自动验证码解算模块，支持接力其它`自动过码`模型失败的地方由咕咕牛完成过码。

> [!TIP]
> 标注「需视觉模型」的题型依赖视觉模型支持，极验以外的滑块厂商只走页面解算，需要浏览器环境因此需要设备具备一定的资源占用；已通过的放行 Cookie 会复用约30分钟。


| 厂商 | 支持项 | 解算方式 | 状态 |
| :--- | :--- | :--- | :--- |
| 极验 | v3 · 滑块 | 页面缺口识别与轨迹，低置信时视觉复核 | 支持 |
| 极验 | v3 · 通用点选 | 无滑块时由视觉模型点选，不限题型 | 需视觉模型 |
| 极验 | v4 · 一键通过 | 纯协议完成，失败时由视觉模型导航 | 支持 |
| 极验 | v4 · 滑块 | 纯协议缺口识别，失败时由视觉模型导航 | 支持 |
| 极验 | v4 · 消消乐 / 五子棋 | 仅纯协议棋盘解算，无页面兜底 | 支持 |
| 极验 | v4 · 九宫格 / 文字点选 / 语序 | 页面视觉点选 | 需视觉模型 |
| 极验 | v4 · 图标 | 开启长尾开关后走页面视觉点选 | 开关关闭 |
| 极验 | v4 · 其余特殊题型 | 未接入协议或页面解算路径 | 不支持 |
| 网易易盾 | 滑块 | 页面缺口识别 + 类人轨迹拖动 | 支持 |
| 腾讯 secsdk | 滑块 | 页面缺口识别 + 类人轨迹拖动 | 支持 |
| 阿里云 | 滑块 | 拖动滑块到轨道最右端 | 支持 |
| 通用滑块 | 滑块 | 按通用选择器识别缺口后拖动 | 支持 |
| Cloudflare | Turnstile 勾选框 | 按控件几何位置点击，未通过时由视觉模型定位 | 支持 |
| Cloudflare | JS 质询 | 等待页面自动放行 | 支持 |
| Cloudflare | Turnstile 图片宫格 | 未接入解算路径 | 不支持 |


---

<p align="center">
  <a href="https://github.com/GuGuNiu/Miao-Plugin-MBT">
    <img src="https://count.getloli.com/get/@GuGuNiu-MiaoPluginMBT?theme=moebooru" alt="Visitor Count" />
  </a>
</p>
