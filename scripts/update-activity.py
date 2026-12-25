#!/usr/bin/env python3
"""同步 GitHub 公开数据到 docs/data/activity.json。

- 有 GITHUB_TOKEN 时：拉取 GraphQL 贡献热力图、趋势曲线、语言分布与公开项目快照；
- 任意情况下（含本地无 Token）：通过公开 REST 接口拉取全部公开仓库；REST 限流时改用各仓库 commits.atom
  汇总跨仓库公开动态并清洗提交标题，写入 activity.json 供前端即时渲染与国内秒开使用。
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from html import unescape
from pathlib import Path
from urllib.parse import quote, urlparse

USERNAME = os.environ.get("GH_USERNAME", "sysyqy")
CST = timezone(timedelta(hours=8))
EXCLUDE_PROJECTS = {"sysyqy", "sysyqy.github.io"}
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = REPO_ROOT / "docs" / "data" / "activity.json"
EVENTS_LIMIT = 24
MAX_EVENTS_PER_REPO = 10
EVENT_FOLD_WINDOW = timedelta(minutes=45)
COMMIT_PREFIX_RE = re.compile(
    r"^(?:feat|fix|docs|chore|style|refactor|perf|test|build|ci|revert)(?:\([^)]*\))?!?:\s*",
    re.I,
)
# 过滤规则里的内部词用转义写法保存，避免明文留在仓库里
PRIVATE_TITLE_RE = re.compile(
    r"(?:隐私|泄露|\u5907\u4efd\u4f4d\u7f6e|改写历史|遗留问题|取证脚本|第\s*\d+\s*回合|"
    r"版块[一二三四五六\d]+|收官|丝滑化|脱敏|\u9e1f\u5e93|\u0073\u0070\u0061\u0064\u0065)",
    re.I,
)
CLEAN_EVENT_TITLE = "优化页面细节与代码维护"
EVENT_EN_MAP = {
    "initial release": "发布初始版本",
    "initial commit": "创建初始提交",
    "first commit": "创建初始提交",
    "update readme": "更新项目说明",
    "update readme.md": "更新项目说明",
    "add readme": "补充项目说明",
    "sync profile repositories": "同步个人简介仓库列表",
}
EVENT_EN_PREFIX = [
    (re.compile(r"^redesign layout\b", re.I), "重做页面布局、动效与摄影集"),
    (re.compile(r"^add live activity timeline\b", re.I), "新增动态时间线与频道卡片并优化体验"),
    (re.compile(r"^polish topbar scroll motion\b", re.I), "优化顶栏滚动与微交互"),
    (re.compile(r"^align scrolled topbar width\b", re.I), "调整滚动顶栏宽度与卡片对齐"),
    (re.compile(r"^add smooth scroll shrink animation\b", re.I), "为顶栏加入滚动收缩动画"),
    (re.compile(r"^rewrite 3d starfield\b", re.I), "重写星空渲染、天空色调与品牌标识"),
    (re.compile(r"^interactive timeline, settings drawer\b", re.I), "新增交互时间线、设置抽屉、收藏与导出"),
    (re.compile(r"^show real city names on map pick\b", re.I), "优化地图城市名称、影像接缝与防抖"),
    (re.compile(r"^offload globe compute\b", re.I), "将地球计算移至 Web Worker 并优化夜间瓦片"),
    (re.compile(r"^correct raymarch geometry\b", re.I), "修正光线步进几何、降水边界与界面细节"),
    (re.compile(r"^improve weather data accuracy\b", re.I), "提升气象数据精度、星空预渲染与 AQI 分级"),
    (re.compile(r"^import\b", re.I), "导入项目初始文件"),
    (re.compile(r"^update readme\b", re.I), "更新项目说明"),
    (re.compile(r"^add readme\b", re.I), "补充项目说明"),
]

LEVEL_MAP = {
    "NONE": 0,
    "FIRST_QUARTILE": 1,
    "SECOND_QUARTILE": 2,
    "THIRD_QUARTILE": 3,
    "FOURTH_QUARTILE": 4,
}

GRAPHQL_QUERY = """
query($login: String!) {
  user(login: $login) {
    createdAt
    company
    bio
    followers { totalCount }
    following { totalCount }
    repositories(first: 50, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER, orderBy: {field: UPDATED_AT, direction: DESC}) {
      totalCount
      nodes {
        name
        url
        homepageUrl
        description
        isArchived
        stargazerCount
        forkCount
        diskUsage
        createdAt
        pushedAt
        updatedAt
        primaryLanguage { name }
        licenseInfo { spdxId }
        issues(states: OPEN) { totalCount }
        repositoryTopics(first: 12) {
          nodes {
            topic { name }
          }
        }
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      totalPullRequestReviewContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
"""


def fetch_graphql(token: str) -> dict:
    payload = json.dumps(
        {"query": GRAPHQL_QUERY, "variables": {"login": USERNAME}}
    ).encode("utf-8")
    req = urllib.request.Request(
        "https://api.github.com/graphql",
        data=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "sysyqy-site-sync",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if "errors" in data:
        raise RuntimeError(f"GraphQL error: {data['errors']}")
    return data["data"]["user"]


def now_cst() -> datetime:
    return datetime.now(CST)


def today_cst_str() -> str:
    return now_cst().strftime("%Y-%m-%d")


def compute_streaks(days: list[dict], today: str | None = None) -> tuple[int, int, dict]:
    """按 UTC+8 的“今天”裁剪未来日期；当天还没贡献时从昨天往前数连续天数。"""
    today = today or today_cst_str()
    visible = [d for d in days if str(d.get("date") or "") <= today]
    longest = 0
    running = 0
    best = {"date": "", "count": 0}
    for d in visible:
        c = int(d["count"])
        if c > best["count"]:
            best = {"date": d["date"], "count": c}
        if c > 0:
            running += 1
            if running > longest:
                longest = running
        else:
            running = 0

    current = 0
    idx = len(visible) - 1
    if idx >= 0 and visible[idx]["date"] == today and visible[idx]["count"] == 0:
        idx -= 1
    while idx >= 0 and visible[idx]["count"] > 0:
        current += 1
        idx -= 1

    return current, longest, best


def aggregate_languages(nodes: list[dict]) -> list[dict]:
    totals: dict[str, dict] = {}
    for repo in nodes:
        if repo.get("isArchived"):
            continue
        for edge in (repo.get("languages") or {}).get("edges") or []:
            node = edge.get("node") or {}
            name = node.get("name")
            size = int(edge.get("size") or 0)
            if not name or size <= 0:
                continue
            if name not in totals:
                totals[name] = {
                    "name": name,
                    "color": node.get("color") or "#0071e3",
                    "bytes": 0,
                }
            totals[name]["bytes"] += size

    grand = sum(v["bytes"] for v in totals.values())
    if grand <= 0:
        return []
    ranked = sorted(totals.values(), key=lambda x: x["bytes"], reverse=True)[:6]
    return [
        {
            "name": item["name"],
            "color": item["color"],
            "bytes": item["bytes"],
            "pct": round(item["bytes"] * 100.0 / grand, 1),
        }
        for item in ranked
    ]


def build_projects_snapshot(nodes: list[dict]) -> list[dict]:
    projects: list[dict] = []
    for r in nodes:
        name = r.get("name") or ""
        if r.get("isArchived") or name in EXCLUDE_PROJECTS:
            continue
        lic = ((r.get("licenseInfo") or {}).get("spdxId")) or ""
        if lic == "NOASSERTION":
            lic = ""
        topics = [
            t["topic"]["name"]
            for t in ((r.get("repositoryTopics") or {}).get("nodes") or [])
            if (t.get("topic") or {}).get("name")
        ]
        projects.append(
            {
                "name": name,
                "url": r.get("url") or f"https://github.com/{USERNAME}/{name}",
                "homepage": (r.get("homepageUrl") or "").strip(),
                "desc": r.get("description") or "",
                "language": ((r.get("primaryLanguage") or {}).get("name")) or "",
                "stars": int(r.get("stargazerCount") or 0),
                "forks": int(r.get("forkCount") or 0),
                "openIssues": int(((r.get("issues") or {}).get("totalCount")) or 0),
                "sizeKb": int(r.get("diskUsage") or 0),
                "license": lic,
                "updated": (r.get("pushedAt") or r.get("updatedAt") or "")[:10],
                "updatedAt": r.get("pushedAt") or r.get("updatedAt") or "",
                "createdAt": r.get("createdAt") or "",
                "topics": topics,
            }
        )
    projects.sort(key=lambda x: (x["stars"], x["updated"]), reverse=True)
    return projects


def github_get_json(url: str, token: str):
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "sysyqy-site-sync",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def clean_commit_title(raw: str) -> str:
    """剥离规范前缀，过滤或改写内部排障词，并把常见英文模板提交转成自然中文。"""
    text = re.sub(r"\s+", " ", str(raw or "")).strip()
    if not text:
        return ""
    prev = None
    while prev != text:
        prev = text
        text = COMMIT_PREFIX_RE.sub("", text).strip()
    if PRIVATE_TITLE_RE.search(text):
        return CLEAN_EVENT_TITLE
    lower = text.lower()
    if lower in EVENT_EN_MAP:
        return EVENT_EN_MAP[lower]
    for pattern, zh in EVENT_EN_PREFIX:
        if pattern.search(lower):
            return zh
    if not re.search(r"[\u3400-\u9fff]", text):
        if re.match(r"^(update|bump)\b", lower):
            return "更新项目内容"
        if re.match(r"^(add|create|introduce)\b", lower):
            return "补充项目功能"
        if re.match(r"^(fix|resolve|correct)\b", lower):
            return "修复项目问题"
        if re.match(r"^(remove|delete|drop|clean)\b", lower):
            return "清理冗余内容"
        if re.match(r"^(rewrite|redesign)\b", lower):
            return "重写项目功能"
        if re.match(r"^(improve|optimize|polish|refine|tune)\b", lower):
            return "优化使用体验"
        return "更新项目内容"
    return text


def event_time_value(ev: dict) -> float:
    text = str((ev or {}).get("time") or "").strip()
    if not text:
        return 0.0
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return 0.0


def event_time_dt(ev: dict) -> datetime | None:
    text = str((ev or {}).get("time") or "").strip()
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None


def curate_events(items: list[dict], limit: int = EVENTS_LIMIT) -> list[dict]:
    """跨仓库均衡：单仓限量、45 分钟内同类更新折叠、清洗后的同名项去重。"""
    cleaned: list[dict] = []
    for raw in items or []:
        if not isinstance(raw, dict):
            continue
        repo = str(raw.get("repo") or "").split("/")[-1]
        if not repo:
            continue
        item = dict(raw)
        item["repo"] = repo
        item["title"] = clean_commit_title(item.get("title") or "")
        cleaned.append(item)

    cleaned.sort(key=event_time_value, reverse=True)
    seen_url: set[str] = set()
    seen_title: set[str] = set()
    repo_counts: dict[str, int] = {}
    last_by_repo_type: dict[str, tuple[dict, datetime | None]] = {}
    selected: list[dict] = []

    for ev in cleaned:
        url_key = str(ev.get("url") or f"{ev['repo']}|{ev.get('time', '')}|{ev.get('title', '')}")
        if url_key in seen_url:
            continue
        title_key = f"{ev['repo']}|{ev.get('title', '')}"
        if title_key in seen_title:
            continue
        repo_count = repo_counts.get(ev["repo"], 0)
        if repo_count >= MAX_EVENTS_PER_REPO:
            continue
        type_key = f"{ev['repo']}|{ev.get('type') or 'push'}"
        last = last_by_repo_type.get(type_key)
        when = event_time_dt(ev)
        if last and when and last[1] and abs(when - last[1]) <= EVENT_FOLD_WINDOW:
            last[0]["_fold"] = int(last[0].get("_fold") or 1) + 1
            seen_url.add(url_key)
            continue
        copy = dict(ev)
        copy["_fold"] = 1
        selected.append(copy)
        last_by_repo_type[type_key] = (copy, when)
        seen_url.add(url_key)
        seen_title.add(title_key)
        repo_counts[ev["repo"]] = repo_count + 1

    result: list[dict] = []
    for ev in selected[:limit]:
        fold = int(ev.pop("_fold", 1) or 1)
        detail = str(ev.get("detail") or "")
        if fold > 1 and "次提交" not in detail:
            ev["detail"] = " · ".join(bit for bit in [detail, f"{fold} 次更新"] if bit)
        result.append(ev)
    return result


def load_prev_activity() -> dict:
    if not OUT_FILE.exists():
        return {}
    try:
        prev = json.loads(OUT_FILE.read_text(encoding="utf-8"))
        return prev if isinstance(prev, dict) else {}
    except Exception:
        return {}


def normalize_public_repo(repo: dict) -> dict:
    """只保留公开仓库的安全字段，供前端项目列表与预览图使用。"""
    name = str(repo.get("name") or "")
    lic = repo.get("license") if isinstance(repo.get("license"), dict) else {}
    spdx = str(lic.get("spdx_id") or "")
    if spdx == "NOASSERTION":
        spdx = ""
    topics = [str(t) for t in (repo.get("topics") or []) if t]
    return {
        "name": name,
        "description": str(repo.get("description") or ""),
        "html_url": str(repo.get("html_url") or f"https://github.com/{USERNAME}/{name}"),
        "homepage": str(repo.get("homepage") or "").strip(),
        "language": str(repo.get("language") or ""),
        "stargazers_count": int(repo.get("stargazers_count") or 0),
        "forks_count": int(repo.get("forks_count") or 0),
        "updated_at": str(repo.get("updated_at") or ""),
        "pushed_at": str(repo.get("pushed_at") or repo.get("updated_at") or ""),
        "fork": bool(repo.get("fork")),
        "archived": bool(repo.get("archived")),
        "topics": topics,
        "open_issues_count": int(repo.get("open_issues_count") or 0),
        "size": int(repo.get("size") or 0),
        "license": spdx,
        "created_at": str(repo.get("created_at") or ""),
    }


def fetch_public_repos(token: str) -> list[dict]:
    """分页拉取 sysyqy 公开拥有的全部仓库（/users 端点不返回私有仓库）。"""
    repos: list[dict] = []
    seen: set[str] = set()
    for page in range(1, 11):
        url = (
            f"https://api.github.com/users/{quote(USERNAME)}/repos"
            f"?type=owner&sort=updated&per_page=100&page={page}"
        )
        data = github_get_json(url, token)
        if not isinstance(data, list) or not data:
            break
        for raw in data:
            if not isinstance(raw, dict) or raw.get("private"):
                continue
            item = normalize_public_repo(raw)
            if not item["name"] or item["name"] in seen:
                continue
            seen.add(item["name"])
            repos.append(item)
        if len(data) < 100:
            break
    repos.sort(key=lambda r: str(r.get("pushed_at") or r.get("updated_at") or ""), reverse=True)
    return repos


def fetch_github_html(url: str, timeout: int = 25) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", "replace")


HTML_LICENSE_MAP = {
    "MIT License": "MIT",
    "Apache License 2.0": "Apache-2.0",
    "GNU General Public License v3.0": "GPL-3.0",
    "GNU General Public License v2.0": "GPL-2.0",
    "BSD 2-Clause \"Simplified\" License": "BSD-2-Clause",
    "BSD 3-Clause \"New\" or \"Revised\" License": "BSD-3-Clause",
    "GNU Affero General Public License v3.0": "AGPL-3.0",
    "Mozilla Public License 2.0": "MPL-2.0",
    "The Unlicense": "Unlicense",
    "Other": "NOASSERTION",
}


def fetch_repo_page_meta_html(name: str) -> tuple[str, str]:
    """从公开仓库页提取 homepage 与创建时间，失败时返回空串。"""
    html = fetch_github_html(f"https://github.com/{quote(USERNAME)}/{quote(name)}")
    homepage = ""
    for raw_link in re.findall(r'href="(https?://[^"]+)"[^>]*rel="nofollow"', html):
        link = unescape(raw_link)
        host = (urlparse(link).hostname or "").lower()
        if not host or host in {"github.com", "www.github.com", "localhost", "127.0.0.1"}:
            continue
        if host.endswith("githubusercontent.com") or host.endswith("github.io") and host != f"{USERNAME}.github.io":
            continue
        homepage = link
        break
    created_match = re.search(r'"createdAt":"([^"]+)"', html)
    created_at = created_match.group(1) if created_match else ""
    return homepage, created_at


def fetch_public_repos_html(prev_repos: list[dict] | None = None) -> list[dict]:
    """REST 限流或未设置 Token 时的兜底：解析公开仓库列表页与仓库页元数据。"""
    prev_home = {
        str(r.get("name") or ""): str(r.get("homepage") or "")
        for r in (prev_repos or [])
        if isinstance(r, dict) and r.get("name")
    }
    repos: list[dict] = []
    seen: set[str] = set()
    total_blocks = 0
    for page in range(1, 6):
        url = f"https://github.com/{quote(USERNAME)}?tab=repositories&per_page=100&page={page}"
        html = fetch_github_html(url)
        blocks = re.findall(r'<li[^>]*itemprop="owns"[^>]*>.*?</li>', html, re.S)
        if not blocks:
            break
        total_blocks += len(blocks)
        stop = False
        for block in blocks:
            name_m = re.search(
                rf'href="/{re.escape(USERNAME)}/([^"/]+)"\s+itemprop="name codeRepository"',
                block,
            )
            if not name_m:
                continue
            name = unescape(name_m.group(1))
            if not name or name in seen:
                continue
            seen.add(name)
            desc_m = re.search(r'itemprop="description">\s*(.*?)\s*</p>', block, re.S)
            description = ""
            if desc_m:
                description = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", desc_m.group(1)))).strip()
            lang_m = re.search(r'itemprop="programmingLanguage">\s*([^<]+?)\s*<', block)
            stars_m = re.search(
                rf'href="/{re.escape(USERNAME)}/{re.escape(name)}/stargazers"[\s\S]*?</svg>\s*([\d,]+)',
                block,
            )
            forks_m = re.search(
                rf'href="/{re.escape(USERNAME)}/{re.escape(name)}/(?:forks|network/members)"[\s\S]*?</svg>\s*([\d,]+)',
                block,
            )
            upd_m = re.search(r'<relative-time[^>]*datetime="([^"]+)"', block)
            updated_at = upd_m.group(1) if upd_m else ""
            topics = []
            for topic in re.findall(r'href="/topics/([^"]+)"', block):
                topic = unescape(topic)
                if topic and topic not in topics:
                    topics.append(topic)
            lic_m = re.search(r'<svg[^>]*law[^>]*>.*?</svg>\s*([^<]+?)\s*</span>\s*Updated', block, re.S)
            lic_text = unescape(lic_m.group(1)).strip() if lic_m else ""
            spdx = HTML_LICENSE_MAP.get(lic_text, lic_text)
            if spdx == "NOASSERTION":
                spdx = ""
            homepage = ""
            created_at = ""
            try:
                homepage, created_at = fetch_repo_page_meta_html(name)
            except Exception as exc:
                print(f"WARN: 读取仓库页 {name} 失败 ({exc})，使用旧主页字段。", file=sys.stderr)
            if not homepage:
                homepage = prev_home.get(name, "")
            repos.append(
                normalize_public_repo(
                    {
                        "name": name,
                        "description": description,
                        "html_url": f"https://github.com/{USERNAME}/{name}",
                        "homepage": homepage,
                        "language": lang_m.group(1).strip() if lang_m else "",
                        "stargazers_count": int(stars_m.group(1).replace(",", "")) if stars_m else 0,
                        "forks_count": int(forks_m.group(1).replace(",", "")) if forks_m else 0,
                        "updated_at": updated_at,
                        "pushed_at": updated_at,
                        "fork": "Forked from" in block,
                        "archived": ">Archived<" in block,
                        "topics": topics,
                        "license": {"spdx_id": spdx},
                        "created_at": created_at,
                    }
                )
            )
        if len(blocks) < 100:
            stop = True
        if stop:
            break
    if total_blocks == 0:
        raise RuntimeError("公开仓库页未解析到仓库列表")
    repos.sort(key=lambda r: str(r.get("pushed_at") or r.get("updated_at") or ""), reverse=True)
    return repos


def repos_from_graphql_nodes(nodes: list[dict]) -> list[dict]:
    """REST 不可用时的兜底：把 GraphQL 公开仓库节点映射成同一 repos 结构。"""
    repos: list[dict] = []
    for r in nodes:
        name = str(r.get("name") or "")
        if not name:
            continue
        lic = str(((r.get("licenseInfo") or {}).get("spdxId")) or "")
        if lic == "NOASSERTION":
            lic = ""
        topics = [
            t["topic"]["name"]
            for t in ((r.get("repositoryTopics") or {}).get("nodes") or [])
            if (t.get("topic") or {}).get("name")
        ]
        repos.append(
            {
                "name": name,
                "description": str(r.get("description") or ""),
                "html_url": str(r.get("url") or f"https://github.com/{USERNAME}/{name}"),
                "homepage": str(r.get("homepageUrl") or "").strip(),
                "language": str(((r.get("primaryLanguage") or {}).get("name")) or ""),
                "stargazers_count": int(r.get("stargazerCount") or 0),
                "forks_count": int(r.get("forkCount") or 0),
                "updated_at": str(r.get("updatedAt") or ""),
                "pushed_at": str(r.get("pushedAt") or r.get("updatedAt") or ""),
                "fork": False,
                "archived": bool(r.get("isArchived")),
                "topics": topics,
                "open_issues_count": int(((r.get("issues") or {}).get("totalCount")) or 0),
                "size": int(r.get("diskUsage") or 0),
                "license": lic,
                "created_at": str(r.get("createdAt") or ""),
            }
        )
    repos.sort(key=lambda r: str(r.get("pushed_at") or r.get("updated_at") or ""), reverse=True)
    return repos


def projects_from_repos(repos: list[dict]) -> list[dict]:
    projects: list[dict] = []
    for r in repos:
        name = r.get("name") or ""
        if r.get("fork") or r.get("archived") or name in EXCLUDE_PROJECTS:
            continue
        updated_at = str(r.get("pushed_at") or r.get("updated_at") or "")
        projects.append(
            {
                "name": name,
                "url": r.get("html_url") or f"https://github.com/{USERNAME}/{name}",
                "homepage": r.get("homepage") or "",
                "desc": r.get("description") or "",
                "language": r.get("language") or "",
                "stars": int(r.get("stargazers_count") or 0),
                "forks": int(r.get("forks_count") or 0),
                "openIssues": int(r.get("open_issues_count") or 0),
                "sizeKb": int(r.get("size") or 0),
                "license": r.get("license") or "",
                "updated": updated_at[:10],
                "updatedAt": updated_at,
                "createdAt": r.get("created_at") or "",
                "topics": r.get("topics") or [],
            }
        )
    projects.sort(key=lambda x: (x["stars"], x["updated"]), reverse=True)
    return projects


def write_activity(payload: dict) -> None:
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def fetch_public_events(token: str, limit: int = EVENTS_LIMIT) -> list[dict]:
    """拉取公开 events，按仓库均衡取样并补拉提交说明，再统一清洗。"""
    raw = github_get_json(
        f"https://api.github.com/users/{USERNAME}/events/public?per_page=100", token
    )
    if not isinstance(raw, list):
        return []

    repo_counts: dict[str, int] = {}
    picked: list[dict] = []
    for ev in raw:
        if not isinstance(ev, dict):
            continue
        if ev.get("type") not in ("PushEvent", "CreateEvent", "ReleaseEvent"):
            continue
        repo_full = ((ev.get("repo") or {}).get("name")) or ""
        count = repo_counts.get(repo_full, 0)
        if count >= MAX_EVENTS_PER_REPO:
            continue
        repo_counts[repo_full] = count + 1
        picked.append(ev)

    events: list[dict] = []
    for ev in picked:
        etype = ev.get("type")
        repo_full = ((ev.get("repo") or {}).get("name")) or ""
        if not repo_full:
            continue
        repo = repo_full.split("/")[-1]
        base = f"https://github.com/{repo_full}"
        payload = ev.get("payload") or {}
        created = ev.get("created_at") or ""
        item = None

        if etype == "PushEvent":
            commits = payload.get("commits") or []
            head = payload.get("head") or ""
            message = ""
            for c in commits:
                if isinstance(c, dict) and c.get("sha") == head:
                    message = str(c.get("message") or "")
                    break
            if not message and commits and isinstance(commits[-1], dict):
                message = str(commits[-1].get("message") or "")
            if not message and head:
                # 公开 events 接口的 PushEvent 不再附带提交列表，按 head 补拉提交说明
                try:
                    commit = github_get_json(
                        f"https://api.github.com/repos/{repo_full}/commits/{head}", token
                    )
                    message = str(((commit.get("commit") or {}).get("message")) or "")
                except Exception:
                    message = ""
            title = (message.splitlines()[0].strip() if message else "") or "推送了新的提交"
            branch = str(payload.get("ref") or "").replace("refs/heads/", "")
            size = int(payload.get("size") or len(commits) or 0)
            bits = []
            if branch:
                bits.append(branch)
            if size > 1:
                bits.append(f"{size} 次提交")
            item = {
                "type": "push",
                "kind": "推送",
                "repo": repo,
                "title": title,
                "detail": " · ".join(bits),
                "time": created,
                "url": f"{base}/commit/{head}" if head else base,
            }

        elif etype == "CreateEvent":
            ref_type = str(payload.get("ref_type") or "")
            ref = str(payload.get("ref") or "")
            if ref_type == "repository":
                title, url = "创建了仓库", base
            elif ref_type == "branch":
                title, url = f"新建分支 {ref}".strip(), f"{base}/tree/{quote(ref)}"
            elif ref_type == "tag":
                title, url = f"发布标签 {ref}".strip(), f"{base}/releases/tag/{quote(ref)}"
            else:
                title = f"新建 {ref_type or '引用'} {ref}".strip() if ref else "新建引用"
                url = base
            item = {
                "type": "create",
                "kind": "新建",
                "repo": repo,
                "title": title,
                "detail": "",
                "time": created,
                "url": url,
            }

        elif etype == "ReleaseEvent":
            rel = payload.get("release") or {}
            tag = str(rel.get("tag_name") or "").strip()
            name = str(rel.get("name") or "").strip()
            if tag:
                title = f"发布 {tag}"
            elif name:
                title = f"发布 {name}"
            else:
                title = "发布了新版本"
            item = {
                "type": "release",
                "kind": "发布",
                "repo": repo,
                "title": title,
                "detail": name if name and tag and name != tag else "",
                "time": created,
                "url": rel.get("html_url") or f"{base}/releases",
            }

        if item:
            events.append(item)

    return curate_events(events, limit)


BOT_EVENT_TITLES = {
    "更新开源项目预览截图",
    "同步频道公开数据",
    "同步个人简介仓库列表",
}


def fetch_repo_commit_events(repos: list[dict], limit: int = EVENTS_LIMIT) -> list[dict]:
    """REST 限流时的兜底：读取各公开仓库 commits.atom，不经 API 配额。"""
    public_repos = [
        r for r in (repos or [])
        if isinstance(r, dict) and r.get("name") and not r.get("fork") and not r.get("archived")
    ]
    public_repos.sort(
        key=lambda r: str(r.get("pushed_at") or r.get("updated_at") or ""), reverse=True
    )
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    events: list[dict] = []
    for repo in public_repos[:12]:
        name = str(repo["name"])
        url = f"https://github.com/{USERNAME}/{name}/commits.atom"
        root = None
        last_exc = None
        for _ in range(2):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 sysyqy-site-sync"})
                with urllib.request.urlopen(req, timeout=20) as resp:
                    root = ET.fromstring(resp.read())
                break
            except Exception as exc:
                last_exc = exc
        if root is None:
            print(f"WARN: 读取 {name} commits.atom 失败 ({last_exc})", file=sys.stderr)
            continue
        feed_title = " ".join((root.findtext("atom:title", default="", namespaces=ns) or "").split())
        branch = ""
        if ":" in feed_title:
            branch = feed_title.rsplit(":", 1)[-1].strip()
        for entry in root.findall("atom:entry", ns):
            title = " ".join((entry.findtext("atom:title", default="", namespaces=ns) or "").split())
            updated = (entry.findtext("atom:updated", default="", namespaces=ns) or "").strip()
            link_el = entry.find("atom:link", ns)
            link = link_el.attrib.get("href", "") if link_el is not None else ""
            if not title or not link or title in BOT_EVENT_TITLES:
                continue
            events.append(
                {
                    "type": "push",
                    "kind": "推送",
                    "repo": name,
                    "title": title,
                    "detail": branch,
                    "time": updated,
                    "url": link,
                }
            )
    return curate_events(events, limit)


def build_weeks(days: list[dict]) -> list[list[dict]]:
    """按 GitHub 周视图（周日到周六）把连续日期切成周列表。"""
    weeks: list[list[dict]] = []
    current: list[dict] = []
    for item in days:
        dt = date.fromisoformat(item["date"])
        if dt.weekday() == 6 and current:
            weeks.append(current)
            current = []
        current.append(item)
    if current:
        weeks.append(current)
    return weeks


def fetch_public_contributions_html() -> list[dict]:
    """公开贡献页兜底：无 Token 或 GraphQL 限流时仍能刷新热力图、连续天数与近 30 天曲线。"""
    url = f"https://github.com/users/{quote(USERNAME)}/contributions"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; sysyqy-site-sync)"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        html = resp.read().decode("utf-8", "replace")
    if not html:
        return []
    tips: dict[str, str] = {}
    for m in re.finditer(
        r'<tool-tip[^>]*\bfor="([^"]+)"[^>]*>(.*?)</tool-tip>', html, re.S
    ):
        text = unescape(re.sub(r"<[^>]+>", " ", m.group(2)))
        tips[m.group(1)] = re.sub(r"\s+", " ", text).strip()
    today = today_cst_str()
    days: dict[str, dict] = {}
    for m in re.finditer(r"<td\b[^>]*>", html):
        tag = m.group(0)
        dm = re.search(r'data-date="([^"]+)"', tag)
        idm = re.search(r'id="([^"]+)"', tag)
        if not dm or not idm:
            continue
        day = dm.group(1)
        if day > today or day in days:
            continue
        level_m = re.search(r'data-level="(\d+)"', tag)
        tip = tips.get(idm.group(1), "")
        if "no contribution" in tip.lower():
            count = 0
        else:
            cm = re.search(r"([\d,]+)\s+contribution", tip, re.I)
            count = int(cm.group(1).replace(",", "")) if cm else 0
        days[day] = {
            "date": day,
            "count": count,
            "level": int(level_m.group(1)) if level_m else 0,
        }
    return [days[k] for k in sorted(days)]


def apply_public_contributions(payload: dict, now_iso: str) -> bool:
    try:
        days = fetch_public_contributions_html()
    except Exception as exc:
        print(f"WARN: 拉取公开贡献页失败 ({exc})，保留旧热力图快照。", file=sys.stderr)
        return False
    if len(days) < 30:
        print("WARN: 公开贡献页解析到的天数过少，保留旧热力图快照。", file=sys.stderr)
        return False
    today = today_cst_str()
    days = [d for d in days if d["date"] <= today]
    weeks = build_weeks(days)
    flat = [d for week in weeks for d in week]
    current_streak, longest_streak, best_day = compute_streaks(flat, today)
    recent_30 = [{"date": d["date"], "count": d["count"]} for d in flat[-30:]]
    payload["weeks"] = weeks
    payload["totalContributions"] = sum(int(d["count"]) for d in flat)
    payload["currentStreak"] = current_streak
    payload["longestStreak"] = longest_streak
    payload["bestDay"] = best_day
    payload["recent30"] = recent_30
    payload["recent30Total"] = sum(d["count"] for d in recent_30)
    payload["contributionsUpdatedAt"] = now_iso
    payload["timezone"] = "Asia/Shanghai"
    payload["contributionScope"] = "公开贡献（GitHub 公开贡献图，不含私有仓提交）"
    return True


def update_activity_snapshot(token: str) -> bool:
    """无 Token 或 GraphQL 失败时刷新公开仓库与近期动态，其余贡献历史保持不动。"""
    prev = load_prev_activity()
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    repos: list[dict] | None = None
    try:
        repos = fetch_public_repos(token)
    except Exception as exc:
        print(f"WARN: 拉取公开仓库 REST 失败 ({exc})，改用公开仓库页兜底。", file=sys.stderr)
        try:
            repos = fetch_public_repos_html(prev.get("repos") or [])
            print(f"INFO: 公开仓库页兜底解析到 {len(repos)} 个仓库。", file=sys.stderr)
        except Exception as html_exc:
            print(f"WARN: 公开仓库页兜底失败 ({html_exc})，保留现有仓库快照。", file=sys.stderr)

    if not repos:
        prev_repos = prev.get("repos") or []
        repos = [r for r in prev_repos if isinstance(r, dict)]

    events: list[dict] = []
    if token:
        try:
            events.extend(fetch_public_events(token, EVENTS_LIMIT))
        except Exception as exc:
            print(f"WARN: 拉取公开 events 失败 ({exc})，改用 commits.atom 汇总。", file=sys.stderr)
    else:
        print("INFO: 未设置 Token，近期动态改用 commits.atom 汇总。", file=sys.stderr)
    atom_events = fetch_repo_commit_events(repos, EVENTS_LIMIT)
    if atom_events:
        events.extend(atom_events)
    if events:
        events = curate_events(
            [e for e in events if e.get("title") not in BOT_EVENT_TITLES],
            EVENTS_LIMIT,
        )
    else:
        events = curate_events(prev.get("recentEvents") or [], EVENTS_LIMIT)

    prev["username"] = USERNAME
    prev["recentEvents"] = events
    prev["eventsUpdatedAt"] = now
    prev["timezone"] = "Asia/Shanghai"
    prev.setdefault("contributionScope", "公开贡献（GitHub 公开贡献图，不含私有仓提交）")
    contributions_ok = apply_public_contributions(prev, now)
    if repos:
        projects = projects_from_repos(repos)
        prev["repos"] = repos
        prev["reposUpdatedAt"] = now
        prev["projects"] = projects
        prev["publicProjects"] = len(projects)
        prev["totalStars"] = sum(p["stars"] for p in projects)
        prev["totalForks"] = sum(p["forks"] for p in projects)
    prev["updatedAt"] = now
    write_activity(prev)
    print(
        f"OK: snapshot updated | repos={len(repos)} events={len(events)} "
        f"eventRepos={len({e.get('repo') for e in events})} contribRefreshed={contributions_ok}"
    )
    return bool(events or repos)


def main() -> int:
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    if not token:
        print("INFO: GITHUB_TOKEN 未设置，使用公开接口更新仓库与近期动态。", file=sys.stderr)
        ok = update_activity_snapshot("")
        return 0 if (ok or OUT_FILE.exists()) else 1

    try:
        user = fetch_graphql(token)
    except (urllib.error.URLError, RuntimeError, KeyError) as exc:
        print(f"WARN: 拉取 GraphQL 失败 ({exc})，改用公开接口更新仓库与近期动态。", file=sys.stderr)
        ok = update_activity_snapshot(token)
        return 0 if (ok or OUT_FILE.exists()) else 1

    cc = user["contributionsCollection"]
    cal = cc["contributionCalendar"]
    repo_nodes = (user.get("repositories") or {}).get("nodes") or []
    try:
        public_repos = fetch_public_repos(token)
    except Exception as exc:
        print(f"WARN: 拉取公开仓库 REST 失败 ({exc})，使用 GraphQL 公开仓库兜底。", file=sys.stderr)
        public_repos = repos_from_graphql_nodes(repo_nodes)

    recent_events: list[dict] = []
    try:
        recent_events.extend(fetch_public_events(token, EVENTS_LIMIT))
    except Exception as exc:
        print(f"WARN: 拉取公开 events 失败 ({exc})，改用 commits.atom 汇总。", file=sys.stderr)
    atom_events = fetch_repo_commit_events(public_repos, EVENTS_LIMIT)
    if atom_events:
        recent_events.extend(atom_events)
    if recent_events:
        recent_events = curate_events(
            [e for e in recent_events if e.get("title") not in BOT_EVENT_TITLES],
            EVENTS_LIMIT,
        )
    if not recent_events and OUT_FILE.exists():
        try:
            prev_data = json.loads(OUT_FILE.read_text(encoding="utf-8"))
            recent_events = curate_events(prev_data.get("recentEvents") or [], EVENTS_LIMIT)
        except Exception:
            recent_events = []

    total_stars = sum(int(r.get("stargazerCount") or 0) for r in repo_nodes)
    total_forks = sum(int(r.get("forkCount") or 0) for r in repo_nodes)
    projects = projects_from_repos(public_repos) if public_repos else build_projects_snapshot(repo_nodes)
    languages = aggregate_languages(repo_nodes)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    today = today_cst_str()
    weeks: list[list[dict]] = []
    flat_days: list[dict] = []
    # 优先用公开贡献页（按 UTC+8 今天裁剪），失败时再用 GraphQL 年度日历并裁掉未来日期
    try:
        public_days = fetch_public_contributions_html()
    except Exception as exc:
        print(f"WARN: 拉取公开贡献页失败 ({exc})，使用 GraphQL 日历。", file=sys.stderr)
        public_days = []
    if len(public_days) >= 30:
        public_days = [d for d in public_days if d["date"] <= today]
        weeks = build_weeks(public_days)
        flat_days = [d for week in weeks for d in week]
    else:
        for w in cal["weeks"]:
            row = []
            for d in w["contributionDays"]:
                if str(d["date"]) > today:
                    continue
                row.append({
                    "date": d["date"],
                    "count": int(d["contributionCount"]),
                    "level": LEVEL_MAP.get(d["contributionLevel"], 0),
                })
            if row:
                weeks.append(row)
                flat_days.extend(row)

    current_streak, longest_streak, best_day = compute_streaks(flat_days, today)
    recent_30 = [{"date": d["date"], "count": d["count"]} for d in flat_days[-30:]]
    recent_30_total = sum(d["count"] for d in recent_30)
    total_commits = int(cc["totalCommitContributions"]) + int(
        cc["restrictedContributionsCount"]
    )
    total_contributions = sum(int(d["count"]) for d in flat_days) if flat_days else int(cal["totalContributions"])

    if OUT_FILE.exists() and total_contributions == 0:
        try:
            prev = json.loads(OUT_FILE.read_text(encoding="utf-8"))
            if int(prev.get("totalContributions") or 0) > 0:
                print("INFO: 新抓取贡献为 0，保留现有有效热力图数据并仅刷新汇总。")
                prev["totalStars"] = total_stars
                prev["totalForks"] = total_forks
                prev["publicProjects"] = len(projects)
                prev["projects"] = projects
                prev["languages"] = languages
                prev["recentEvents"] = recent_events
                prev["eventsUpdatedAt"] = now_iso
                prev["repos"] = public_repos
                prev["reposUpdatedAt"] = now_iso
                prev["updatedAt"] = now_iso
                write_activity(prev)
                return 0
        except Exception:
            pass

    result = {
        "username": USERNAME,
        "updatedAt": now_iso,
        "reposUpdatedAt": now_iso,
        "createdAt": user.get("createdAt", ""),
        "company": user.get("company") or "",
        "bio": user.get("bio") or "",
        "followers": int(user["followers"]["totalCount"]),
        "following": int(user["following"]["totalCount"]),
        "publicProjects": len(projects),
        "totalStars": total_stars,
        "totalForks": total_forks,
        "totalContributions": total_contributions,
        "timezone": "Asia/Shanghai",
        "contributionScope": "公开贡献（GitHub 公开贡献图，不含私有仓提交）",
        "contributionsUpdatedAt": now_iso,
        "totalCommits": total_commits,
        "totalPRs": int(cc["totalPullRequestContributions"]),
        "totalIssues": int(cc["totalIssueContributions"]),
        "totalReviews": int(cc["totalPullRequestReviewContributions"]),
        "currentStreak": current_streak,
        "longestStreak": longest_streak,
        "bestDay": best_day,
        "recent30Total": recent_30_total,
        "recent30": recent_30,
        "languages": languages,
        "projects": projects,
        "repos": public_repos,
        "recentEvents": recent_events,
        "eventsUpdatedAt": now_iso,
        "weeks": weeks,
    }

    write_activity(result)
    print(
        f"OK: activity.json written | total={result['totalContributions']} "
        f"commits={result['totalCommits']} projects={len(projects)} stars={total_stars} "
        f"langs={len(languages)} streak={current_streak}/{longest_streak}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
