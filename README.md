# sysyqy.github.io

`sysyqy` 的个人主页静态站点，线上地址：https://sysyqy.github.io/

页面使用原生 HTML、CSS 和 JavaScript，没有前端构建步骤。推送到 `main` 后由 GitHub Actions 部署到 GitHub Pages，并按计划同步 GitHub 公开数据。

## 页面模块

按页面从上到下的顺序，当前包含 6 个板块：

- **首屏名片**：展示签名、简介、头像与 GitHub 统计（星标、提交、项目、年度贡献、分支、关注者）。
- **活跃动态与近期实况**：近一年贡献热力图、近 30 天公开动态趋势、常用代码语言、近期开发动态，以及跟随公开仓库最近更新时间的「近期实况」。
- **关于我与技术工具**：三张可原地展开的介绍卡片（摄影、小工具、笔记），下方是 6 项工具与技能切换及对应详情。
- **摄影集与全部相册**：3D 叠卡轮播，支持分类筛选（全部 / 鸟类摄影 / 风光人文）、滚轮与拖拽切换、自动轮转、胶片缩略图、全部相册墙（当前 46 张）和显示拍摄参数的灯箱。
- **我的频道**：YouTube、哔哩哔哩、小红书、抖音四个外部频道卡片，显示账号名与公开简介。
- **开源项目**：按分类展示公开仓库的语言、协议、星标、分支、更新时间与体积；有独立线上主页的项目使用本地预览图，其余仓库显示统一的代码头图，支持点击卡片打开仓库或单独打开「在线演示 / 源码」。

## 技术架构与数据流

- **静态前端**：`docs/index.html` 负责页面结构，`docs/style.css` 负责样式、深浅主题与响应式布局，`docs/app.js` 负责内容渲染、主题切换、摄影集交互和 GitHub 数据同步。
- **内容配置**：`docs/content.json` 保存个人资料、关于我 3 张卡片、频道卡片、技能列表和摄影集索引。页面启动时读取该文件，读取失败时沿用 `app.js` 内置的兜底内容。
- **本地字体**：`docs/fonts/` 存放裁剪后的 Caveat、思源宋体子集和 Newsreader 拉丁子集（woff2），由 `@font-face` 引用并预加载，不请求 Google Fonts。
- **摄影集双轨资源**：`docs/photos/bird/` 与 `docs/photos/Photography/` 存放大图（长边不超过 2400px、单张不超过 1MB）；`docs/photos/thumbs/` 下对应目录存放同名缩略图（长边不超过 960px、单张不超过 200KB）。图片均为 WebP，路径和宽高记录在 `docs/content.json` 的 `gallery` 中。
- **数据同步脚本**：`scripts/update-activity.py` 通过 GitHub GraphQL API 和公开 REST 接口生成 `docs/data/activity.json`，包含贡献热力图、近 30 天趋势、语言分布、公开仓库快照和近期动态；`scripts/import_photos.py` 在本地完成新照片查重、元数据清洗、压缩与索引追加。
- **自动部署**：`.github/workflows/pages.yml` 在推送到 `main`、定时计划、手动触发和 `repository_dispatch` 时运行，先执行 `python3 scripts/update-activity.py`，再把 `docs/` 上传为 Pages 产物并部署。

## 目录结构

```text
.
├── .github/
│   └── workflows/
│       └── pages.yml              # 定时同步数据并部署 docs/ 到 GitHub Pages
├── docs/                          # GitHub Pages 发布目录
│   ├── index.html                 # 页面结构、元信息与弹层
│   ├── style.css                  # 全站样式、深浅主题与响应式布局
│   ├── app.js                     # 内容渲染、交互、实时数据与缓存降级
│   ├── content.json               # 个人资料、关于我、频道、技能与摄影集配置
│   ├── data/
│   │   └── activity.json          # 贡献热力图、趋势、语言、仓库与动态快照
│   ├── fonts/
│   │   ├── caveat-sig.woff2       # 首屏签名与口号字体子集
│   │   ├── serif-cn-subset.woff2  # 中文箴言思源宋体子集
│   │   └── newsreader-latin-subset.woff2
│   ├── photos/
│   │   ├── bird/                  # 鸟类摄影大图（bird-01.webp 起）
│   │   ├── Photography/           # 风光人文大图（photo-01.webp 起）
│   │   └── thumbs/
│   │       ├── bird/              # 鸟类摄影缩略图
│   │       └── Photography/       # 风光人文缩略图
│   ├── assets/
│   │   ├── avatar.png             # 站点头像
│   │   ├── favicon.png            # 站点图标
│   │   ├── apple-touch-icon.png   # iOS 主屏图标
│   │   └── previews/
│   │       ├── afterglow.webp     # afterglow 主页本地预览图
│   │       └── ai-workflow.webp   # ai-workflow 主页本地预览图
│   ├── avatars/                   # 早期频道头像文件，页面当前未引用，暂保留
│   ├── .nojekyll                  # 关闭 GitHub Pages 的 Jekyll 处理
│   ├── robots.txt
│   └── sitemap.xml
├── scripts/
│   ├── update-activity.py         # 拉取 GitHub 公开数据并写入 activity.json
│   └── import_photos.py           # 查重新照片、清洗 EXIF 并生成 WebP 与索引
├── .gitignore
└── README.md
```

## 本地预览

在仓库根目录运行：

```bash
python -m http.server 8080 -d docs
```

然后打开 http://localhost:8080/ 。不要直接双击 `docs/index.html` 用 `file://` 打开：浏览器会拦截页面通过 `fetch` 读取 `content.json`、`data/activity.json` 等本地文件的请求，页面只能退回内置文案，也看不到照片索引与活动数据。

## 内容维护与新增照片

页面文案与配置集中在 `docs/content.json`，顶层的 `_如何修改` 字段也写明了各字段格式。修改后保存并推送到 `main` 即可触发自动部署；本地预览时刷新页面就能看到变化。

- `profile`：签名、口号、两行箴言与简介。
- `about`：3 张卡片（`photography`、`tools`、`notes`），可填 `title`、`desc`、`intro`、`icon` 以及各自的 `directions`、`awards`、`topics`、`link`。
- `socials`：4 个频道卡片的 `brand`、`name`、`handle`、`url`、`desc`；页面不读取头像字段。
- `skills`：6 项工具与技能的 `name`、`cat`、`desc`、`chips`。
- `gallery`：每张照片的 `src`、`category`、`title`、实际宽高 `w` / `h`，以及可选的 `exif` 拍摄参数。

新增摄影作品时，把待导入的原图放进一个目录，使用 `scripts/import_photos.py` 处理（需要 Python 3 与 Pillow）：

```bash
# 先预览查重与处理结果，不写入任何文件
python scripts/import_photos.py photos-to-import --category 鸟类摄影 --dry-run

# 确认后正式导入，自动生成大图与缩略图并追加到 docs/content.json
python scripts/import_photos.py photos-to-import --category 鸟类摄影
python scripts/import_photos.py photos-to-import --category 风光人文
```

脚本参数说明：

- `source_dir`：待导入的原图目录，支持 `jpg`、`jpeg`、`png`、`webp`、`tif`、`tiff`、`bmp`。
- `--category`：`鸟类摄影` 或 `风光人文`（也支持 `bird`、`Photography` 等别名；不填时按来源目录名推断）。
- `--dry-run`：只输出查重和处理预览，不写入文件，也不修改 `content.json`。
- `--similar-threshold`：dHash 近似判定阈值，范围 0–64，默认 6，数值越小越严格。
- `--docs`：站点 `docs` 目录，默认使用脚本上一级的 `docs`。

脚本会先用文件 SHA-256、dHash 与灰度指纹对已有照片和本次待导入照片查重，重复项直接跳过；随后按 `bird-XX` / `photo-XX` 的编号规则生成 `docs/photos/<分类>/` 大图与 `docs/photos/thumbs/<分类>/` 缩略图，并追加到 `content.json`。脚本不会删除原图目录。

## 自动同步与接口降级

`.github/workflows/pages.yml` 的定时配置是 `cron: "0 */3 * * *"`，即**每 3 小时**（UTC 每个 3 小时的第 0 分钟）触发一次；同时支持 `main` 分支推送、`workflow_dispatch` 手动触发和 `repository_dispatch`。每次构建都会用仓库自带的 `GITHUB_TOKEN` 运行 `scripts/update-activity.py`，刷新后的 `docs/data/activity.json` 随页面一起部署（实际开始时间以 GitHub Actions 调度队列为准）。

`scripts/update-activity.py` 的取数顺序：

- 有 Token 时优先使用 GraphQL 获取贡献日历、近 30 天趋势、常用语言与个人资料；再用公开 REST 接口分页获取全部公开仓库和近期公开动态。
- GraphQL 失败时保留已有贡献历史，改用公开 REST 接口更新仓库与动态；公开 events 接口不可用或受限时，改用各仓库的 `commits.atom` 汇总并清洗提交标题；没有 Token 时同样走公开 REST 与 `commits.atom`。
- 所有事件标题在写入前都会去掉规范前缀并过滤内部词语，避免不适合公开的提交标题出现在页面上。

前端加载时先用本地 `data/activity.json` 快照渲染热力图与项目列表，再在后台向 GitHub 公开 API 拉取最新仓库、用户信息与近期动态：

- 仓库列表与近期动态使用 `localStorage` 缓存 5 分钟，用户信息使用 `sessionStorage` 缓存 60 秒。
- 匿名访问遇到 GitHub API `403` / `429` 限流或网络失败时，停止继续请求并读取仍有效的本地缓存；没有可用缓存时静默回退到 `activity.json` 里的 `recentEvents` 与仓库快照，不弹出错误提示。
- 点击「开源项目」旁的刷新按钮会忽略缓存强制拉取一次；若仍然无法访问 GitHub，则展示本地同步快照并给出简短提示。

## 照片处理与隐私说明

`scripts/import_photos.py` 只处理图片像素与白名单中的 6 项公开拍摄参数：

- 按 EXIF 方向校正后转换到 sRGB，并重新生成纯 RGB 的 WebP 图像，原文件中的 EXIF、XMP、GPS、相机序列号、作者与版权等字段不会写入输出文件。
- 仅从原图读取相机型号（Make + Model）、镜头、焦距、光圈、快门和 ISO 六项，保存到 `content.json` 的 `exif` 用于灯箱展示。
- 大图最长边限制为 2400px、体积不超过 1MB；缩略图最长边限制为 960px、体积不超过 200KB；通过自适应质量压缩在限制内保持画质。
- 仓库内的 92 张摄影图片（46 张大图与 46 张缩略图）均为纯 RGB WebP，不携带 EXIF 信息。

## 兼容性与许可

- 桌面与移动端均有响应式布局，支持浅色 / 深色主题、跟随系统主题、`prefers-reduced-motion` 减少动效，以及键盘操作（`Esc` 关闭弹层、左右方向键切换照片、`T` 切换主题）。
- 仓库未附带单独的 LICENSE 文件；页面中的摄影作品、个人文案、头像与频道素材版权归作者所有，未经许可请勿转载或用于商业用途。