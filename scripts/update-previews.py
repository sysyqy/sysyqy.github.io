#!/usr/bin/env python3
"""为 sysyqy 名下公开仓库同步项目预览图。

- 有有效 homepage 的仓库：无头浏览器 1280×800 截取首屏，转成不超过 120KB 的 WebP；
- 没有 homepage 的仓库：优先读取 README 中的软件截图/预览图（支持 Markdown 与 HTML img，
  SVG 用无头浏览器栅格化）；确实没有任何可用图片时，生成同风格本地工具信息卡片；
- 仓库清单优先走 GitHub REST API（Actions 内使用 GITHUB_TOKEN），不可用时退回公开页面或 activity.json 快照；
- 单个仓库失败只跳过该仓库并保留旧图，不影响整批同步。
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urljoin, urlparse

import requests
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
PREVIEW_DIR = DOCS_DIR / "assets" / "previews"
MANIFEST_FILE = DOCS_DIR / "data" / "previews.json"
ACTIVITY_FILE = DOCS_DIR / "data" / "activity.json"
CST = timezone(timedelta(hours=8))
GITHUB_USER = os.environ.get("GH_USERNAME", "sysyqy")
EXCLUDE_REPOS = {GITHUB_USER, f"{GITHUB_USER}.github.io"}
MANUAL_PREVIEWS = {"watch-echo"}
MAX_PREVIEW_BYTES = 120 * 1024
VIEWPORT = {"width": 1280, "height": 800}
README_FILES = ("README.md", "readme.md", "Readme.md", "README.MDX")
IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif")
BADGE_HINTS = (
    "badge", "shields.io", "img.shields", "badgen", "codecov", "travis",
    "coveralls", "github/workflows", "actions/workflows", "star-history",
    "visitor-badge", "repobeats", "wakatime", "commit-activity",
)
POS_HINTS = (
    "screenshot", "preview", "banner", "cover", "showcase", "demo", "interface",
    "dashboard", "app", "ui", "截图", "预览", "看板", "界面", "示例", "演示", "主界面",
)
NEG_HINTS = ("logo", "icon", "favicon", "avatar", "emoji", "button", "qr", "二维码", "sprite")

IMG_HTML_RE = re.compile(r"<img\b[^>]*?\bsrc\s*=\s*[\"']([^\"']+)[\"'][^>]*>", re.I)
IMG_ALT_RE = re.compile(r"\balt\s*=\s*[\"']([^\"']*)[\"']", re.I)
IMG_MD_RE = re.compile(r"!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+[\"'][^\"']*[\"'])?\s*\)")

LANG_COLORS = {
    "python": (53, 114, 165),
    "javascript": (241, 224, 90),
    "typescript": (49, 120, 198),
    "powershell": (91, 155, 213),
    "shell": (137, 224, 81),
    "html": (228, 77, 38),
    "css": (86, 61, 124),
    "default": (122, 162, 214),
}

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
    if host == "github.com" and (
        parsed.path.rstrip("/").lower() == f"/{GITHUB_USER}".lower()
        or parsed.path.lower().startswith(f"/{GITHUB_USER}/".lower())
    ):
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


def load_activity_snapshot() -> list[dict[str, Any]]:
    try:
        data = json.loads(ACTIVITY_FILE.read_text(encoding="utf-8"))
        repos = data.get("repos")
        if isinstance(repos, list):
            return [item for item in repos if isinstance(item, dict) and item.get("name")]
    except (OSError, ValueError):
        pass
    return []


def snapshot_repos() -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for item in load_activity_snapshot():
        result.append({
            "name": str(item.get("name") or "").strip(),
            "homepage": item.get("homepage") or "",
            "description": item.get("desc") or item.get("description") or "",
            "language": item.get("language") or "",
            "topics": item.get("topics") or [],
            "default_branch": "main",
            "fork": False,
            "archived": False,
            "private": False,
        })
    return result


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
    snapshot_map = {str(item.get("name")): item for item in snapshot_repos()}
    if not names:
        names = list(snapshot_map.keys())
    repos: list[dict[str, Any]] = []
    for name in names:
        info = snapshot_map.get(name, {})
        homepage = normalize_homepage(info.get("homepage"))
        description = str(info.get("description") or "")
        language = str(info.get("language") or "")
        topics = list(info.get("topics") or [])
        try:
            page = session.get(f"https://github.com/{GITHUB_USER}/{name}", timeout=25)
            if page.status_code == 200:
                if not description:
                    desc_match = re.search(r'<meta name="description" content="([^"]*)"', page.text)
                    if desc_match:
                        description = desc_match.group(1)
                if not language:
                    lang_match = re.search(r'itemprop="programmingLanguage">([^<]+)<', page.text)
                    if lang_match:
                        language = lang_match.group(1).strip()
                if not homepage:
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
        repos.append({
            "name": name,
            "homepage": homepage,
            "description": description,
            "language": language,
            "topics": topics,
            "default_branch": "main",
            "fork": False,
            "archived": False,
            "private": False,
        })
    return repos


def collect_repos(only: set[str] | None = None, offline: bool = False) -> list[dict[str, Any]]:
    raw = snapshot_repos() if offline else fetch_repos_from_api()
    if raw is None:
        raw = fetch_repos_from_html()
    snapshot_map = {str(item.get("name")): item for item in snapshot_repos()}
    selected: list[dict[str, Any]] = []
    skipped: list[str] = []
    seen: set[str] = set()
    for repo in raw:
        name = str(repo.get("name") or "").strip()
        if not name or name in seen or name in EXCLUDE_REPOS:
            continue
        seen.add(name)
        if only and name not in only:
            continue
        if repo.get("fork") or repo.get("archived") or repo.get("private"):
            skipped.append(f"{name}(fork/archived/private)")
            continue
        info = snapshot_map.get(name, {})
        homepage = normalize_homepage(repo.get("homepage") or info.get("homepage"))
        description = str(repo.get("description") or info.get("description") or "")
        language = str(repo.get("language") or info.get("language") or "")
        topics = repo.get("topics") if isinstance(repo.get("topics"), list) else info.get("topics") or []
        selected.append({
            "name": name,
            "homepage": homepage,
            "description": description,
            "language": language,
            "topics": [str(t) for t in topics],
            "default_branch": str(repo.get("default_branch") or "main"),
        })
    if only:
        for name in only:
            if name in seen or name in EXCLUDE_REPOS:
                continue
            info = snapshot_map.get(name, {})
            if info or (ROOT.parent / name).is_dir():
                selected.append({
                    "name": name,
                    "homepage": normalize_homepage(info.get("homepage")),
                    "description": str(info.get("description") or ""),
                    "language": str(info.get("language") or ""),
                    "topics": list(info.get("topics") or []),
                    "default_branch": "main",
                })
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


def read_readme(repo: dict[str, Any]) -> tuple[str, dict[str, Any] | None]:
    local_dir = ROOT.parent / repo["name"]
    if local_dir.is_dir():
        for filename in README_FILES:
            candidate = local_dir / filename
            if candidate.is_file():
                return candidate.read_text(encoding="utf-8", errors="replace"), {"kind": "local", "dir": local_dir}
    branch = repo.get("default_branch") or "main"
    for br in dict.fromkeys([branch, "main", "master"]):
        prefix = f"https://raw.githubusercontent.com/{GITHUB_USER}/{repo['name']}/{br}/"
        try:
            response = requests.get(prefix + "README.md", headers={"User-Agent": USER_AGENT}, timeout=20)
        except requests.RequestException:
            continue
        if response.status_code == 200 and response.text.strip():
            return response.text, {"kind": "remote", "prefix": prefix}
    return "", None


def extract_readme_images(readme_text: str) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    seen: set[str] = set()

    def add(raw_url: str, alt: str, order: int) -> None:
        url = unquote(str(raw_url or "").strip().strip("<>"))
        if not url or url.startswith(("data:", "javascript:", "#")):
            return
        cleaned = url.split("#", 1)[0].strip()
        if cleaned.lower() in seen:
            return
        seen.add(cleaned.lower())
        lower = cleaned.lower()
        alt_text = str(alt or "")
        if any(hint in lower for hint in BADGE_HINTS):
            return
        path_part = urlparse(lower).path if re.match(r"^https?://", lower) else lower
        if path_part and not path_part.endswith(IMAGE_EXTS) and ".svg" not in path_part and "image" not in lower:
            # README 里的相对图片多数带后缀；无后缀的远程图片接口仍保留候选
            if not re.match(r"^https?://", lower):
                return
        score = 0
        label = f"{path_part} {alt_text.lower()}"
        if any(hint in label for hint in POS_HINTS):
            score += 5
        if any(hint in label for hint in NEG_HINTS):
            score -= 8
        if score < 0:
            return
        candidates.append({"url": cleaned, "alt": alt_text, "score": score, "order": order})

    order = 0
    for match in IMG_HTML_RE.finditer(readme_text):
        tag = match.group(0)
        alt_match = IMG_ALT_RE.search(tag)
        order += 1
        add(match.group(1), alt_match.group(1) if alt_match else "", order)
    for match in IMG_MD_RE.finditer(readme_text):
        order += 1
        add(match.group(2), match.group(1), order)
    candidates.sort(key=lambda item: (-item["score"], item["order"]))
    return candidates


def fetch_image_bytes(url: str, base: dict[str, Any]) -> tuple[bytes, str]:
    cleaned = unquote(str(url or "").strip().strip("<>"))
    if cleaned.startswith("//"):
        cleaned = f"https:{cleaned}"
    if re.match(r"^https?://", cleaned, re.I):
        response = requests.get(cleaned, headers={"User-Agent": USER_AGENT}, timeout=25)
        response.raise_for_status()
        if len(response.content) > 12 * 1024 * 1024:
            raise RuntimeError("图片超过 12MB")
        return response.content, cleaned
    if base.get("kind") == "local":
        base_dir = Path(base["dir"]).resolve()
        candidate = (base_dir / cleaned.lstrip("/")).resolve()
        try:
            candidate.relative_to(base_dir)
        except ValueError as exc:
            raise RuntimeError("图片路径越界") from exc
        if not candidate.is_file():
            raise FileNotFoundError(str(candidate))
        return candidate.read_bytes(), f"local:{candidate}"
    if base.get("kind") == "remote":
        full = urljoin(base["prefix"], cleaned.lstrip("/"))
        response = requests.get(full, headers={"User-Agent": USER_AGENT}, timeout=25)
        response.raise_for_status()
        if len(response.content) > 12 * 1024 * 1024:
            raise RuntimeError("图片超过 12MB")
        return response.content, full
    raise RuntimeError("README 基准路径未知")


def is_svg_payload(data: bytes, url: str) -> bool:
    lower = url.lower().split("?", 1)[0]
    head = data[:300].lstrip().lower()
    return lower.endswith(".svg") or head.startswith(b"<svg") or head.startswith(b"<?xml")


def parse_svg_size(svg_text: str) -> tuple[int, int]:
    width = height = 0
    viewbox = re.search(r'viewBox\s*=\s*["\']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["\']', svg_text, re.I)
    if viewbox:
        width, height = int(float(viewbox.group(1))), int(float(viewbox.group(2)))
    w_match = re.search(r'<svg\b[^>]*\bwidth\s*=\s*["\']([\d.]+)', svg_text, re.I)
    h_match = re.search(r'<svg\b[^>]*\bheight\s*=\s*["\']([\d.]+)', svg_text, re.I)
    if w_match and h_match:
        width, height = int(float(w_match.group(1))), int(float(h_match.group(1)))
    if width <= 0 or height <= 0:
        width, height = 1280, 720
    return width, height


def rasterize_svg(page: Any, svg_bytes: bytes) -> bytes:
    svg_text = svg_bytes.decode("utf-8", errors="replace")
    width, height = parse_svg_size(svg_text)
    target_width = 1280
    target_height = max(1, round(target_width * height / width))
    payload = base64.b64encode(svg_bytes).decode("ascii")
    html = (
        "<!doctype html><html><head><meta charset='utf-8'><style>"
        "html,body{margin:0;padding:0;background:#0e1118;}"
        f"#preview-img{{display:block;width:{target_width}px;height:{target_height}px;}}"
        "</style></head><body>"
        f"<img id='preview-img' src='data:image/svg+xml;base64,{payload}' alt='preview'>"
        "</body></html>"
    )
    page.set_viewport_size({"width": target_width, "height": min(2000, max(target_height, 200))})
    page.set_content(html, wait_until="load")
    element = page.locator("#preview-img")
    element.wait_for(state="visible", timeout=8000)
    page.evaluate("() => { const img = document.getElementById('preview-img'); if (img && img.decode) { try { return img.decode().catch(() => {}); } catch (e) { return null; } } return null; }")
    page.wait_for_timeout(150)
    return element.screenshot(type="png")


def bitmap_to_png(image_bytes: bytes, max_width: int = 1280) -> bytes:
    image = Image.open(io.BytesIO(image_bytes))
    if getattr(image, "is_animated", False):
        image.seek(0)
    image = image.convert("RGB")
    if image.width > max_width:
        height = max(1, round(image.height * max_width / image.width))
        image = image.resize((max_width, height), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def font_candidates(bold: bool = False) -> list[str]:
    if bold:
        return [
            r"C:\Windows\Fonts\msyhbd.ttc",
            r"C:\Windows\Fonts\msyhbd.ttf",
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
            "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    return [
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\msyh.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]


def load_font(size: int, bold: bool = False) -> tuple[ImageFont.ImageFont, bool]:
    for candidate in font_candidates(bold):
        if Path(candidate).exists():
            try:
                return ImageFont.truetype(candidate, size), True
            except OSError:
                continue
    return ImageFont.load_default(), False


def is_ascii_only(text: str) -> bool:
    try:
        text.encode("ascii")
        return True
    except UnicodeEncodeError:
        return False


def byte_trim(text: str, max_units: float) -> str:
    units = 0.0
    out = []
    for ch in text:
        add = 0.55 if ord(ch) < 128 else 1.0
        if units + add > max_units:
            break
        units += add
        out.append(ch)
    return "".join(out).rstrip(" ,.;:/|-")


def generate_tool_card(repo: dict[str, Any]) -> bytes:
    width, height = 1280, 720
    base = Image.new("RGB", (width, height), "#0d1119")
    top = (19, 25, 36)
    bottom = (10, 14, 21)
    px = base.load()
    for y in range(height):
        t = y / (height - 1)
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        for x in range(width):
            px[x, y] = (r, g, b)
    lang_key = (repo.get("language") or "").strip().lower()
    accent = LANG_COLORS.get(lang_key, LANG_COLORS["default"])

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.ellipse((width - 470, -260, width + 230, 400), fill=(*accent, 92))
    od.ellipse((-220, height - 260, 320, height + 180), fill=(*accent, 40))
    overlay = overlay.filter(ImageFilter.GaussianBlur(110))
    image = Image.alpha_composite(base.convert("RGBA"), overlay)
    draw = ImageDraw.Draw(image, "RGBA")

    # 点阵纹理（右上区域渐隐）
    for gy in range(0, 430, 24):
        for gx in range(760, 1240, 24):
            fade_x = 1 - max(0.0, (gx - 760) / 480)
            fade_y = 1 - max(0.0, gy / 430)
            alpha = int(54 * fade_x * fade_y)
            if alpha > 3:
                draw.ellipse((gx, gy, gx + 3, gy + 3), fill=(*accent, alpha))

    # 右侧玻璃感信息面板（非伪造截图，纯装饰与仓库信息）
    panel = (790, 128, 1212, 522)
    shadow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((panel[0] + 8, panel[1] + 18, panel[2] + 8, panel[3] + 18), radius=30, fill=(0, 0, 0, 130))
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))
    image = Image.alpha_composite(image, shadow)
    draw = ImageDraw.Draw(image, "RGBA")
    draw.rounded_rectangle(panel, radius=26, fill=(24, 32, 46, 205), outline=(*accent, 92), width=2)
    draw.rounded_rectangle((panel[0] + 34, panel[1] + 34, panel[0] + 48, panel[1] + 48), radius=7, fill=(*accent, 235))
    panel_title_font, _ = load_font(30, bold=True)
    title = repo["name"] if is_ascii_only(repo["name"]) else "LOCAL TOOL"
    draw.text((panel[0] + 64, panel[1] + 26), title, font=panel_title_font, fill=(232, 239, 247, 242))
    bar_y = panel[1] + 118
    for idx, (bar_w, alpha) in enumerate(((260, 110), (330, 82), (205, 92), (286, 64), (150, 72))):
        y = bar_y + idx * 48
        draw.rounded_rectangle((panel[0] + 40, y, panel[0] + 40 + bar_w, y + 16), radius=8, fill=(*accent, alpha))
    draw.rounded_rectangle((panel[0] + 40, panel[3] - 62, panel[0] + 182, panel[3] - 26), radius=18, fill=(*accent, 68))

    # 左上角小标签
    mono_font, _ = load_font(22, bold=True)
    draw.text((88, 76), "LOCAL TOOL", font=mono_font, fill=(*accent, 230))

    # 左下角仓库名与简介
    name_font, _ = load_font(92, bold=True)
    draw.text((82, 392), repo["name"], font=name_font, fill=(244, 247, 251, 250))
    desc_font, has_cjk = load_font(30)
    description = str(repo.get("description") or "").strip()
    if description and (has_cjk or is_ascii_only(description)):
        line = byte_trim(description, 34)
        draw.text((88, 516), line, font=desc_font, fill=(178, 193, 210, 232))
    lang = str(repo.get("language") or "").strip()
    if lang:
        pill_font, _ = load_font(28, bold=True)
        text_w = int(draw.textlength(lang, font=pill_font))
        pill = (88, 610, 88 + text_w + 74, 668)
        draw.rounded_rectangle(pill, radius=29, fill=(*accent, 34), outline=(*accent, 112), width=2)
        draw.ellipse((106, 630, 124, 648), fill=(*accent, 245))
        draw.text((136, 617), lang, font=pill_font, fill=(224, 233, 244, 244))

    buffer = io.BytesIO()
    image.convert("RGB").save(buffer, format="PNG")
    return buffer.getvalue()


def load_manifest(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("previews"), dict):
            return data
    except (OSError, ValueError):
        pass
    return {"updatedAt": "", "previews": {}}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="同步开源项目预览图")
    parser.add_argument("--manifest", type=Path, default=MANIFEST_FILE, help="预览映射清单路径")
    parser.add_argument("--preview-dir", type=Path, default=PREVIEW_DIR, help="预览图输出目录")
    parser.add_argument("--only", default="", help="只处理指定仓库，多个用英文逗号分隔")
    parser.add_argument("--offline", action="store_true", help="不访问 GitHub API，直接使用 activity.json 快照与本地仓库")
    args = parser.parse_args(argv)

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("[error] 缺少 playwright，请先安装 playwright 与 Pillow", file=sys.stderr)
        return 1

    only = {item.strip() for item in args.only.split(",") if item.strip()} or None
    selected = collect_repos(only=only, offline=args.offline)
    with_home = [r["name"] for r in selected if r["homepage"]]
    without_home = [r["name"] for r in selected if not r["homepage"]]
    print(f"[github] 选中 {len(selected)} 个公开仓库；带 homepage {len(with_home)} 个（{', '.join(with_home) or '无'}）；走 README/信息卡 {len(without_home)} 个（{', '.join(without_home) or '无'}）")

    existing = load_manifest(args.manifest)
    mapping: dict[str, str] = {
        str(key): str(value)
        for key, value in (existing.get("previews") or {}).items()
        if isinstance(key, str) and isinstance(value, str) and value
    }
    args.preview_dir.mkdir(parents=True, exist_ok=True)
    changed = False
    now = now_iso()
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"})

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
                if name in MANUAL_PREVIEWS:
                    print(f"[preview] {name} 跳过（保留隔离演示手动截图）")
                    continue
                homepage = repo["homepage"]
                target = args.preview_dir / f"{name}.webp"
                rel_path = f"assets/previews/{name}.webp"
                page = context.new_page()
                try:
                    source_note = ""
                    if homepage:
                        png_bytes = capture_page(page, homepage)
                        source_note = f"主页 {homepage}"
                    else:
                        png_bytes = b""
                        readme_text, base = read_readme(repo)
                        candidates = extract_readme_images(readme_text) if base else []
                        last_error: Exception | None = None
                        for candidate in candidates[:4]:
                            try:
                                image_bytes, resolved = fetch_image_bytes(candidate["url"], base)
                                if is_svg_payload(image_bytes, resolved):
                                    png_bytes = rasterize_svg(page, image_bytes)
                                else:
                                    png_bytes = bitmap_to_png(image_bytes)
                                source_note = f"README 图片 {resolved}"
                                break
                            except Exception as exc:  # noqa: BLE001 - 尝试下一张候选图
                                last_error = exc
                        if not png_bytes:
                            png_bytes = generate_tool_card(repo)
                            source_note = "README 无可用图片，已生成本地工具信息卡"
                            if last_error is not None:
                                print(f"[preview] {name} README 图片失败（{type(last_error).__name__}: {str(last_error)[:80]}），改用信息卡")
                    webp_bytes, size, quality = compress_webp(png_bytes)
                    old_bytes = target.read_bytes() if target.exists() else b""
                    if old_bytes != webp_bytes:
                        target.write_bytes(webp_bytes)
                        changed = True
                    if mapping.get(name) != rel_path:
                        mapping[name] = rel_path
                        changed = True
                    print(
                        f"[preview] {name} 成功 {size[0]}x{size[1]} {len(webp_bytes)} bytes q={quality} [{source_note}] -> {rel_path}"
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
    session.close()

    previous_map = existing.get("previews") if isinstance(existing.get("previews"), dict) else {}
    output: dict[str, Any] = {
        "updatedAt": now if (changed or not existing.get("updatedAt")) else existing.get("updatedAt"),
        "previews": dict(sorted(mapping.items())),
    }
    if isinstance(existing.get("previewsDark"), dict):
        output["previewsDark"] = dict(sorted(existing["previewsDark"].items()))
    if isinstance(existing.get("darkToneRepos"), list):
        output["darkToneRepos"] = list(existing["darkToneRepos"])
    if output != existing or previous_map != mapping:
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        args.manifest.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"已更新预览映射清单 {args.manifest}")
    else:
        print("预览图与映射清单无变化")
    return 0


if __name__ == "__main__":
    sys.exit(main())