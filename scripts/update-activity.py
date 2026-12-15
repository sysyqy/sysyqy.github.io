#!/usr/bin/env python3
"""从 GitHub GraphQL API 同步近一年贡献热力图、趋势曲线、语言分布与公开项目快照到 docs/data/activity.json。"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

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


def main() -> int:
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    if not token:
        print("WARN: GITHUB_TOKEN 未设置，保留现有 activity.json。", file=sys.stderr)
        return 0 if OUT_FILE.exists() else 1

    try:
        user = fetch_graphql(token)
    except (urllib.error.URLError, RuntimeError, KeyError) as exc:
        print(f"WARN: 拉取 GraphQL 失败 ({exc})，保留现有 activity.json。", file=sys.stderr)
        return 0 if OUT_FILE.exists() else 1

    cc = user["contributionsCollection"]
    cal = cc["contributionCalendar"]
    repos = (user.get("repositories") or {}).get("nodes") or []

    total_stars = sum(int(r.get("stargazerCount") or 0) for r in repos)
    total_forks = sum(int(r.get("forkCount") or 0) for r in repos)
    projects = build_projects_snapshot(repos)
    languages = aggregate_languages(repos)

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
                prev["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                OUT_FILE.write_text(
                    json.dumps(prev, ensure_ascii=False, separators=(",", ":")),
                    encoding="utf-8",
                )
                return 0
        except Exception:
            pass

    result = {
        "username": USERNAME,
        "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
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
        "weeks": weeks,
    }

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"OK: activity.json written | total={result['totalContributions']} "
        f"commits={result['totalCommits']} projects={len(projects)} stars={total_stars} "
        f"langs={len(languages)} streak={current_streak}/{longest_streak}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
