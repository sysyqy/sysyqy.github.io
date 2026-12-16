#!/usr/bin/env python3
"""为 sysyqy 名下配置了有效 homepage 的公开仓库自动截取首屏预览图。

- 仓库清单优先走 GitHub REST API（Actions 内使用 GITHUB_TOKEN）；
- 本地令牌不可用时退回公开仓库页面解析，方便离线验收；
- 无头浏览器统一 1280×800 视口截图，转成不超过 120KB 的 WebP；
- 单个站点超时或报错只跳过该仓库，保留旧图，不影响整次同步。
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
PREVIEW_DIR = DOCS_DIR / "assets" / "previews"
MANIFEST_FILE = DOCS_DIR / "data" / "previews.json"
ACTIVITY_FILE = DOCS_DIR / "data" / "activity.json"
CST = timezone(timedelta(hours=8))
GITHUB_USER = os.environ.get("GH_USERNAME", "sysyqy")
EXCLUDE_REPOS = {GITHUB_USER, f"{GITHUB_USER}.github.io"}
MAX_PREVIEW_BYTES = 120 * 1024
VIEWPORT = {"width": 1280, "height": 800}

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def now_iso() -> str:
    return datetime.now(CST).isoformat(timespec="seconds")


def normalize_homepage(raw: Any) -> str:
    text = str(raw or "").strip()
    if not text:
        return ""
    if text.startswith("//"):
        text = f"https:{text}"
    elif not re.match(r"^https?://", text, re.I):
        text = f"https://{text}"
    parsed = urlparse(text)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return ""
    host = (parsed.hostname or "").lower()
    if host in ("localhost", "127.0.0.1", "0.0.0.0"):
        return ""
    if host == "github.com" and (parsed.path.rstrip("/").lower() == f"/{GITHUB_USER}".lower() or parsed.path.lower().startswith(f"/{GITHUB_USER}/".lower())):
        return ""
    return text


def api_headers() -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": f"{GITHUB_USER}-preview-sync",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def fetch_repos_from_api() -> list[dict[str, Any]] | None:
    try:
        response = requests.get(
            f"https://api.github.com/users/{GITHUB_USER}/repos",
            params={"type": "owner", "sort": "updated", "per_page": 100},
            headers=api_headers(),
            timeout=25,
        )
    except requests.RequestException as exc:
        print(f"[github] REST API 请求失败: {type(exc).__name__}")
        return None
    if response.status_code != 200:
        print(f"[github] REST API 返回 HTTP {response.status_code}，改用公开页面解析")
        return None
    data = response.json()
    if not isinstance(data, list):
        return None
    return [item for item in data if isinstance(item, dict)]


def fetch_repos_from_html() -> list[dict[str, Any]]:
    """无 Token 且 API 限流时，从公开仓库列表与仓库页面提取名称和主页链接。"""
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"})
    names: list[str] = []
    try:
        listing = session.get(
            f"https://github.com/{GITHUB_USER}?tab=repositories&per_page=100",
            timeout=25,
        )
        if listing.status_code == 200:
            for match in re.finditer(r'href="/' + re.escape(GITHUB_USER) + r'/([^"/?#]+)"', listing.text):
                name = match.group(1)
                if name in {"repositories", "followers", "following", "stars", "projects", "packages"}:
                    continue
                if name not in names:
                    names.append(name)
    except requests.RequestException as exc:
        print(f"[github] 公开仓库列表抓取失败: {type(exc).__name__}")
    activity_homepages: dict[str, str] = {}
    try:
        activity = json.loads(ACTIVITY_FILE.read_text(encoding="utf-8"))
        for item in activity.get("repos") or []:
            if isinstance(item, dict) and item.get("name"):
                activity_homepages[str(item["name"])] = normalize_homepage(item.get("homepage"))
    except (OSError, ValueError):
        pass
    repos: list[dict[str, Any]] = []
    for name in names:
        homepage = activity_homepages.get(name, "")
        try:
            page = session.get(f"https://github.com/{GITHUB_USER}/{name}", timeout=25)
            if page.status_code == 200 and not homepage:
                external = []
                for match in re.finditer(r'href="(https?://[^"]+)"[^>]*rel="nofollow', page.text):
                    candidate = match.group(1)
                    host = (urlparse(candidate).hostname or "").lower()
                    if host in ("github.com", "www.github.com", "localhost", "127.0.0.1"):
                        continue
                    if candidate not in external:
                        external.append(candidate)
                if external:
                    homepage = normalize_homepage(external[0])
        except requests.RequestException:
            pass
        repos.append({"name": name, "homepage": homepage, "fork": False, "archived": False, "private": False})
    return repos


def collect_repos() -> list[dict[str, str]]:
    raw = fetch_repos_from_api()
    if raw is None:
        raw = fetch_repos_from_html()
    selected: list[dict[str, str]] = []
    skipped: list[str] = []
    for repo in raw:
        name = str(repo.get("name") or "").strip()
        if not name or name in EXCLUDE_REPOS:
            continue
        if repo.get("fork") or repo.get("archived") or repo.get("private"):
            skipped.append(f"{name}(fork/archived/private)")
            continue
        homepage = normalize_homepage(repo.get("homepage"))
        if not homepage:
            skipped.append(f"{name}(无 homepage)")
            continue
        selected.append({"name": name, "homepage": homepage})
    if skipped:
        print("[github] 跳过: " + "、".join(skipped))
    return selected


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


def launch_browser(playwright: Any):
    args = ["--hide-scrollbars", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage"]
    chrome_path = find_chrome_executable()
    if chrome_path:
        return playwright.chromium.launch(executable_path=chrome_path, headless=True, args=args)
    return playwright.chromium.launch(headless=True, args=args)


def capture_page(page: Any, url: str) -> bytes:
    response = page.goto(url, wait_until="domcontentloaded", timeout=30000)
    if response is not None and response.status >= 400:
        raise RuntimeError(f"HTTP {response.status}")
    try:
        page.wait_for_load_state("networkidle", timeout=7000)
    except Exception:
        pass
    page.wait_for_timeout(3200)
    title = (page.title() or "").strip().lower()
    body_text = ""
    try:
        body_text = page.inner_text("body")[:1200].lower()
    except Exception:
        pass
    if ("404" in title and ("not found" in title or "不存在" in title)) or "page not found" in body_text:
        raise RuntimeError("页面返回 404")
    return page.screenshot(type="png", full_page=False)


def compress_webp(png_bytes: bytes) -> tuple[bytes, tuple[int, int], int]:
    image = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    width, height = image.size
    chosen: bytes | None = None
    chosen_quality = 0
    out_size = image.size
    for quality in (82, 76, 70, 64, 58, 52, 46, 40, 34):
        buffer = io.BytesIO()
        image.save(buffer, format="WEBP", quality=quality, method=6)
        data = buffer.getvalue()
        if len(data) <= MAX_PREVIEW_BYTES:
            chosen = data
            chosen_quality = quality
            break
    if chosen is None:
        # 极端复杂画面在低质量下仍超限时，按比例缩小后再压，保证不超过上限
        scale = 0.92
        current = image
        while scale > 0.5:
            w, h = max(1, int(width * scale)), max(1, int(height * scale))
            resized = image.resize((w, h), Image.Resampling.LANCZOS)
            buffer = io.BytesIO()
            resized.save(buffer, format="WEBP", quality=62, method=6)
            data = buffer.getvalue()
            if len(data) <= MAX_PREVIEW_BYTES:
                current = resized
                chosen = data
                chosen_quality = 62
                out_size = (w, h)
                break
            scale -= 0.06
        if chosen is None:
            buffer = io.BytesIO()
            current.save(buffer, format="WEBP", quality=35, method=6)
            chosen = buffer.getvalue()
            chosen_quality = 35
            out_size = current.size
    return chosen, out_size, chosen_quality


def load_manifest(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("previews"), dict):
            return data
    except (OSError, ValueError):
        pass
    return {"updatedAt": "", "previews": {}}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="同步开源项目首屏预览图")
    parser.add_argument("--manifest", type=Path, default=MANIFEST_FILE, help="预览映射清单路径")
    parser.add_argument("--preview-dir", type=Path, default=PREVIEW_DIR, help="预览图输出目录")
    args = parser.parse_args(argv)

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("[error] 缺少 playwright，请先安装 playwright 与 Pillow", file=sys.stderr)
        return 1

    selected = collect_repos()
    print(f"[github] 找到 {len(selected)} 个带有效 homepage 的公开仓库: " + (", ".join(r["name"] for r in selected) or "无"))
    existing = load_manifest(args.manifest)
    mapping: dict[str, str] = {
        str(key): str(value)
        for key, value in (existing.get("previews") or {}).items()
        if isinstance(key, str) and isinstance(value, str) and value
    }
    args.preview_dir.mkdir(parents=True, exist_ok=True)
    changed = False
    now = now_iso()

    with sync_playwright() as playwright:
        browser = launch_browser(playwright)
        context = browser.new_context(
            viewport=VIEWPORT,
            device_scale_factor=1,
            locale="zh-CN",
            color_scheme="light",
            user_agent=USER_AGENT,
            ignore_https_errors=True,
        )
        try:
            for repo in selected:
                name = repo["name"]
                homepage = repo["homepage"]
                target = args.preview_dir / f"{name}.webp"
                rel_path = f"assets/previews/{name}.webp"
                page = context.new_page()
                try:
                    png_bytes = capture_page(page, homepage)
                    webp_bytes, size, quality = compress_webp(png_bytes)
                    old_bytes = target.read_bytes() if target.exists() else b""
                    if old_bytes != webp_bytes:
                        target.write_bytes(webp_bytes)
                        changed = True
                    if mapping.get(name) != rel_path:
                        mapping[name] = rel_path
                        changed = True
                    print(
                        f"[preview] {name} 成功 {size[0]}x{size[1]} {len(webp_bytes)} bytes q={quality} -> {rel_path}"
                    )
                except Exception as exc:  # noqa: BLE001 - 单页失败自动跳过并保留旧图
                    print(f"[preview] {name} 跳过: {type(exc).__name__}: {str(exc)[:160]}")
                finally:
                    try:
                        page.close()
                    except Exception:
                        pass
        finally:
            context.close()
            browser.close()

    previous_map = existing.get("previews") if isinstance(existing.get("previews"), dict) else {}
    output = {
        "updatedAt": now if (changed or not existing.get("updatedAt")) else existing.get("updatedAt"),
        "previews": dict(sorted(mapping.items())),
    }
    if output != existing or previous_map != mapping:
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        args.manifest.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"已更新预览映射清单 {args.manifest}")
    else:
        print("预览图与映射清单无变化")
    return 0


if __name__ == "__main__":
    sys.exit(main())