# 前端结构与维护说明

这个仓库没有打包器，也不需要安装前端依赖。`docs/` 直接作为 GitHub Pages 的发布目录，页面用原生 HTML、CSS 和 ES Module 运行。本地预览必须通过 HTTP 服务打开（例如 `python -m http.server 8080 -d docs`），直接双击 `index.html` 会因为浏览器的 `file://` 跨源限制读不到 `content.json` 和 `data/activity.json`。

维护与提交规则见根目录 `AGENTS.md`，本文件只说明模块边界与架构约定。

## 目录与职责

### 样式模块 `docs/css/`

`docs/index.html` 按下面顺序引入前 8 个样式模块；`docs/papers.html` 与 `docs/paper.html` 引入 `tokens.css`、`base.css`、`topbar.css`、`liquid.css` 与 `papers.css`，同样带同一个 `?v=` 版本戳：

- `tokens.css`：全站唯一的设计变量表。浅色、深空暗夜配色、液态玻璃变量、圆角阶梯 `--radius-*`、动效时长阶梯 `--motion-fast: 180ms` / `--motion-mid: 280ms`、动效曲线 `--ease-*`、阴影与组件细部变量都放在这里；`html[data-theme="dark"]` 只在这里改主题色。改动边界：新增或调整颜色、圆角、玻璃、阴影、曲线时改这个文件，不要把色值写进别的 CSS。
- `base.css`：基础重置、`@font-face`（`../fonts/`）、纸感背景 `.ambient-glow`（平铺 `../assets/paper-grain.png`）、`scrollbar-gutter: stable`、`overflow-x: clip`、`.reveal` 和减弱动效类规则。改动边界：全局排版、字体路径、页面底色、滚动条行为。
- `topbar.css`：顶栏、桌面与手机导航、滚动进度条、日夜拨钮、View Transitions 圆形扩散、手机回顶按钮。顶栏宽度由 `--topbar-p` 连续驱动，`0–140px` 滚动区间内从舒展宽态平滑收窄到与主内容外框对齐；日夜拨钮由 `--toggle-drag` 驱动按下放大与横向拖滑。切主题瞬间由 `html.theme-vt-running` 暂时关掉导航、弹出层与摄影集轨道的过渡，扩散结束后恢复，并对过渡层上的拨钮连点做坐标接管。改动边界：导航条位置与材质、主题开关样式；连续收缩进度在 `js/topbar.js`。
- `liquid.css`：液态玻璃分段轨道 `.liquid-seg`、透镜 `.liquid-thumb`、按压态 `.is-pressing`、`.is-lens-target` 与落位态 `.is-settling`。改动边界：吸附放大比例、玻璃高光、触控行为（保留 `touch-action: pan-y`）。
- `sections.css`：板块标题、Hero 名片、活跃动态热力图/趋势/语言/近期动态、近期实况、关于我切换面板、频道头卡、开源项目卡片、页脚。页面主内容卡片不使用实时 `backdrop-filter`，统一走 `--content-card-*`；需要真实毛玻璃的只有顶栏、液态透镜、弹出面板、灯箱和少量悬浮控件。
- `gallery.css`：摄影集 2D 水平长廊、缩略图、全部相册拼图瀑布流（按时间年份分段 / 按分类 / 地图相册切换）、苹果照片风格离线矢量地图与图钉/地点胶囊、全屏灯箱缩放和遮罩进出场。改动边界：照片比例、拼图列数/缝隙、地图面板与地点胶囊、灯箱缩放控件、遮罩透明度与动画。
- `timeline.css`：「来时路」横向紧凑时间轴、水平细轴线与节点微光、上下错落卡片、年度照片小卡网格与左右液态玻璃翻页箭头；进场动画与 `prefers-reduced-motion` 兜底。改动边界：时间轴版式、照片小卡与进场节奏。
- `sky.css`：首页固定天空背景 `#sky-layer`，包含两层 `.sky-wash` 天色交叉层、静态星点与 4 个慢呼吸亮点、多层 CSS 渐变银河与银道星点、内联月相 SVG（月海、暗面、月晕与月食红月）、日食/月食微晕、4 个流星节点和页脚提示；浅色入夜走淡月雾浅银蓝灰，深色夜空走午夜蓝黑到暖炭黑渐变。改动边界：天空配色、银河层透明度、月亮位置与尺寸、流星关键帧；计算口径见 `docs/SKY_PRINCIPLE.md`。
- `papers.css`：文库列表页、通用长文阅读页与共享壳样式。全部颜色引用 `tokens.css` 的 `--paper-*` 与通用变量，不写色值字面量，不使用橘红或砖红；包含文库文章卡（左侧蓝灰书脊、纸纤维层、悬停微倾高光）、分类胶囊、聚焦篇目预览、阅读器固定目录、高亮滑块、极细 `scaleX` 进度轨、首字下沉、行内代码、引用块、表格、蓝灰内联 SVG 图解与手机目录抽屉。实时 `backdrop-filter` 只保留在阅读器顶栏和手机端目录抽屉。改动边界：文库与阅读器版式、蓝灰层次、图表样式；颜色令牌统一在 `tokens.css` 的 `--paper-*` 段维护。

### 脚本模块 `docs/js/`

入口是 `index.html` 里的 `<script type="module" src="./js/main.js?v=...">`。

- `state.js`：共享常量（GitHub 用户名、缓存键、每页数量、默认内容）、`state` 对象、`lockPageScroll()` / `unlockPageScroll()`（引用计数 + `scrollbar-gutter` 兼容）以及轻量事件总线 `onAppEvent()` / `emitAppEvent()`。改动边界：跨模块共享状态、滚动锁、缓存键；不要把具体 DOM 渲染写进来。
- `utils.js`：安全存储、分类规则、提交标题清洗（去 `feat:` 等前缀与内部词）、HTML 转义、时间/体积/语言格式化、`prefersReducedMotion()`、`pad2()`、`relativeTime()`、`bindSpotlight()`、`animateNumber()`、`createImagePreloadCache()`（LRU 预加载）、`fetchWithTimeout()`（统一超时并支持合并外部 `AbortSignal`）。改动边界：纯函数和通用工具。
- `theme.js`：读取 URL `?theme=` / 本地保存 / 系统偏好，写 `data-theme`，同步 `meta theme-color`（浅色 `#f3f0ea`、深色 `#0c111b`）、根底色与顶栏安全区底色，协调日夜拨钮（按下放大、横向拖滑切换、未过半回弹、过渡期连点接管）与 View Transitions 圆形扩散；切换期间给根节点挂 `.theme-vt-running`，结束后移除并同步更新开关 `aria-label`。改动边界：主题状态与切换动画；颜色值仍来自 `tokens.css`。
- `sky.js`：天色、月相与银河模块。按 IANA 时区映射代表经纬度，计算太阳高度与昼夜阶段、2026–2060 日月食本地表、三大流星雨日期；用低精度 Meeus 周期项算月球黄经黄纬、月相角与地平坐标，用银道面采样算银河倾角与偏移；每 60 秒刷新一次，切后台或减弱动效时暂停。管理 4 个流星节点的调度、60 秒滑动窗口上限（普通夜 6 道/分、流星雨 22 道/分）、桌面留白区鼠标彩蛋流星、`?sky=` 预览参数与 `window.__sky` 只读调试接口。改动边界：天文近似公式、天空状态与流星调度；样式在 `sky.css`。
- `topbar.js`：全站唯一的 `window` 滚动监听（`passive: true` + `requestAnimationFrame` 合并）。缓存章节位置、摄影集区间与手机导航坐标，按 `scrollY / 140` 计算目标进度并每帧缓动写入 `--topbar-p`，负责顶栏连续收缩、导航高亮、滚动进度和回顶按钮；点击导航后的平滑滚动期间锁定高亮，到达目标或滚轮/触摸/方向键接管才释放；底部判定线随页底平滑抬升。`ResizeObserver` 只在布局变化时重新测量。改动边界：收缩区间、导航高亮、滚动计算；不要在别处再挂 `scroll` 监听。
- `liquid.js`：通用液态玻璃分段控制器 `createLiquidHighlighter(container, pill, itemSelector)`，负责轻点直达、按下放大、拖滑预览、移出回弹与单击抑制；按下时对目标设置指针捕获，`lostpointercapture` 时取消按压。测量结果缓存，只在 `layout:changed`、`ResizeObserver` 回调或 `refresh()` 时重算。改它时所有分段条（顶栏、关于我、技能、摄影集、全部相册、开源项目）会一起生效。
- `activity.js`：读取并合并 `data/activity.json` 快照、公开 GitHub 用户/仓库/事件接口与本地缓存；贡献日期统一按 UTC+8 聚合；渲染贡献热力图、近 30 天趋势、语言条、近期开发动态（清洗标题、折叠滑区），维护右侧「近期实况」并响应刷新。所有 GitHub 请求带 `AbortController` 与递增序号防旧响应回写，DOM 访问做空值保护。改动边界：活动数据、图表、动态列表和折叠状态；不要在这里操作摄影集或主题。
- `about.js`：「关于我」3 张主卡与 6 项技能的切换、固定高度面板、技能详情、关联项目胶囊与液态高亮器刷新；6 项技能片支持方向键与 Home/End 导航，点击关联项目胶囊会滚动到对应开源项目卡片并触发柔和呼吸高亮。改动边界：卡片切换、子切换、焦点与键盘导航；切换后由 `emitAppEvent("reveals:refresh")` 通知入场动画。
- `gallery.js`：摄影集过滤、2D 水平长廊（`translate3d`、首尾各 3 个无缝克隆槽、滑动窗口预挂载与瞬移归位）、指针捕获跟手拖拽、横向滚轮判定（仅在指针位于舞台内且横向分量明显时接管）、空闲轮转、缩略图条、弱网主图优先与预加载包装；`prefers-reduced-motion` 变化时暂停或恢复自动轮转。改动边界：长廊结构、手势、过滤、预加载策略。
- `album.js`：「全部相册」弹窗的打开/关闭过渡、背景 `inert`、按时间倒序年份分段（2026 / 2025 / 2024 / 更早）、按分类筛选、地图相册视图切换、JS 最短列优先拼图瀑布流、缩略图加载占位与滚动锁；同时提供 `openGalleryFromTimeline(src)` 供「来时路」点击照片直达相册并打开灯箱。改动边界：相册弹窗排版与视图切换；照片数据只读，不改 `docs/photos/`。
- `timeline.js`：「来时路」横向时间轴渲染，读取 `content.json` 的 `timeline.nodes`，区分手动里程碑（`date/title/text`）与脚本自动重建的年度照片节点（`autoYear/count/photos`）；支持左右箭头、横向滚轮、鼠标拖拽与触控横向滑动，点击年度小卡调用 `openGalleryFromTimeline()` 打开全部相册并定位对应照片。改动边界：时间轴 DOM 渲染与点击跳转；不写死年份或经历文案。
- `map-album.js`：苹果照片风格离线矢量地图相册。只请求本地 `docs/data/map-geo.json`（世界陆地 + 中国省级轮廓），用 Web Mercator 投影在 SVG 内绘制并支持滚轮缩放、指针拖拽平移、`+ / − / 全图` 44px 按钮与可打断缓动；按视口距离聚合并渲染带缩略图与照片数角标的圆角图钉，同时生成地点快捷筛选胶囊；零外网瓦片请求。改动边界：地图投影、相机、聚合与地点交互。
- `lightbox.js`：全屏灯箱独立列表、渐进升清（先缩略图后 `2400px` 大图 `decode()`）、双击/滚轮/按钮缩放、拖拽平移、手机捏合与双指/单指手势、关闭释放图片引用。改动边界：灯箱查看与缩放；关闭时必须调用 `unlockPageScroll("lightbox")` 并清空媒体节点。
- `social-projects.js`：「我的频道」4 张模拟平台头卡（本地头像、品牌色与小红书徽标）与「开源项目」卡片渲染，按分类筛选、本地预览图、无主页回退、GitHub 快照同步。改动边界：频道卡片与仓库卡片；网络数据由 `activity.js` 提供。
- `main.js`：入口。同步 `html.reduce-motion`、绑定全局快捷键与刷新按钮（在途锁与最短旋转反馈）、按顺序初始化主题/天空/动态折叠/摄影集/相册/时间轴/灯箱/顶栏、拉取 `content.json` 与 `activity.json`、首屏只吃本地缓存与快照、处理 reveal 观察器和窗口尺寸变化，并在安全来源下注册 `sw.js`。改动边界：初始化顺序和跨模块绑定；新模块从这里接入。
- `library-shell.js`：文库两页共用的轻量壳。复用主页的 `sysyqy-theme` 本地存储键与 `?theme=` 参数，写 `html[data-theme]`、根底色与 `meta theme-color`，处理主题开关（含按下放大、横向拖滑与回弹）、跨标签页 `storage`、`pageshow` 恢复与 `T` 键切换；用 `requestAnimationFrame` 合并滚动监听，按 `0–140px` 连续写入 `--topbar-p` 驱动顶栏收缩。不引入主页大模块。
- `papers.js`：文库列表页入口。读取 `data/papers.json`，按已有文章分类生成「全部 + 分类」胶囊并接入液态玻璃高亮器；渲染文章卡与右侧/下方聚焦预览，异步加载正文 JSON 提取章节目录并缓存；在细指针设备上用 `transform` 变量实现悬停微倾与高光，离开、取消或失焦立即复位；不往文库塞占位文章。
- `paper.js`：通用长文阅读器入口。读取 `?slug=`（默认 `site-architecture`），从 `papers.json` 取元信息与上一篇/下一篇，再读取 `contentFile` 渲染正文、首字下沉、代码、提示、表格与内联 SVG 图解；自动生成两位数编号目录，滚动时只更新已读百分比文本、`scaleX` 进度轨、`active` 类与目录高亮滑块的 `transform/height`，滚动期间不读布局；<980px 时目录切换为顶部磨砂抽屉并管理 `inert`、遮罩与 `Esc` 关闭。
- `sw.js`：轻量 Service Worker。HTML/CSS/JS/JSON 走网络优先（断网回退缓存，不卡版本更新）；`photos/thumbs/` 缩略图与本地字体走缓存优先并设容量上限；其余照片走有上限的缓存优先。升级缓存名即可让旧缓存自然淘汰。改动边界：缓存分层、容量上限与离线回退。

模块之间有少量运行时互相调用（`gallery.js`、`album.js`、`lightbox.js` 之间，以及 `activity.js` 与 `social-projects.js` 之间）。这些调用都必须发生在初始化和事件回调之后，不要在模块顶层互相读 DOM；跨模块的布局变化统一走 `onAppEvent("layout:changed")`，内容渲染后统一走 `onAppEvent("reveals:refresh")`。

## 设计变量与性能约定

- 颜色、玻璃、阴影、圆角、动效曲线只写在 `tokens.css`。其他 CSS 文件里不写主题色字面量，也不再为暗色模式单独覆盖组件颜色；暗色通过变量切换。深浅色差异较大时在 `tokens.css` 的 `html[data-theme="dark"]` 补同名字段。
- 禁止用 `!important` 覆盖布局或动效冲突。需要提高优先级时用更具体的上下文选择器或调整声明顺序。
- 页面滚动期间不调用 `getBoundingClientRect()`、`offsetTop` 等布局读取；区间坐标只在 `measureSections()`、`ResizeObserver`、字体就绪和显式 `refresh()` 时更新。滚动回调只做数字比较和类名/`transform` 写入。
- 纸感纹理使用静态 `docs/assets/paper-grain.png` 平铺，不要重新引入全屏 SVG `feTurbulence` 滤镜。
- `backdrop-filter` 只保留在顶栏、液态玻璃滑块、相册/灯箱/弹出层与少量小控件上；内容流的大卡片用半透明底 + 顶部内高光 + 轻阴影（`--content-card-*`）。
- 不要写 `transition: all`，也不要给常驻元素留静态 `will-change`；只对实际参与动画的 `transform` / `opacity` 做过渡。交互时长统一走 `--motion-fast`（180ms，按钮/胶囊反馈）与 `--motion-mid`（280ms，卡片与面板切换），曲线用 `--ease-apple`、`--ease-spring` 或 `--ease-bounce`，不写拖到 500ms 以上的过渡。
- 主题切换靠 View Transitions 圆形扩散承担一次性合成，期间 `html.theme-vt-running` 暂停导航、弹层与摄影集轨道的次级过渡，扩散结束后立即恢复；不要给全页叠加多层实时 `backdrop-filter`、超大阴影或全屏伪元素渐变，也不要在切换时重算滚动区间。
- 液态玻璃、弹窗、灯箱的测量缓存和滚动锁都依赖 `index.html` 中现有的 `id` / `data-*` 钩子。改 DOM 结构时同步检查对应 JS 模块。

## 改完必测的防回退清单

每次改动后至少做下面检查，并在本地 HTTP 服务下用无头浏览器或真机过一遍：

1. 语法检查：`node --check docs/js/*.js`，以及 `python -m py_compile scripts/*.py`。
2. 顶栏滚动：1440×900 下顶部舒展宽约 `1320px`；在 `0–140px` 内宽度按 `--topbar-p` 连续收窄（`y=45/90` 为中间态），滚到 `y=140/220` 落到与主内容外框一致的 `1152px`（1440 与 1280 下左右误差 `<= 1px`），`height` 与 `top` 差值全程保持 `0px`；`html` 与 `body` 的 `overflow-x: clip` 生效，页面无横向滚动条。
3. 弹窗零左偏：桌面 15px 滚动条下打开/关闭「全部相册」与灯箱，`main.getBoundingClientRect().left` 在打开期间与关闭后都不位移（关闭后差值为 `0px`）；导航与主题切换不被滚动锁带偏。
4. 「关于我」零跳动：桌面与手机分别切换 3 张主卡和 6 项技能，`#gallery` 顶部垂直位移必须为 `0px`。
5. 摄影集与相册：2D 长廊无重叠、无白边、无原生滚动条；全部相册总数与 `content.json` 实时一致（当前 189 张：鸟类摄影 33、风光人文 156），默认按拍摄时间倒序分 `2026 / 2025 / 2024 / 更早` 年份段，桌面 4 列 12px 缝、手机 2 列 8px 缝；每张卡片宽高比与 `content.json` 的 `w/h` 一致；网格只请求 `photos/thumbs/`；时间/分类/地图视图与地点筛选切换有平滑过渡；地图视图零外网请求，图钉与地点胶囊可筛选并进灯箱；关闭后 `aria-hidden="true"` 且 `inert`。
5.1 来时路与隐私：`#timeline` 渲染 `2023.01.29` 加入 GitHub 起点与 2024–2026 年度照片节点，横向轨道支持箭头、横向滚轮、拖拽与触控滑动；点击年度照片打开全部相册并定位当前项、打开灯箱，关闭灯箱与相册后页面水平偏移 `0px`、滚动位置还原。`docs/photos/Photography/iCloud 照片/`、`docs/photos/Photography/raw/`、`local_photo_dedup/` 已在 `.gitignore` 锁定，提交前确认 `git status` 不含原图与本地台账。
6. 灯箱：打开先铺缩略图再换 `2400px` 大图，快速连切 5 次不出现空白帧；双击、滚轮、`+ / - / 1:1` 按钮与手机捏合都能缩放，放大后拖拽不越界、手机横向滑动被锁在平移；关闭后媒体节点为空、`img` 引用清空、滚动锁释放。
7. 弱网与数据：本地快照先渲染，GitHub 接口 403/429 时不弹错并回退缓存；开源项目不请求 `opengraph.githubassets.com`；频道头像与小红书三字标正常；控制台 JS 报错 `0`、同源 404 为 `0`。
8. 隐私扫描：提交前扫描改动文件，不能出现本机盘符绝对路径、系统用户目录名、私有邮箱、Token 或 `docs/content.json` 之外的个人敏感信息；确认新交付的 `docs/photos/`、`docs/photos/thumbs/` 成品 WebP 已 100% 剔除 EXIF/GPS 元数据，`docs/content.json` 只保留城市/区县/公开景点中心坐标；原始 `iCloud 照片` 目录与 `local_photo_dedup/` 未进 git；`docs/avatars/` 仍存在。

9. 天空与星夜：`?sky=light-night` 浅色夜晚保持冷白浅银蓝灰底与深色标题；`?sky=milkyway` 深色左右留白能辨出柔和银河与三档星点，正文对比度不低于 4.5:1；`?sky=full-moon` 与 `?sky=crescent` 月相几何明显不同，浅深色切换时月亮 `getBoundingClientRect()` 四向差值为 `0px`；普通夜流星首道在 3.5 秒内出现且 60 秒滑动窗不超过 6 道，低于 `?sky=geminids` 的 22 道上限；`window.__sky.getState()` 不产生控制台报错，整页无 `<canvas>`。

10. 文库：`papers.html` 在 1440×900 与 390×844 浅/深四场景下无橘红残留、无横向溢出，文章卡悬停与点击可打断；`paper.html?slug=site-architecture` 渲染 7 节目录与 3 张内联 SVG，滚动时已读百分比从 `0%` 走到 `100%`、高亮滑块跟手、手机端目录抽屉可开关并支持 `Esc`；主站切主题后进入文库两页瞬间同步、不闪白；主页顶栏「文库」为页内锚点 `#library`，在 `y=0→140` 连续收缩并与主内容外框对齐、高度差 `0px`，关于我切换时 `#gallery` 位移 `0px`；控制台报错与同源 404 均为 `0`。

四套基本视口：`1440×900` 浅色/深色、`390×844` 浅色/深色；每套检查横向溢出 `document.documentElement.scrollWidth - clientWidth === 0`。

## 提交记录与文案约定

- 提交标题用简短自然的中文，直接写做了什么，不带 `feat:`、`fix:`、`chore:` 等前缀。例如：`拆分样式与脚本模块，修复滚动卡顿并重调暗夜视觉`。
- 不写内部流程用语、排障术语或营销腔套话。提交说明和文档只写改动范围、原因与验证方式。
- 代码注释保持短句，解释为什么这么做，不复述代码本身。
- 面向访客的文案（`index.html`、`content.json`、`README.md`、本文件）保持平实，不出现本机路径、账号缓存键、调试开关和未证实的描述。

## 资源与脚本边界

- `docs/content.json`：个人资料、关于我 3 张卡片、4 个频道、6 项技能、摄影集索引与 `timeline` 时间轴节点（字段说明见文件内的 `_如何修改`）；页面读取失败时由 `state.js` 的 `DEFAULT_CONTENT` 兜底。`timeline.nodes` 手动文字节点直接追加 `{"date":"2022","title":"标题","text":"一句事实描述"}`；带 `autoYear` 的年度照片节点由导入脚本按实际导入年份自动重建，不要手改 `photos` 数组。
- `docs/data/map-geo.json`：离线地图相册使用的极简世界陆地与中国省级轮廓矢量（约 47KB，零外网瓦片依赖）。
- `docs/data/activity.json`：由 `scripts/update-activity.py` 生成，含贡献热力图、30 天趋势、语言、仓库快照和近期动态；贡献按东八区（Asia/Shanghai）日期聚合，公开贡献图不包含私有仓提交。
- `docs/data/channels.json`：由 `scripts/update-channels.py` 同步的 YouTube、哔哩哔哩、小红书、抖音频道快照；平台失败或字段缺失时保留上一条有效记录，不写 0 或空值。
- `docs/data/previews.json` 与 `docs/assets/previews/`：由 `scripts/update-previews.py` 用无头浏览器截图并压缩生成的 WebP 预览（单张不超过 120KB），记录仓库名、文件路径与更新时间；没有预览图的项目回退到统一代码头图。
- `docs/data/papers.json` 与 `docs/data/papers/<slug>.json`：文库索引与正文彻底解耦。索引一条记录对应文库一篇文章，字段为 `slug`、`title`、`subtitle`、`category`、`date`、`readMinutes`、`summary`、`tags`、`coverAccent`、`contentFile`；正文文件包含 `slug`、`title`、`subtitle`、`summary`、`tags`、`sections`。`category` 可自由新增分类，文库胶囊只按现有文章分类生成，不渲染空分类。
- `docs/photos/`：大图与 `photos/thumbs/` 缩略图；页面从 `content.json` 读取 `src`、`w`、`h` 和可选 `takenAt`、`year`、`location`、`coords`、`exif`，不要在前端脚本里写死照片列表。
- `docs/avatars/`：频道头像（YouTube、哔哩哔哩、小红书、抖音 `avatars/douyin.webp`，页面带版本参数，替换同名文件后同步更新 `?v=` 即可生效）。
- `docs/assets/`：站点图标、头像、项目本地预览图 `previews/` 与静态纸纹 `paper-grain.png`。
- `docs/fonts/`：Caveat、思源宋体中文子集与 Newsreader 拉丁子集，均为本地 woff2，不请求外部字体。
- `scripts/import_photos.py`：新照片查重、EXIF 白名单清洗、压缩与索引追加。以后追加照片只需把静态照片（JPG/JPEG/PNG/HEIC/HEIF/WebP，实况视频 `.mov/.mp4` 自动跳过）放进 `docs/photos/Photography/iCloud 照片/`，先 `python scripts/import_photos.py --dry-run` 预览，再正式运行 `python scripts/import_photos.py`；脚本按原始文件名（不区分大小写、兼容扩展名变化）、SHA-256、dHash 三重防重，命中即跳过；读取拍摄时间与原始 GPS 后仅把位置模糊为城市/区县/公开景点名称与中心坐标写入 `content.json`，随后 100% 清除导出 WebP 的 EXIF/GPS。本地台账在 `local_photo_dedup/PHOTO_DEDUP_LOG.md`（配 `dedup_index.json`，已 gitignore，仅本机留存原始文件名与指纹），脱敏指纹映射同步写入 `scripts/photo_hashes.json` 供下次比对；`timeline` 年度照片节点自动按实际年份重建。

## 如何发布一篇新文章

阅读页不绑定具体文章，文库、分类、目录、阅读时长和上一篇/下一篇都由数据驱动。发布新内容按下面 3 步：

1. 新建 `docs/data/papers/<slug>.json`，文件名使用小写字母、数字和短横线。顶层写 `slug`、`title`、`subtitle`、`summary`、`tags`、`sections`；每个章节包含 `id`、`number`（两位字符串如 `08`）、`title` 与 `blocks` 数组。块类型支持 `p`（段落）、`h3`（小节标题）、`ul`（`items` 字符串数组）、`note`（`title` + 允许少量 HTML 的 `html`）、`code`（`code`）、`table`（`head` 与二维 `rows`）、`figure`（`id`、`title`、`svg`、`caption`）。
2. 在 `docs/data/papers.json` 的 `papers` 数组追加一条索引，填写 `slug`、`title`、`subtitle`、`category`、`date`（`YYYY-MM-DD`）、`readMinutes`、`summary`、`tags`、`coverAccent`（蓝灰色系十六进制，如 `#426b93`）与 `contentFile`（如 `data/papers/<slug>.json`）。分类可写 `网站原理`、`工程笔记`、`论文与研究` 或其他新名称，文库胶囊会自动收录已有分类。
3. 打开 `papers.html` 检查文章卡、分类筛选与聚焦章节预览，再打开 `paper.html?slug=<slug>` 检查目录编号、高亮滑块、已读进度、手机目录抽屉和底部上一篇/下一篇。新文章前后关系按 `papers` 数组顺序自动串联，页码 `NO.` 与首页编号自动递增，不需要改 `paper.html`、`papers.html` 或 JS。

写作时保持平实：写清设计取舍、真实数据与已知局限，不用感叹号煽情，不堆营销词；内联 SVG 只用 `paper-figure-svg` 现有的 `fig-*` 类名与 CSS 变量，保证浅色与深色主题同时可读。改完按“改完必测的防回退清单”第 10 项复查并递增相关 `?v=` 版本戳。
