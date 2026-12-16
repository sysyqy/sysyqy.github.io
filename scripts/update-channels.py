#!/usr/bin/env python3
"""同步 YouTube、哔哩哔哩、小红书与抖音的公开频道数据到 docs/data/channels.json。

抓取原则：
- 能从公开页/公开接口稳定拿到精确数字的平台才写入；
- 登录墙、滑块验证、页面结构变化或网络失败时只记录原因，保留上一次有效数字；
- 任何 0、null 或异常值都不会覆盖已有有效数字，前端也会自动隐藏未拿到有效值的胶囊。
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parent.parent
CONTENT_FILE = ROOT / "docs" / "content.json"
OUT_FILE = ROOT / "docs" / "data" / "channels.json"
CST = timezone(timedelta(hours=8))

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
BASE_HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
}

PLATFORM_FIELDS = {
    "youtube": ("followers", "videos", "plays"),
    "bilibili": ("followers", "videos", "likes"),
    "xiaohongshu": ("followers", "likes", "notes"),
    "douyin": ("followers", "likes", "works"),
}
PLATFORM_ORDER = ("youtube", "bilibili", "xiaohongshu", "douyin")
DEFAULT_URLS = {
    "youtube": "https://www.youtube.com/@sysyqy",
    "bilibili": "https://space.bilibili.com/1076254026",
    "xiaohongshu": "https://www.xiaohongshu.com/user/profile/66c89f7d000000001d0213a7",
    "douyin": "https://www.douyin.com/user/MS4wLjABAAAAOtWEwr5aElwF272-b5SJ_Mq2UyH5fte8-qaBERSwgA1rcu7qg7MSJba2QMf7UOw6",
}


def now_iso() -> str:
    return datetime.now(CST).isoformat(timespec="seconds")


def load_content() -> dict[str, Any]:
    try:
        return json.loads(CONTENT_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def social_urls(content: dict[str, Any]) -> dict[str, str]:
    urls = dict(DEFAULT_URLS)
    socials = content.get("socials")
    if isinstance(socials, list):
        for item in socials:
            if not isinstance(item, dict):
                continue
            brand = str(item.get("brand") or "").strip()
            url = str(item.get("url") or "").strip()
            if brand in urls and url.startswith(("http://", "https://")):
                urls[brand] = url
    return urls


def parse_count(value: Any) -> int | None:
    """把 1,234 / 2.2万 / 1.5K 转成正整数；带 10+ 这类模糊尾缀直接弃用。"""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value > 0 else None
    text = str(value or "").replace("\u00a0", " ").replace(",", "").strip()
    if not text or "+" in text:
        return None
    match = re.search(r"(\d+(?:\.\d+)?)\s*(万|亿|[KkMmBbWw])?", text)
    if not match:
        return None
    number = float(match.group(1))
    suffix = match.group(2) or ""
    multiplier = {
        "": 1,
        "K": 1000,
        "k": 1000,
        "M": 1000000,
        "m": 1000000,
        "B": 1000000000,
        "b": 1000000000,
        "W": 10000,
        "w": 10000,
        "万": 10000,
        "亿": 100000000,
    }.get(suffix, 1)
    result = int(round(number * multiplier))
    return result if result > 0 else None


def extract_balanced_json(text: str, key: str) -> Any | None:
    """从 JS 脚本里按括号配对截出指定 key 对应的 JSON 对象。"""
    marker = f'"{key}"'
    start = text.find(marker)
    if start == -1:
        return None
    colon = text.find(":", start + len(marker))
    if colon == -1:
        return None
    brace = text.find("{", colon)
    if brace == -1:
        return None
    depth = 0
    in_string = False
    escaped = False
    for index in range(brace, len(text)):
        char = text[index]
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                chunk = text[brace:index + 1]
                try:
                    return json.loads(chunk)
                except ValueError:
                    return None
    return None


def extract_yt_initial_data(html: str) -> dict[str, Any] | None:
    marker = "var ytInitialData = "
    start = html.find(marker)
    if start == -1:
        return None
    decoder = json.JSONDecoder()
    try:
        data, _ = decoder.raw_decode(html, start + len(marker))
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def walk_values(node: Any, key_filter: set[str] | None = None):
    if isinstance(node, dict):
        for key, value in node.items():
            if key_filter is None or key in key_filter:
                yield key, value
            yield from walk_values(value, key_filter)
    elif isinstance(node, list):
        for item in node:
            yield from walk_values(item, key_filter)


def collect_text(node: Any, limit: int = 200) -> str:
    parts: list[str] = []
    for _, value in walk_values(node, {"content", "simpleText", "text"}):
        if isinstance(value, str) and value.strip():
            parts.append(value.strip())
            if len(parts) >= limit:
                break
    return " ".join(parts)


def find_first(node: Any, target_key: str) -> Any | None:
    if isinstance(node, dict):
        if target_key in node:
            return node[target_key]
        for value in node.values():
            found = find_first(value, target_key)
            if found is not None:
                return found
    elif isinstance(node, list):
        for item in node:
            found = find_first(item, target_key)
            if found is not None:
                return found
    return None


def parse_youtube_public(html: str) -> tuple[dict[str, int], str]:
    data = extract_yt_initial_data(html)
    if not data:
        raise RuntimeError("YouTube 公开页未找到 ytInitialData")
    metrics: dict[str, int] = {}
    about = find_first(data, "aboutChannelViewModel")
    texts: list[str] = []
    if isinstance(about, dict):
        texts.extend(collect_text(about))
        for key in ("subscriberCountText", "videoCountText", "viewCountText"):
            value = about.get(key)
            if value is not None:
                texts.append(collect_text(value))
    header = find_first(data, "pageHeaderViewModel")
    if isinstance(header, dict):
        texts.extend(collect_text(header.get("metadata")))
    for text in texts:
        normalized = re.sub(r"\s+", " ", text).strip()
        if not normalized:
            continue
        patterns = (
            ("followers", r"([\d.,]+\s*(?:万|亿|[KMB])?)\s*(?:subscribers?|订阅者|订阅人数|粉丝)"),
            ("videos", r"([\d.,]+\s*(?:万|亿|[KMB])?)\s*(?:videos?|个视频|视频)"),
            ("plays", r"([\d.,]+\s*(?:万|亿|[KMB])?)\s*(?:views?|次观看|播放(?:次数|量)?)"),
        )
        for field, pattern in patterns:
            match = re.search(pattern, normalized, re.I)
            if match and field not in metrics:
                count = parse_count(match.group(1))
                if count:
                    metrics[field] = count
    empty_channel = find_first(data, "channelOwnerEmptyStateRenderer") is not None
    if empty_channel and not metrics:
        return {}, "频道暂无公开内容，页面未展示粉丝与播放计数"
    if not metrics:
        raise RuntimeError("YouTube 公开页未解析到粉丝、视频或播放计数")
    missing = [name for name in PLATFORM_FIELDS["youtube"] if name not in metrics]
    note = "已从公开页读取" if not missing else f"公开页仅展示部分计数，缺少 {', '.join(missing)}"
    return metrics, note


def fetch_youtube(url: str) -> tuple[dict[str, int], str, str]:
    handle_match = re.search(r"youtube\.com/@([^/?#]+)", url)
    handle = handle_match.group(1) if handle_match else "sysyqy"
    api_key = os.environ.get("YOUTUBE_API_KEY", "").strip()
    if api_key:
        for params in (
            {"part": "statistics", "forHandle": f"@{handle}", "key": api_key},
            {"part": "statistics", "forUsername": handle, "key": api_key},
        ):
            response = requests.get(
                "https://www.googleapis.com/youtube/v3/channels",
                params=params,
                headers={"User-Agent": USER_AGENT},
                timeout=25,
            )
            if response.status_code != 200:
                continue
            items = response.json().get("items") or []
            if not items:
                continue
            stats = items[0].get("statistics") or {}
            metrics = {
                "followers": parse_count(stats.get("subscriberCount")),
                "videos": parse_count(stats.get("videoCount")),
                "plays": parse_count(stats.get("viewCount")),
            }
            clean = {key: value for key, value in metrics.items() if value}
            if clean:
                return clean, "youtube-api", "通过 YouTube Data API 官方接口读取"
        # API 配额或密钥异常时退回公开页，不直接报错中断
    session = requests.Session()
    session.headers.update(BASE_HEADERS)
    session.headers["Accept-Language"] = "en-US,en;q=0.9"
    for domain in (".youtube.com",):
        session.cookies.set("CONSENT", "PENDING+987", domain=domain)
        session.cookies.set(
            "SOCS",
            "CAISNQgDEitib3FfaWRlbnRpdHlmcm9udGVuZHVpc2VydmVyXzIwMjMwODI5LjA3X3AxGgJlbiACGgYIgJnSpgY",
            domain=domain,
        )
    page_url = f"https://www.youtube.com/@{handle}/about?hl=en&gl=US"
    response = session.get(page_url, timeout=30)
    if response.status_code != 200:
        raise RuntimeError(f"YouTube 公开页返回 HTTP {response.status_code}")
    metrics, note = parse_youtube_public(response.text)
    return metrics, "youtube-page", note


def fetch_bilibili(url: str) -> tuple[dict[str, int], str, str]:
    mid_match = re.search(r"space\.bilibili\.com/(\d+)", url)
    if not mid_match:
        raise RuntimeError("无法从频道网址解析哔哩哔哩 UID")
    mid = mid_match.group(1)
    headers = {
        **BASE_HEADERS,
        "Referer": f"https://space.bilibili.com/{mid}",
        "Origin": "https://space.bilibili.com",
    }
    response = requests.get(
        "https://api.bilibili.com/x/web-interface/card",
        params={"mid": mid},
        headers=headers,
        timeout=25,
    )
    if response.status_code != 200:
        raise RuntimeError(f"哔哩哔哩接口返回 HTTP {response.status_code}")
    payload = response.json()
    if payload.get("code") != 0:
        raise RuntimeError(f"哔哩哔哩接口返回 code={payload.get('code')} {payload.get('message', '')}".strip())
    data = payload.get("data") or {}
    metrics = {
        "followers": parse_count(data.get("follower")),
        "videos": parse_count(data.get("archive_count")),
        "likes": parse_count(data.get("like_num")),
    }
    clean = {key: value for key, value in metrics.items() if value}
    if not clean:
        raise RuntimeError("哔哩哔哩接口未返回有效计数")
    missing = [name for name in PLATFORM_FIELDS["bilibili"] if name not in clean]
    note = "已从哔哩哔哩公开接口读取" if not missing else f"接口缺少 {', '.join(missing)}"
    return clean, "bilibili-card", note


def fetch_xiaohongshu(url: str) -> tuple[dict[str, int], str, str]:
    response = requests.get(url, headers=BASE_HEADERS, timeout=25, allow_redirects=True)
    final_url = str(response.url or "")
    if response.status_code != 200:
        raise RuntimeError(f"小红书主页返回 HTTP {response.status_code}")
    if "/login" in final_url:
        raise RuntimeError("小红书公开页跳转到登录页")
    page_data = extract_balanced_json(response.text, "userPageData")
    if not isinstance(page_data, dict) or not page_data:
        raise RuntimeError("小红书公开页未找到 userPageData，可能被登录墙或验证页拦截")
    metrics: dict[str, int] = {}
    followers_note = ""
    interactions = page_data.get("interactions") or []
    for item in interactions:
        if isinstance(item, dict) and item.get("type") == "fans":
            raw_count = str(item.get("count") or "").strip()
            precise = parse_count(raw_count)
            if precise:
                metrics["followers"] = precise
            elif raw_count:
                followers_note = f"游客页面板粉丝仅显示 {raw_count}，未取到精确值"
    likes = parse_count(page_data.get("liked"))
    notes = parse_count(page_data.get("posted"))
    if likes:
        metrics["likes"] = likes
    if notes:
        metrics["notes"] = notes
    if not metrics:
        raise RuntimeError("小红书公开页未返回可用的精确计数")
    missing = [name for name in PLATFORM_FIELDS["xiaohongshu"] if name not in metrics]
    parts = ["已从小红书公开主页读取"]
    if followers_note:
        parts.append(followers_note)
    elif missing:
        parts.append(f"缺少 {', '.join(missing)}")
    return metrics, "xiaohongshu-profile", "；".join(parts)


def find_chrome_executable() -> str | None:
    env_path = os.environ.get("CHROME_PATH", "").strip()
    if env_path and Path(env_path).exists():
        return env_path
    candidates = (
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    )
    for candidate in candidates:
        if Path(candidate).exists():
            return candidate
    return None


def parse_douyin_text(text: str) -> dict[str, int]:
    metrics: dict[str, int] = {}
    patterns = {
        "followers": r"粉丝\s*[\n\r\s]*([\d.,]+\s*(?:万|亿|[KMB])?)",
        "likes": r"获赞\s*[\n\r\s]*([\d.,]+\s*(?:万|亿|[KMB])?)",
        "works": r"(?:作品|视频)\s*[\n\r\s]*([\d.,]+\s*(?:万|亿|[KMB])?)",
    }
    for field, pattern in patterns.items():
        for match in re.finditer(pattern, text):
            value = parse_count(match.group(1))
            if value:
                metrics[field] = value
                break
    return metrics


def fetch_douyin(url: str) -> tuple[dict[str, int], str, str]:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise RuntimeError("本机未安装 playwright，跳过抖音浏览器抓取") from exc
    last_error = ""
    with sync_playwright() as playwright:
        launch_args = ["--hide-scrollbars", "--disable-gpu", "--no-sandbox"]
        chrome_path = find_chrome_executable()
        if chrome_path:
            browser = playwright.chromium.launch(executable_path=chrome_path, headless=True, args=launch_args)
        else:
            browser = playwright.chromium.launch(headless=True, args=launch_args)
        context = browser.new_context(
            viewport={"width": 1280, "height": 800},
            locale="zh-CN",
            user_agent=USER_AGENT,
        )
        try:
            for attempt in range(2):
                page = context.new_page()
                try:
                    response = page.goto(url, wait_until="domcontentloaded", timeout=35000)
                    if response and response.status >= 400:
                        last_error = f"抖音公开页返回 HTTP {response.status}"
                        page.close()
                        continue
                    try:
                        page.wait_for_selector('[data-e2e="user-info-fans"]', timeout=7000)
                    except Exception:
                        pass
                    page.wait_for_timeout(2600)
                    body_text = page.inner_text("body")
                    metrics = parse_douyin_text(body_text)
                    # 优先用主页头部 data-e2e 节点覆盖，数字更干净
                    dom_map = {
                        "user-info-fans": "followers",
                        "user-info-like": "likes",
                    }
                    for attr, field in dom_map.items():
                        element = page.query_selector(f'[data-e2e="{attr}"]')
                        if element:
                            raw = element.inner_text()
                            numbers = re.findall(r"[\d.,]+\s*(?:万|亿|[KMB])?", raw)
                            if numbers:
                                value = parse_count(numbers[-1])
                                if value:
                                    metrics[field] = value
                    if metrics:
                        missing = [name for name in PLATFORM_FIELDS["douyin"] if name not in metrics]
                        note = "已从抖音公开主页读取" if not missing else f"公开页缺少 {', '.join(missing)}"
                        return metrics, "douyin-browser", note
                    if "用户不存在" in body_text:
                        last_error = "抖音公开页显示用户不存在，可能触发风控或页面结构变化"
                    elif "验证" in body_text or "登录" in body_text:
                        last_error = "抖音公开页要求登录或风控验证，未拿到有效计数"
                    else:
                        last_error = "抖音公开页未解析到粉丝、获赞或作品计数"
                except Exception as exc:  # noqa: BLE001 - 浏览器异常需要转为保守失败
                    last_error = f"抖音无头浏览器抓取异常: {type(exc).__name__}"
                finally:
                    try:
                        page.close()
                    except Exception:
                        pass
                if attempt == 0:
                    page_wait = context.new_page()
                    page_wait.wait_for_timeout(1200)
                    page_wait.close()
        finally:
            browser.close()
    raise RuntimeError(last_error or "抖音公开页抓取失败")


FETCHERS = {
    "youtube": fetch_youtube,
    "bilibili": fetch_bilibili,
    "xiaohongshu": fetch_xiaohongshu,
    "douyin": fetch_douyin,
}


def merge_channel_entry(
    brand: str,
    prev: Any,
    fetched: dict[str, int] | None = None,
    *,
    source: str = "",
    note: str = "",
    failed: bool = False,
    now: str | None = None,
) -> dict[str, Any]:
    """合并单平台结果：失败/缺项保留旧有效数字，拒绝 0 或 null 覆盖。"""
    prev_dict = prev if isinstance(prev, dict) else {}
    fields = PLATFORM_FIELDS[brand]
    merged: dict[str, int] = {}
    for field in fields:
        old_value = prev_dict.get(field)
        if isinstance(old_value, int) and not isinstance(old_value, bool) and old_value > 0:
            merged[field] = old_value
    for field, value in (fetched or {}).items():
        if field in fields and isinstance(value, int) and not isinstance(value, bool) and value > 0:
            merged[field] = value
    timestamp = now or now_iso()
    entry: dict[str, Any] = dict(merged)
    if failed:
        has_valid = any(field in merged for field in fields)
        entry["status"] = "stale" if has_valid else "unavailable"
        entry["source"] = prev_dict.get("source", "") if has_valid else "none"
        if prev_dict.get("updatedAt"):
            entry["updatedAt"] = prev_dict["updatedAt"]
        entry["note"] = note or "抓取失败，保留上一次有效数据"
        return entry
    missing = [field for field in fields if field not in merged]
    entry["status"] = "partial" if missing else "ok"
    entry["source"] = source or prev_dict.get("source", "")
    entry["updatedAt"] = timestamp
    entry["note"] = note
    prev_comparable = {key: value for key, value in prev_dict.items() if key != "updatedAt"}
    next_comparable = {key: value for key, value in entry.items() if key != "updatedAt"}
    if prev_comparable == next_comparable and prev_dict.get("updatedAt"):
        entry["updatedAt"] = prev_dict["updatedAt"]
    return entry


def load_existing(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("channels"), dict):
            return data
    except (OSError, ValueError):
        pass
    return {"updatedAt": "", "timezone": "Asia/Shanghai", "channels": {}}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="同步各平台公开频道数据")
    parser.add_argument("--output", type=Path, default=OUT_FILE, help="输出 JSON 路径")
    parser.add_argument("--simulate-failure", action="store_true", help="跳过联网抓取，仅验证失败时保留旧值")
    args = parser.parse_args(argv)

    content = load_content()
    urls = social_urls(content)
    existing = load_existing(args.output)
    previous_channels = existing.get("channels") if isinstance(existing.get("channels"), dict) else {}
    current_time = now_iso()
    next_channels: dict[str, Any] = {}
    any_changed = False

    for brand in PLATFORM_ORDER:
        url = urls[brand]
        prev = previous_channels.get(brand, {})
        if args.simulate_failure:
            entry = merge_channel_entry(
                brand,
                prev,
                failed=True,
                note="模拟抓取失败，保留上一次有效数字",
                now=current_time,
            )
            print(f"[{brand}] simulated-failure status={entry.get('status')} preserved={[k for k in PLATFORM_FIELDS[brand] if k in entry]}")
        else:
            try:
                fetched, source, note = FETCHERS[brand](url)
                entry = merge_channel_entry(brand, prev, fetched, source=source, note=note, now=current_time)
                detail = " ".join(f"{key}={entry[key]}" for key in PLATFORM_FIELDS[brand] if key in entry)
                print(f"[{brand}] ok status={entry['status']} {detail or 'metrics=none'} | {note}")
            except Exception as exc:  # noqa: BLE001 - 单平台受限不影响其他平台
                reason = str(exc) or type(exc).__name__
                entry = merge_channel_entry(brand, prev, failed=True, note=reason, now=current_time)
                kept = " ".join(f"{key}={entry[key]}" for key in PLATFORM_FIELDS[brand] if key in entry)
                print(f"[{brand}] restricted status={entry['status']} kept={kept or 'none'} | {reason}")
        if entry != prev:
            any_changed = True
        next_channels[brand] = entry

    output = {
        "updatedAt": current_time if (any_changed or not existing.get("updatedAt")) else existing.get("updatedAt"),
        "timezone": "Asia/Shanghai",
        "channels": next_channels,
    }
    if output != existing:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"已写入 {args.output}")
    else:
        print("频道数据无变化，保持原文件")
    return 0


if __name__ == "__main__":
    sys.exit(main())