<img src="icons/source.svg" width="64" height="64" alt="中西文字体替换图标">

# 中西文字体替换

**让中文、西文与标点，各有合宜的字形。**

为网页搭配喜欢的中文字体，保留前面的西文选择；让引号、省略号与破折号采用同一组字形；或将衬线正文组合成中文与西文各自合适的字体。中西文字体替换把这些设置集中在一页，边试排，边调整。

[下载安装](https://github.com/Speechlessmanbilibili/chinese-western-font-replacer/releases/latest) · [开始使用](#安装与开始使用) · [字体怎么填](#字体名称与多个后备项怎么填) · [更新日志](CHANGELOG.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/ui/options-dark.png">
  <img src="docs/ui/options-light.png" alt="中西文字体替换的工作台式设置页，按标点、中文正文、衬线组合与站点分区">
</picture>

[完整设置页](docs/ui/options-full.png) · [暗色主题](docs/ui/options-dark.png) · [工具栏弹窗](docs/ui/popup-light.png) · [本机字体识别](docs/ui/options-tools.png)

## 从一个标点，到一整段文字

| 功能 | 可以怎样调整 | 初始状态 |
|---|---|---|
| 共用标点 | 为引号、省略号、破折号等字符选择本机字体 | 开启，使用 `PingFang UI SC` |
| 中文正文黑体 | 按名单替换常见简中黑体与系统无衬线字体，补充中文后备 | 开启，使用 `PingFang UI SC` |
| 宋体替换 | 为 `宋体`/`SimSun` 指定字体列表 | 关闭 |
| 楷体替换 | 为常见简中楷体名称指定字体列表 | 关闭 |
| 衬线中西文组合 | 分别替换 `Times New Roman` 与宋体，宋体自动加入西文和中文同码标点 | 关闭 |

设置页提供无衬线正文、宋体、楷体与衬线混排四组试样，右侧常驻并按草稿注册真实字形，可切换原字形对照。页面支持明暗主题与窄屏。

## 安装与开始使用

1. 在系统中安装准备使用的字体。
2. 从 [最新 Release](https://github.com/Speechlessmanbilibili/chinese-western-font-replacer/releases/latest) 下载 `chinese-western-font-replacer-v<VERSION>.zip`。
3. 打开扩展管理页（Edge：`edge://extensions/`；Chrome：`chrome://extensions/`），开启 **开发者模式**。
4. 将下载的 ZIP 拖入扩展管理页完成安装。
5. 点击扩展图标进入设置，填写本机字体名称，按需要启用各项功能，查看试样后保存。

扩展适用于 Chrome、Edge 等 Chromium 浏览器，通过本机字体绘制。同一扩展 ID 下更新时拖入新版 ZIP，覆盖原扩展并沿用设置。固定扩展 ID：`bgihfdaiapfhjcpkaajdcplkkhfhmodg`。

从 `v1.5.3` 起启用上面的新 ID。请先记录旧版配置、停用旧扩展，再安装本版并重新配置，随后刷新已打开的网页。旧版与新版分别保存设置。

## 标点的字形，也值得单独选择

同一个 Unicode 字符在不同字体中可能有不同的位置、宽度与形状。可以将一组共用字符交给指定字体，使引号、省略号、破折号和参考符号采用一致的字形。

默认字符组包括弯引号、省略号、破折号与连接号、间隔号与项目符号、参考与章节符号。角形引号、英文标点及常用符号可另行勾选，也可以直接输入额外字符。

标点注入依据**原字体列表的首项**：命中可编辑的常见无衬线名单，或名称带有 `sans`、`Hei`/`Heiti`、“黑体”/“黑體”等标签时生效，忽略英文大小写。

| 网站原字体列表 | 独立标点设置 |
|---|---|
| `Arial, sans-serif` | 生效 |
| `Noto Sans SC, serif` | 生效 |
| `Times New Roman, sans-serif` | 沿用原标点 |
| `Space Grotesk, Arial, sans-serif` | 沿用原标点 |

独立标点替换只判断原首项；中文正文的替换与补充组沿用所选标点字体。在非衬线、非等宽声明中带入 `Shared Punctuation Font` 时，会将其提升到 `font-family` 列表最前面并去重，适配 DeepSeek 官网的 `quote-cjk-patch` 等前置引号替换字体与自定义西文字体栈；衬线体、宋体、楷体、衬线组合及等宽代码字体保留原有标点顺序。字符按码位处理。

## 给中文正文安排合适的字体

常见简中正文黑体与系统无衬线名称会在原位置替换。默认组合为：

```css
"Shared Punctuation Font", "SF Pro Text", "PingFang UI SC", "PingFang SC"
```

前面的西文字体继续优先。例如，以下正文列表：

```css
Arial, "Microsoft YaHei", sans-serif
```

会使用 `Arial` 优先绘制可用字符，并在中文字体位置使用所选组合。没有命中目标名称时，在列表末尾补充该组合；原列表明确包含宋体、楷体、仿宋等中文字体时，保留相应系统后备并跳过末尾追加。

“前置西文字体列表”默认使用 `SF Pro Text`，可改为多个本机字体，也可留空。正文组按“所选标点、西文、中文”的顺序原位生成；只填写 `PingFang UI SC` 时，其后自动补充 `PingFang SC`。宋体、楷体和衬线组合沿用各自的字体设置。

<details>
<summary>默认覆盖哪些正文与系统字体？</summary>

正文名单包含 CSS 模板中常见的简中黑体名称：

- 微软雅黑：`Microsoft YaHei`、`Microsoft YaHei UI`、`微软雅黑`。
- 苹方：`PingFang SC`、`PingFang UI SC`、`苹方-简`。
- 冬青：`Hiragino Sans GB`。
- Noto/思源：`Noto Sans SC`、`Noto Sans CJK SC`、`Source Han Sans SC`、`思源黑体`。
- 文泉驿：`WenQuanYi Micro Hei`。
- 鸿蒙：`HarmonyOS Sans SC`、`HarmonyOS_Sans_SC`。

系统名称包括 `system-ui`、`sans-serif`、`ui-sans-serif`、`-apple-system`、`BlinkMacSystemFont`，以及 `-apple-system-body` 等 Apple 文本样式名称。完整名单见设置页或 [shared.js](shared.js)，可自行增删。

</details>

### 宋体与楷体，分别设置

宋体替换只匹配 `宋体` 与 `SimSun`，其他宋体名称沿用网站声明。楷体替换覆盖楷体、楷体 GB2312、华文楷体等常见简中名称。

两项分别开关、分别填写字体列表，也独立于正文黑体开关。默认目标分别是 `Songti SC` 和 `Kaiti SC`，开启后使用填写的字体列表原位替换。

## 为衬线正文组合中文与西文

希望中文采用宋体字形，西文采用另一套衬线字体时，可以开启“衬线体中西文字体组合”：

| 板块 | 配置示例 |
|---|---|
| 中文字体 | `Songti SC, SimSun` |
| 西文字体 | `Times New Roman, Georgia` |
| 提取中文同码标点 | `Times New Roman` 默认关闭；宋体与 `serif` 自动加入 |

`Times New Roman` 在原位置使用西文字体列表。`宋体`/`SimSun` 与通用 `serif` 依次使用中文同码标点、西文字体、中文字体，再保留原字体后备。中西文字体按原生字体列表回退，仅中文同码标点通过 `unicode-range` 提取。

开启“替换 Times New Roman 时，提取中文同码标点”后，也会把中文字体的这组标点放在西文字体前。宋体与 `serif` 自动加入中文同码标点。已有的共用字符设置继续保留。

同一字体列表中同时出现 `Times New Roman` 和宋体时，分别在原位置处理，前面的字体继续优先。变量及嵌套变量以 `serif` 兜底时，同样使用完整中西文组合。

“衬线体组合”与“宋体替换”互斥，开启一项会关闭另一项。`ui-serif`、带引号的 `"serif"` 字体家族及其他宋体名称保持原义。

## 字体名称与多个后备项怎么填

所有字体输入框都支持多个本机字体。用英文或中文逗号分隔，浏览器按顺序选择字体与缺字后备：

```css
PingFang UI SC, PingFang SC
```

单个名称可加 CSS 引号，也可省略：

```css
"思源宋体 VF", "宋体"
```

**每个名称分别加引号**。将整个列表放进一对引号，会被识别为一个带逗号的字体名称。字体名称本身含逗号时，可写成 `"A,B", Arial`。

填写完整名称，包括字体自身的后缀，例如 `方正新书宋_GBK`。页面会显示加载结果，并在匹配到相近名称时给出提示。

正文、宋体与楷体列表也支持具体字面的完整名称及 PostScript 名。普通家族沿用浏览器的粗细匹配；具体字面通过 `local()` 加载。识别本机名称后，完整字面保持精确选择。

### 自定义字重映射

设置页的“字重映射”可将多个本机字面编为一个家族，初始列表为空。点击“添加映射”，逐行填写：

| 字段 | 填写内容 |
|---|---|
| 家族名称 | 自定义名称，同一家族的多行填写相同名称 |
| 本机字面名称 | 字体的完整名称或 PostScript 名；多个名称用逗号分隔，作为同一字面的加载后备 |
| CSS 字重 | 单值或递增区间，例如 `400`、`100～300`，支持 `1～1,000` |

将自定义家族名称填入标点、中文正文、前置西文、宋体、楷体、衬线组合或本站标点字体列表，即可使用映射。家族名称含逗号时，在引用的字体列表中为这个名称加引号。

区间支持 `~`、`～`、`—`、`–`、`-`、`－`、`−`、`〜` 及 CSS 空格写法，点击别处、按 Tab 离开、按 Enter 确认或保存时统一显示为 `～`，单个字重保留为单值。重新打开时也使用相同的显示格式。

同一家族的区间需互不重叠。`100～200` 以原生 `font-weight: 100 200` 注册，包含两端；单个 `400` 以 `font-weight: 400` 注册。浏览器按网页原有 `font-weight` 选择对应字面，区间间隙、小数字重及已定义范围之外的字重均遵循 CSS 字体匹配规则。映射不会改写正文或标题的字重。右侧“试样字重”滑杆可检查 `100～900` 的实际字形，草稿编辑后立即更新预览。保存后已打开的网页同步更新；删除映射或停用扩展时释放注册字体。

<details>
<summary>可选：识别字体内部名称</summary>

设置页底部的“本机字体名称”默认折叠。需要使用字体内部的中文或其他语言名称时，展开并点击“识别本机字体”。

授权后，扩展读取字体内部的多语言名称，关联同一字体的可用加载名称，并在本机缓存结果。输入和保存内容保留原名称。支持 TTF、OTF、TTC 字体集合及可变字体；安装或更新字体后可重新识别。

</details>

## 给不同网站保留不同选择

站点支持“跟随全局/开启/关闭”，以及独立的标点字体列表和中文字体模式。

`example.com` 同时匹配主域名与子域名；`docs.example.com` 更具体，优先匹配；`example.com:443` 仅匹配对应端口。相同优先级按规则顺序处理。

选择“网站中文字体”时，本站的黑体、宋体、楷体与衬线组合一同停用。独立标点设置仍按本站开关执行。

<details>
<summary>样式处理、适用范围与隐私</summary>

扩展读取和处理网站字体样式声明，通过 `FontFace`、`local()` 与 `unicode-range` 引用本机字体，由浏览器完成字符选择和绘制。页面文字、输入内容与选区由网站和浏览器管理。

处理范围包括普通样式表、行内字体、CSS 变量、媒体条件、状态选择器、动态 CSSOM、脚本创建的 Shadow DOM 与 adopted stylesheets。跨域 CSS 无法直接读取时，由后台向原地址请求，按原位置建立样式副本；请求不附带站点凭据。

停用后恢复网站字体声明。含 `var()` 的 `font` 简写及简写变量链同样支持字号、行高保留与字体列表前置处理；浏览器内部页和扩展商店等页面受注入限制。本地文件访问需在扩展管理页允许。

配置及可选的字体名称索引保存在当前浏览器本地。完整说明见 [PRIVACY.md](PRIVACY.md)。

</details>

## 同系列：按需要搭配

- [字体替换器](https://github.com/Speechlessmanbilibili/system-font-substituter)：按目标名单替换网页字体，支持站点强制规则、连字和自定义 CSS。
- [中西文自动间距](https://github.com/Speechlessmanbilibili/native-auto-space)：全局启用浏览器原生自动间距，并为网站单独设置开关。

三个扩展分别安装、独立配置。与字体替换器搭配时，使用 v2.3.3 或更新版本，可识别第 33 项及之后的前置标点范围字体。

## 开发与构建

签名私钥的加密备份集中保存在独立私有仓库 [`font-extension-signing-keys`](https://github.com/Speechlessmanbilibili/font-extension-signing-keys)，解密口令保存在 1Password。本地密钥仓库与三个扩展项目同级，本项目仅保存公钥。

常规测试使用独立测试浏览器；只生成主世界入口，发布包检查通过 `npm run test:package` 单独运行。测试环境使用 Node.js 24.17 或更新版本。

```powershell
npm ci
npx playwright install chromium
npm test
npm run test:package
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ./build-release.ps1
```

构建脚本生成主世界入口 `main-runtime.js`，并打包为 `dist/chinese-western-font-replacer-v<VERSION>.zip`，同步复制到系统下载目录。真实字体绘制测试使用本机字体环境。

共有配置位于 [shared.js](shared.js)，字体声明处理位于 [engine.js](engine.js)，开发与发布约定见 [AGENTS.md](AGENTS.md)。

## 开源与反馈

采用 [GNU GPL v3.0 或更新版本](LICENSE)（GPL-3.0-or-later）。

[查看更新日志](CHANGELOG.md) · [报告问题或提出建议](https://github.com/Speechlessmanbilibili/chinese-western-font-replacer/issues) · [隐私说明](PRIVACY.md)
