# sysyqy.github.io

`sysyqy` 个人主页（GitHub Pages）：https://sysyqy.github.io/

## 主要功能

- **实时项目与数据**：自动同步 GitHub 公开项目、Stars、Forks、Issues、仓库体积、开源协议与最近更新时间；点项目卡片打开项目主页，点右下角 `GitHub 源码` 打开代码仓库。
- **活跃热力图与趋势曲线**：展示近一年 53 周贡献热力图、近 30 天贡献曲线与常用代码语言占比，由 GitHub Actions 每 12 小时自动刷新。
- **个人内容可随时自编辑**：简介、签名、关于我卡片与技能说明独立保存在 `docs/content.json`，网页端直接修改提交即可自动生效。

## 目录结构

- `docs/index.html`：主页静态源码（浅/深双主题 + 静态纸感微光背景）
- `docs/content.json`：个人资料、关于我与技能文案配置（可直接修改）
- `docs/data/activity.json`：近一年贡献热力图、曲线、语言占比与项目快照
- `scripts/update-activity.py`：从 GitHub GraphQL API 同步活跃数据的脚本
- `.github/workflows/pages.yml`：定时刷新数据并部署到 GitHub Pages 的工作流
- `PROGRESS.md` / `ISSUES.md`：项目推进记录与问题追踪
