# sysyqy.github.io

`sysyqy` 的个人主页与文库，线上地址：https://sysyqy.github.io/

站点使用原生 HTML、CSS 和 ES Module，没有前端构建步骤。推送到 `main` 后由 GitHub Actions 更新数据并部署到 GitHub Pages。

- 主页：https://sysyqy.github.io/
- 文库：https://sysyqy.github.io/papers.html
- 首篇原理长文：https://sysyqy.github.io/paper.html?slug=site-architecture

## 页面与功能

主页从上到下包含这些内容：

- **首屏名片**：签名、两行箴言、头像、GitHub 统计以及随本地时间变化的全屏天空背景；统计 6 格与标题采用双主题差异化呈现（浅色为暖纸手账格、深色为暗夜星图仪）。同步内联脚本确保跨页切换底色瞬间对齐，不出现白闪黑。
- **活跃动态与近期实况**：近一年贡献热力图、近 30 天公开动态趋势、常用语言、近期开发动态与右侧实况卡；两侧卡片采用定高内部滚动设计，收起态完整展示 4 条动态和 3 条实况，点击「展开」不会把下方「这些年」板块往下推。
- **这些年、摄影集与全部相册**：`timeline` 时间轴；纯 2D 水平原比例摄影长廊，支持分类筛选、跟手拖拽、滚轮切换、自动轮转与首尾无缝循环；「全部相册」弹窗支持按时间月份分段、按分类筛选、最短列拼图瀑布流、离线矢量地图相册和地点筛选；灯箱支持缩放、平移、拖拽和拍摄参数展示。当前收录 189 张照片，风光人文 156 张、鸟类摄影 33 张。
- **我的频道**：YouTube、哔哩哔哩、小红书、抖音四张平台头卡，使用本地头像与频道简介（小红书保留包含 138 粉丝的历史快照）。
- **开源项目**：2×2 卡片网格按分类展示公开仓库的语言、协议、星标、分支与更新时间；有主页的项目使用本地预览图（其中 `watch-echo` 使用隔离示例数据手动截图并受 `MANUAL_PREVIEWS` 保护）。每张精选项目卡内置轻量可交互小演示。
- **文库**：主页底部保留一张文库文章横卡（页内锚点 `#library`），完整列表在 `docs/papers.html`；通用长文阅读器 `docs/paper.html`（默认 `?slug=site-architecture`）采用居中双列、贴左细线轻目录、已读进度与深浅自适应按钮，桌面宽屏下滑时顶栏平滑收起并移入左侧竖向停靠栏。

天空背景不动用定位权限，也不请求外部接口：按系统时区映射代表经纬度，计算太阳高度与昼夜阶段、银道面倾角，按 60 秒低频刷新，切到后台自动暂停。银河与星点完全采用轻盈矢量与纯 CSS 渐变构造，8 个流星节点在全屏多分区之间随机交错划过，浅色模式下保留温和的晴空与晨昏层次。2026–2060 年日食本地表共 79 条，在对应日期与顶栏开关联动。预览参数：

| 参数 | 用途 |
| --- | --- |
| `?sky=dawn` / `noon` / `dusk` / `night` | 朝霞、白昼、晚霞、夜晚 |
| `?sky=light-night` | 浅色模式下的温和月雾入夜 |
| `?sky=milkyway` | 深色夜空银河与三档星点 |
| `?sky=geminids` | 双子座流星雨极大档位 |
| `?sky=solar-eclipse` | 日食顶栏开关场景 |

## 架构与规范

- `docs/ARCHITECTURE.md`：样式与脚本模块边界、设计变量、性能约定、改完必测清单，以及新增文章的 3 步流程。
- `docs/SKY_PRINCIPLE.md`：天空系统的计算口径、日月食数据来源、误差边界与流星调度规则。
- `AGENTS.md`：仓库维护与提交约定。

### 前端结构

- **样式 10 个模块**：`tokens`、`base`、`topbar`、`liquid`、`sections`、`gallery`、`timeline`、`sky`、`project-demo`、`papers`。主页加载除 `papers` 外的 9 个，文库页与阅读页使用 `tokens`、`base`、`topbar`、`liquid`、`papers`。
- **脚本 17 个模块**：主页入口 `main.js` 按顺序使用 `state`、`utils`、`theme`、`sky`、`topbar`、`liquid`、`activity`、`gallery`、`album`、`timeline`、`map-album`、`lightbox`、`social-projects`；文库页面的壳与页面逻辑拆在 `library-shell`、`papers`、`paper`。文库页面不加载主页脚本。
- **设计变量**：颜色、圆角、玻璃、阴影和动效曲线统一放在 `docs/css/tokens.css`。`html[data-theme="dark"]` 只覆盖变量，其他 CSS 不写主题色字面量，不使用 `!important`、`transition: all` 或静态 `will-change`。
- **内容与数据**：`docs/content.json` 保存个人信息、频道、摄影集索引和 `timeline` 节点；`docs/data/` 保存活动快照、频道快照、项目预览索引、离线地图轮廓、文库索引 `papers.json` 与文章正文 `papers/<slug>.json`。
- **本地资源**：`docs/fonts/` 存放裁剪后的 Caveat 签名、Newsreader 拉丁字母与首屏箴言字体子集（woff2）；全站中文标题与正文统一使用系统无衬线栈；`docs/assets/paper-grain.png` 提供静态纸感纹理；不请求 Google Fonts 或外部 CDN。
- **Service Worker**：`docs/sw.js` 对 HTML、CSS、JS、JSON 走网络优先、断网回退缓存；缩略图、字体和照片走有容量上限的缓存优先；升级版本号会清理旧壳缓存。

### 自动同步与降级

- `.github/workflows/pages.yml`：推送到 `main`、每 2 小时定时（cron `17 */2 * * *`，错开整点以降低 GitHub Actions 调度延迟或被丢弃的概率）、手动触发和 `repository_dispatch` 时运行。构建阶段先执行 `scripts/update-activity.py`，再用 `GITHUB_TOKEN` 刷新公开贡献与仓库快照，随后部署 `docs/`。这份刷新只写进构建产物，不回写仓库里的 `docs/data/activity.json`，仓库那份是上次手动提交的旧快照，线上以 Pages 部署产物为准。贡献日期统一按东八区聚合。
- `.github/workflows/update-channels.yml`：每天 UTC 20:00（东八区次日 04:00）运行 `scripts/update-channels.py`，从 YouTube、哔哩哔哩、小红书、抖音抓取频道数据，只提交 `docs/data/channels.json` 的变化。单个平台失败、为空或拿不到有效数字时保留上一次有效快照，不写入 0 或空值。
- `.github/workflows/update-previews.yml`：每周 UTC 周日 19:30（东八区周一 03:30）运行 `scripts/update-previews.py`，用无头浏览器给项目主页截 1280×800 预览图，压成不超过 120KB 的 WebP，写入 `docs/assets/previews/` 与 `docs/data/previews.json`。
- 前端启动时先吃本地 `activity.json` 快照，再向 GitHub 公开接口拉取更新；遇到 `403`、`429` 或网络失败时停止继续请求并沿用缓存或快照，不弹错误框。页面可见时每 10 分钟静默重拉一次 `data/activity.json`，从后台切回标签页且距上次超过 10 分钟时也补拉一次；快照的 `updatedAt` 与贡献总数没变就不重绘界面。`data/*.json` 在 Service Worker 里走网络优先（`cache: "no-cache"` 跳过 HTTP 缓存），断网才回退缓存，保证打开页面和点刷新都拿到线上最新版本。频道区域只展示已同步的本地频道数据。

### 发一篇新论文或原理文

不需要改页面壳代码，按三步走：

1. 在 `docs/data/papers/<slug>.json` 写正文，按 `sections` 数组放章节，块类型支持 `p`、`h3`、`ul`、`note`、`code`、`table`、`figure`。
2. 在 `docs/data/papers.json` 的 `papers` 数组追加一条索引，填写 `slug`、`title`、`subtitle`、`category`、`date`、`readMinutes`、`summary`、`tags`、`coverAccent` 与 `contentFile`。
3. 本地打开 `papers.html` 与 `paper.html?slug=<slug>` 检查文章卡、目录自动解析、阅读进度和上一篇/下一篇接续；文库分类胶囊会按现有文章分类自动生成。

字段格式与写作约定见 `docs/ARCHITECTURE.md` 的《如何发布一篇新论文或原理文》。

## 目录结构

```text
.
├── .github/
│   └── workflows/
│       ├── pages.yml              # 定时同步活动数据并部署 docs/ 到 GitHub Pages
│       ├── update-channels.yml    # 每日同步四平台频道数据到 channels.json
│       └── update-previews.yml    # 每周无头截图更新项目预览 WebP
├── docs/                          # GitHub Pages 发布目录
│   ├── .nojekyll                  # 关闭 GitHub Pages 的 Jekyll 处理
│   ├── 404.html                   # 404 页面
│   ├── ARCHITECTURE.md            # 模块边界、性能约定、测试清单与发文流程
│   ├── SKY_PRINCIPLE.md           # 天空与日月食计算口径
│   ├── content.json               # 个人资料、频道与摄影集索引
│   ├── index.html                 # 主页结构、元信息与弹层
│   ├── paper.html                 # 通用长文阅读页（?slug=site-architecture）
│   ├── papers.html                # 文库列表页
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── sw.js                      # Service Worker 分层缓存
│   ├── assets/
│   │   ├── apple-touch-icon.png
│   │   ├── avatar.png
│   │   ├── favicon.png
│   │   ├── og-cover.png
│   │   ├── paper-grain.png
│   │   ├── previews/
│   │   │   ├── afterglow.webp
│   │   │   ├── ai-workflow.webp
│   │   │   ├── livephoto.webp
│   │   │   └── watch-echo.webp
│   │   └── sky/
│   │       └── milkyway.webp           # 银河图片图层
│   ├── avatars/                   # bilibili / douyin / xiaohongshu / youtube
│   ├── css/
│   │   ├── base.css
│   │   ├── gallery.css
│   │   ├── liquid.css
│   │   ├── papers.css
│   │   ├── project-demo.css
│   │   ├── sections.css
│   │   ├── sky.css
│   │   ├── timeline.css
│   │   ├── tokens.css
│   │   └── topbar.css
│   ├── data/
│   │   ├── activity.json          # 贡献、趋势、语言、仓库与动态快照
│   │   ├── channels.json          # 四平台频道同步快照
│   │   ├── map-geo.json           # 离线地图世界陆地与中国省级轮廓
│   │   ├── papers.json            # 文库文章索引
│   │   ├── previews.json          # 项目预览图索引
│   │   └── papers/
│   │       └── site-architecture.json
│   ├── fonts/
│   │   ├── caveat-sig.woff2
│   │   ├── newsreader-latin-subset.woff2
│   │   └── serif-cn-subset.woff2
│   ├── js/
│   │   ├── activity.js
│   │   ├── album.js
│   │   ├── gallery.js
│   │   ├── library-shell.js
│   │   ├── lightbox.js
│   │   ├── liquid.js
│   │   ├── main.js
│   │   ├── map-album.js
│   │   ├── paper.js
│   │   ├── papers.js
│   │   ├── sky.js
│   │   ├── social-projects.js
│   │   ├── state.js
│   │   ├── theme.js
│   │   ├── timeline.js
│   │   ├── topbar.js
│   │   └── utils.js
│   └── photos/
│       ├── bird/                  # 鸟类摄影大图 33 张
│       ├── Photography/           # 风光人文大图 156 张
│       └── thumbs/
│           ├── bird/              # 对应缩略图 33 张
│           └── Photography/       # 对应缩略图 156 张
├── scripts/
│   ├── import_photos.py           # 三重查重、脱敏压缩并写入索引
│   ├── photo_hashes.json          # 脱敏照片指纹映射
│   ├── update-activity.py         # 拉取 GitHub 公开数据写入 activity.json
│   ├── update-channels.py         # 抓取四平台频道数据并保底合并
│   └── update-previews.py         # 无头截图生成项目预览图
├── .gitignore
├── AGENTS.md
└── README.md
```

原图待导入目录、`raw` 目录与本地防重台账目录已由 `.gitignore` 排除，不进入仓库。

## 本地预览

在仓库根目录运行：

```bash
python -m http.server 8080 -d docs
```

然后打开 http://localhost:8080/、http://localhost:8080/papers.html 或 http://localhost:8080/paper.html?slug=site-architecture。不要直接双击 HTML 用 `file://` 打开：浏览器会拦截 `fetch` 读取 `content.json`、`data/*.json` 与 ES Module 加载。

## 照片导入与隐私

新照片放入默认待导入目录（`iCloud 照片`）或其他目录后运行：

```bash
# 只预览查重、年份筛选与处理结果，不写入文件
python scripts/import_photos.py --dry-run

# 确认后正式导入，默认按 iCloud 目录推断为风光人文并只导入 2024 年及以后
python scripts/import_photos.py --category 风光人文

# 鸟类摄影单独指定分类
python scripts/import_photos.py <待导入目录> --category 鸟类摄影
```

拍摄日期现状：`docs/content.json` 当前 189 张照片中 138 张有拍摄日期（2024 年 26 张、2025 年 75 张、2026 年 37 张，含 `photo-02` 的 `2025-10-03`），其余 51 张（33 张鸟类摄影 + 18 张风光人文）因原图缺少 EXIF 拍摄日期未计入按年时间轴，但在摄影长廊与全部相册中仍正常展示。

脚本按原始文件名（不区分大小写、兼容扩展名变化）、SHA-256 与 64 位 dHash 三重查重，重复项跳过；读取拍摄时间与原始 GPS 后，只把位置脱敏为城市/区县或公开景点名称及中心坐标写入 `docs/content.json`；导出纯 RGB WebP，大图长边不超过 2400px、单张不超过 1MB，缩略图长边不超过 960px、单张不超过 200KB，并彻底清除 EXIF、GPS 与 XMP。本地防重台账 `local_photo_dedup/PHOTO_DEDUP_LOG.md` 与 `dedup_index.json` 只留本机；仓库内 `scripts/photo_hashes.json` 只保存脱敏指纹。

## 兼容性与许可

- 桌面与手机响应式；支持浅色与暖暗夜主题、跟随系统主题、`prefers-reduced-motion`，以及键盘操作：`Esc` 关闭弹层、`T` 切换主题、方向键切换照片、阅读器目录跳转。
- 改动样式或脚本前读 `docs/ARCHITECTURE.md`，并按其中的防回退清单检查；每次改完运行 `node --check docs/js/*.js` 与 `python -m py_compile scripts/*.py`。
- 仓库没有单独的 LICENSE 文件；摄影作品、个人文案、头像与频道素材版权归作者所有，未经许可请勿转载或用于商业用途。