#!/usr/bin/env python3
"""同步 GitHub 公开数据到 docs/data/activity.json。

- 有 GITHUB_TOKEN 时：拉取 GraphQL 贡献热力图、趋势曲线、语言分布与公开项目快照；
- 任意情况下（含本地无 Token）：通过公开 REST 接口拉取全部公开仓库并写入 activity.json 的 repos 字段，
  同时刷新项目兜底快照与汇总数字，供前端实时同步与国内秒开使用。
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

USERNAME = os.environ.get("GH_USERNAME", "sysyqy")
EXCLUDE_PROJECTS = {"sysyqy", "sysyqy.github.io"}
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = REPO_ROOT / "docs" / "data" / "activity.json"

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


def compute_streaks(days: list[dict]) -> tuple[int, int, dict]:
    longest = 0
    running = 0
    best = {"date": "", "count": 0}
    for d in days:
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
    idx = len(days) - 1
    if idx >= 0 and days[idx]["count"] == 0:
        idx -= 1
    while idx >= 0 and days[idx]["count"] > 0:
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


def update_repos_snapshot(token: str) -> tuple[bool, list[dict]]:
    """公开 REST 同步仓库快照；已有 activity.json 时保留历史贡献数据。"""
    try:
        repos = fetch_public_repos(token)
    except Exception as exc:
        print(f"WARN: 拉取公开仓库失败 ({exc})，保留现有仓库快照。", file=sys.stderr)
        return False, []

    projects = projects_from_repos(repos)
    prev = {}
    if OUT_FILE.exists():
        try:
            prev = json.loads(OUT_FILE.read_text(encoding="utf-8"))
            if not isinstance(prev, dict):
                prev = {}
        except Exception:
            prev = {}
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    prev["username"] = USERNAME
    prev["repos"] = repos
    prev["reposUpdatedAt"] = now
    prev["projects"] = projects
    prev["publicProjects"] = len(projects)
    prev["totalStars"] = sum(p["stars"] for p in projects)
    prev["totalForks"] = sum(p["forks"] for p in projects)
    if not prev.get("updatedAt"):
        prev["updatedAt"] = now
    write_activity(prev)
    print(
        f"OK: repos snapshot updated | repos={len(repos)} projects={len(projects)} "
        f"stars={prev['totalStars']} forks={prev['totalForks']}"
    )
    return True, repos


def fetch_public_events(token: str, limit: int = 6) -> list[dict]:
    """拉取公开 events，筛出 Push/Create/Release 并规整为前端统一结构。"""
    raw = github_get_json(
        f"https://api.github.com/users/{USERNAME}/events/public?per_page=20", token
    )
    if not isinstance(raw, list):
        return []
    picked = [
        ev
        for ev in raw
        if isinstance(ev, dict)
        and ev.get("type") in ("PushEvent", "CreateEvent", "ReleaseEvent")
    ][:limit]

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

        else:  # ReleaseEvent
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
        if len(events) >= limit:
            break
    return events


def main() -> int:
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    if not token:
        print("INFO: GITHUB_TOKEN 未设置，使用公开 REST 更新仓库快照。", file=sys.stderr)
        ok, _ = update_repos_snapshot("")
        return 0 if (ok or OUT_FILE.exists()) else 1

    try:
        user = fetch_graphql(token)
    except (urllib.error.URLError, RuntimeError, KeyError) as exc:
        print(f"WARN: 拉取 GraphQL 失败 ({exc})，改用公开 REST 更新仓库快照。", file=sys.stderr)
        ok, _ = update_repos_snapshot(token)
        return 0 if (ok or OUT_FILE.exists()) else 1

    cc = user["contributionsCollection"]
    cal = cc["contributionCalendar"]
    repo_nodes = (user.get("repositories") or {}).get("nodes") or []
    try:
        public_repos = fetch_public_repos(token)
    except Exception as exc:
        print(f"WARN: 拉取公开仓库 REST 失败 ({exc})，使用 GraphQL 公开仓库兜底。", file=sys.stderr)
        public_repos = repos_from_graphql_nodes(repo_nodes)

    try:
        recent_events = fetch_public_events(token)
    except Exception as exc:
        print(f"WARN: 拉取公开 events 失败 ({exc})，沿用现有 recentEvents。", file=sys.stderr)
        recent_events = []
    if not recent_events and OUT_FILE.exists():
        try:
            prev_data = json.loads(OUT_FILE.read_text(encoding="utf-8"))
            recent_events = prev_data.get("recentEvents") or []
        except Exception:
            recent_events = []

    total_stars = sum(int(r.get("stargazerCount") or 0) for r in repo_nodes)
    total_forks = sum(int(r.get("forkCount") or 0) for r in repo_nodes)
    projects = projects_from_repos(public_repos) if public_repos else build_projects_snapshot(repo_nodes)
    languages = aggregate_languages(repo_nodes)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    weeks: list[list[dict]] = []
    flat_days: list[dict] = []
    for w in cal["weeks"]:
        row = []
        for d in w["contributionDays"]:
            item = {
                "date": d["date"],
                "count": int(d["contributionCount"]),
                "level": LEVEL_MAP.get(d["contributionLevel"], 0),
            }
            row.append(item)
            flat_days.append(item)
        weeks.append(row)

    current_streak, longest_streak, best_day = compute_streaks(flat_days)
    recent_30 = [{"date": d["date"], "count": d["count"]} for d in flat_days[-30:]]
    recent_30_total = sum(d["count"] for d in recent_30)
    total_commits = int(cc["totalCommitContributions"]) + int(
        cc["restrictedContributionsCount"]
    )
    total_contributions = int(cal["totalContributions"])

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
