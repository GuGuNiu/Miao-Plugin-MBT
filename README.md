![](https://files.seeusercontent.com/2026/10/26/1paE/Generated-Image-October-26-2026-.jpg)

  
 Yunzai的插件角色面板图资源补充，创建于2023年10月，目前涵盖了**原神&星铁&绝区零&鸣潮**的面板图资源，项目使用自研工作流二次创作面板图能在减少占用体积的前提下提升相对清晰度，希望能够提供更优质的面板图资源，留学移民可进群交流：<a href="https://qm.qq.com/q/cyXMqRBzY6" target="_blank" style="text-decoration: none;">
  <button style="
    padding: 10px 20px;
    font-size: 16px;
    font-weight: bold;
    color: white;
    background: linear-gradient(to right, #00aaff, #0077ff);
    border: none;
    border-radius: 8px;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    transition: background 0.3s ease;
  " onmouseover="this.style.background='linear-gradient(to right, #0099dd, #0055dd)'"
     onmouseout="this.style.background='linear-gradient(to right, #00aaff, #0077ff)'">
    💬 留学移民交流群
  </button>
</a>；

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

## 社区面板图库

使用一键部署命令 `#咕咕牛安装 作者名` 完成自动安装，社区图库会每隔两天自动更新一次。

| 作者 | 仓库地址 | 说明 | 预估体积 |
| :--- | :--- | :--- | :--- |
| 何日见 | [查看仓库](https://github.com/herijian1/characterpic1) | 喵喵插件原神星铁高质量面板图 | 650MB + |
| 夜 | [查看仓库](https://github.com/ye3011/normal-character) | 喵喵插件面板图 | 5.5GB + |
| 阿修 | [查看仓库](https://github.com/AxiuCN/miao-plugin-ProfileImg) | Yunzai 的原神与星铁面板图图库 | 700MB + |

## 调用与Api服务

咕咕牛图库支持多态模式的运行方式：M0、M1、M1+M0、M2+M0，自动评估会为你选择合适模式，具体如下：

| Mode | 原理 | 特点 |
| :---: | :--- | :--- |
| M0 | 不复制文件也不拦截，只开放 HTTP API 供外部请求 [API 文档在此](./CowCoo/docs/api.md) | 可供早柚核心框架、Fork喵喵插件使用，支持无损压缩传输 |
| M1 | 把图库里的图片复制一份，放进喵喵找图用的文件夹 | 兼容性最好，代价是同一张图存两份占磁盘 |
| M2 | 只在喵喵找图那一刻，把咕咕牛拼成一份列表递过去相当于一个虚拟图库 | 不占额外磁盘，图库更新后立刻生效 |

> [!NOTE]
> - **层级机制**：本工作链是在文件系统层（直接 Hook `fs.readdirSync` / `fs.readdir` / `fs.promises.readdir`），与通过 Miao 图源配置接入图库的插件**不在同一层级**，二者互不感知，因此本链路的过滤 / 去重 / 比例规则不会作用于后者。[PR #1291](https://github.com/yoimiya-kokomi/miao-plugin/pull/1291)
> - **角色共用**：模式二和 Api 支持星铁角色Pro、强化体角色的面板图共用一个图集文件夹，且不会受到来自 Miao-Plugin 的角色共用选项控制。 [PR #1296](https://github.com/yoimiya-kokomi/miao-plugin/pull/1296)
> - **传输优化**：HTTP API 内置了基于 `Accept-Encoding` 的无损压缩传输（支持 Brotli / Gzip / Deflate 自动协商），并支持通过文件名或逻辑路径精准取图。

<details>
<summary>展开：调用链路示意</summary>

```
    喵喵要生成立绘 → CharImg.getProfileImgPool(name, isSuper)
       │
       │  · 模式二下这个函数会被 patchReadChain 包一层：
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

## 附赠功能🐍🐉🐏🐂🐖🐕

| 功能 | 说明 |
| :--- | :--- |
| 更新接力 | Yunzai的插件更新遭遇网络异常或断流时自动静默接力完成更新 |
| 通用下载 | 只要是Git协议都可以下载，如果是插件还能自动安装依赖 |
| 股票大盘 | A股、港股、美股行情查询，支持板块排序、个股周期图、自选清单与大盘推送 |
| 仓库推送 | 免账户登录的仓库动态信息获取，支持常用平台 |
| 视频解析 | 免账户登录，主页、直播、搜索这类页面不解析，B站解析默认关闭 |
| CowStudio | 内容管理工作站，发送 `#咕咕牛登录`可获取入口|

## 侧栏水印说明

在保障 **作者** 数字图像版权、咕咕牛图库权益的前提下图片均都带有标识信息且渲染后不会看到，介意请勿安装！

<p align="center">
  <img src="./gs-character/桑多涅/桑多涅Gu8.webp" width="100%">
</p>

## 图库的安装方式

在 Yunzai 根目录打开终端执行以下命令安装管理器并通过管理器安装图库：

> [!TIP]
> 部署后输入 **#咕咕牛帮助** 查看命令，输入 **#下载咕咕牛** 安装图库自动启用。你至少需要准备 Nodejs 22 版本以上，否则会报错。<br>

```bash
curl -o "./plugins/example/咕咕牛图库管理器.js" -L "https://cdn.jsdelivr.net/gh/GuGuNiu/Miao-Plugin-MBT@main/咕咕牛图库管理器.js"
````

### ⚠️ 使用须知 · 请务必仔细阅读

- **图库使用付费的商业资源严禁用于任何商业用途**，**商业资源**仅用于展示用途且仓库持有者不拥有其版权**后续使用或传播行为与本项目无关**。如认为图库存在侵权行为请在 issues 建帖联系删除。
- **Paid commercial assets included in the gallery must not be used for any commercial purposes.** These assets are provided for display purposes only, and the repository owner does not hold the copyright to them. **Any subsequent use or redistribution of these assets is unrelated to this project.** If you believe the gallery contains copyright-infringing content, please open an issue to request its removal.

---

## 项目透明墙

> 以下对"数字资产持有者"、"面板图二次创作使用来源“、"数字影像所有者"统称为**原创者**

<table border="1" style="width: 100%; table-layout: fixed;">
  <tr>
    <th>模块/功能</th> 
    <th>具体说明</th>
  </tr>
  <tr>
    <td>远程封禁</td> 
    <td><strong>远程封禁模块/功能</strong>仅用于保障<strong>“原创者“</strong>的版权追溯，<br>
    <strong>远程封禁模块/功能</strong>不涉及任何 <strong>后门</strong>，咕咕牛仅作为协助<strong>暂停图像分发</strong>，<br>
    任何行为应遵循<strong>“原创者“</strong>当地法律，咕咕牛不承担因此产生的任何<strong>法律责任</strong>。</td> 
  </tr>
  
  <tr>
    <td style="white-space: nowrap;">树复制</td> 
    <td>以下对该模块/功能简称<strong>"资源同步":</strong> <br>
     <strong>资源同步模块/功能</strong>仅用于保障<strong>“原创者“</strong>的版权追溯清理遗留在用户本地的图片文件<br>
  </tr>

</table>


## 其它仓库

<div align="center">
  <a href="https://github.com/GuGuNiu/Miao-Plugin-MBT-2">
    <img src="https://github-readme-stats.vercel.app/api/pin/?username=GuGuNiu&repo=Miao-Plugin-MBT-2&theme=default" width="32%" alt="Miao-Plugin-MBT-2" />
  </a>
  <a href="https://github.com/GuGuNiu/Miao-Plugin-MBT-3">
    <img src="https://github-readme-stats.vercel.app/api/pin/?username=GuGuNiu&repo=Miao-Plugin-MBT-3&theme=default" width="32%" alt="Miao-Plugin-MBT-3" />
  </a>
  <a href="https://github.com/GuGuNiu/Miao-Plugin-MBT-4">
    <img src="https://github-readme-stats.vercel.app/api/pin/?username=GuGuNiu&repo=Miao-Plugin-MBT-4&theme=default" width="32%" alt="Miao-Plugin-MBT-4" />
  </a>
  <a href="https://github.com/Siluluna/Genshin-CR-Repos">
    <img src="https://github-readme-stats.vercel.app/api/pin/?username=Siluluna&repo=Genshin-CR-Repos&theme=default" width="32%" alt="Genshin-CR-Repos" />
  </a>
  <a href="https://github.com/Siluluna/StarRail-CR-Repos">
    <img src="https://github-readme-stats.vercel.app/api/pin/?username=Siluluna&repo=StarRail-CR-Repos&theme=default" width="32%" alt="StarRail-CR-Repos" />
  </a>
</div>

<p align="center">
  <a href="https://github.com/GuGuNiu/Miao-Plugin-MBT">
    <img src="https://count.getloli.com/get/@GuGuNiu-MiaoPluginMBT?theme=moebooru" alt="Visitor Count" />
  </a>
</p>
