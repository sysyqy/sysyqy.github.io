#!/usr/bin/env python3
"""把 iCloud 等目录里的新原图安全导入摄影集。

流程：三重查重（原始文件名 / SHA-256 / dHash）→ 读取拍摄时间与原始 GPS →
脱敏为城市或区县中心 → 生成 2400px 展示图与 960px 缩略图（不携带任何 EXIF / GPS）→
追加 docs/content.json 的 gallery，并按真实拍摄年份重建 timeline 年度节点。
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

try:
    from pillow_heif import register_heif_opener  # type: ignore

    register_heif_opener()
except Exception:
    pass

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff", ".bmp"}
VIDEO_EXTS = {".mov", ".mp4", ".m4v", ".avi", ".3gp", ".mkv"}
CATEGORY_CONFIG = {
    "鸟类摄影": {"folder": "bird", "prefix": "bird"},
    "风光人文": {"folder": "Photography", "prefix": "photo"},
}
CATEGORY_ALIASES = {
    "bird": "鸟类摄影",
    "鸟类": "鸟类摄影",
    "鸟类摄影": "鸟类摄影",
    "photography": "风光人文",
    "photo": "风光人文",
    "风光": "风光人文",
    "风光人文": "风光人文",
}
MAX_BYTES = 1024 * 1024
THUMB_MAX_BYTES = 200 * 1024
MAIN_MAX_SIDE = 2400
THUMB_MAX_SIDE = 960
BATCH_TITLE_PREFIX = "photo"

DEFAULT_TIMELINE_NOTE = (
    "nodes 按时间先后排列。手动文字节点直接加在 nodes 里，例如 "
    '{"date":"2022","title":"标题","text":"一句事实描述"}；'
    '带 "autoYear" 的年度照片节点与带 "autoMonth" 的月份节点由 scripts/import_photos.py 按实际导入照片的拍摄日期自动重建，'
    "年度节点的 months 数组保存全年各月索引，不要手改 photos 数组。"
)
DEFAULT_MANUAL_NODES = [
    {"date": "2008.08.12", "title": "起点", "text": ""},
    {"date": "2023", "title": "加入 GitHub", "text": "开始创作，把做过的东西慢慢整理上来。"},
]

# 离线城市/区县中心表：只保存公开城市或区县中心坐标，绝不回写原图精确 GPS。
DISTRICT_BOXES = [
    # name, (lat_min, lat_max, lon_min, lon_max), (lon_center, lat_center)
    ("广州 · 从化", (23.55, 23.95, 113.40, 114.05), (113.58, 23.55)),
    ("广州 · 增城", (23.00, 23.56, 113.63, 114.05), (113.81, 23.29)),
    ("广州 · 番禺", (22.85, 23.06, 113.20, 113.58), (113.38, 22.94)),
    ("广州 · 南沙", (22.55, 22.90, 113.20, 113.65), (113.52, 22.80)),
]
CITY_CENTERS = [
    ("广州", 113.2644, 23.1291),
    ("深圳", 114.0579, 22.5431),
    ("香港", 114.1694, 22.3193),
    ("东莞", 113.7518, 23.0207),
    ("佛山", 113.1214, 23.0215),
    ("珠海", 113.5767, 22.2707),
    ("澳门", 113.5439, 22.1987),
    ("中山", 113.3928, 22.5176),
    ("江门", 113.0819, 22.5787),
    ("惠州", 114.4162, 23.1115),
    ("清远", 113.0560, 23.6820),
    ("河源", 114.6973, 23.7434),
    ("韶关", 113.5972, 24.8104),
    ("肇庆", 112.4651, 23.0472),
    ("汕头", 116.6819, 23.3541),
    ("湛江", 110.3594, 21.2707),
    ("梅州", 116.1226, 24.2886),
    ("汕尾", 115.3753, 22.7862),
    ("阳江", 111.9822, 21.8582),
    ("茂名", 110.9255, 21.6630),
    ("云浮", 112.0444, 22.9298),
    ("潮州", 116.6226, 23.6567),
    ("揭阳", 116.3728, 23.5499),
    ("南宁", 108.3669, 22.8170),
    ("桂林", 110.2900, 25.2736),
    ("柳州", 109.4281, 24.3264),
    ("海口", 110.1999, 20.0440),
    ("三亚", 109.5119, 18.2528),
    ("长沙", 112.9388, 28.2282),
    ("武汉", 114.3054, 30.5931),
    ("南昌", 115.8582, 28.6829),
    ("赣州", 114.9348, 25.8311),
    ("福州", 119.2965, 26.0745),
    ("厦门", 118.0894, 24.4798),
    ("杭州", 120.1551, 30.2741),
    ("湖州", 120.0876, 30.8923),
    ("宁波", 121.5503, 29.8746),
    ("温州", 120.6994, 27.9943),
    ("南京", 118.7969, 32.0603),
    ("苏州", 120.5853, 31.2989),
    ("上海", 121.4737, 31.2304),
    ("无锡", 120.3119, 31.4912),
    ("常州", 119.9741, 31.8112),
    ("合肥", 117.2272, 31.8206),
    ("济南", 117.1201, 36.6512),
    ("青岛", 120.3826, 36.0671),
    ("郑州", 113.6254, 34.7466),
    ("北京", 116.4074, 39.9042),
    ("天津", 117.2009, 39.0842),
    ("石家庄", 114.5149, 38.0428),
    ("太原", 112.5489, 37.8706),
    ("西安", 108.9398, 34.3416),
    ("成都", 104.0665, 30.5728),
    ("重庆", 106.5516, 29.5630),
    ("昆明", 102.8329, 24.8801),
    ("贵阳", 106.6302, 26.6470),
    ("沈阳", 123.4315, 41.8057),
    ("大连", 121.6147, 38.9140),
    ("长春", 125.3235, 43.8171),
    ("哈尔滨", 126.5349, 45.8038),
    ("兰州", 103.8343, 36.0611),
    ("西宁", 101.7782, 36.6171),
    ("银川", 106.2309, 38.4872),
    ("乌鲁木齐", 87.6168, 43.8256),
    ("拉萨", 91.1409, 29.6456),
    ("呼和浩特", 111.7492, 40.8426),
    ("台北", 121.5654, 25.0330),
    ("东京", 139.6917, 35.6895),
    ("大阪", 135.5023, 34.6937),
    ("首尔", 126.9780, 37.5665),
    ("新加坡", 103.8198, 1.3521),
    ("曼谷", 100.5018, 13.7563),
    ("吉隆坡", 101.6869, 3.1390),
    ("悉尼", 151.2093, -33.8688),
    ("墨尔本", 144.9631, -37.8136),
    ("伦敦", -0.1276, 51.5072),
    ("巴黎", 2.3522, 48.8566),
    ("柏林", 13.4050, 52.5200),
    ("罗马", 12.4964, 41.9028),
    ("马德里", -3.7038, 40.4168),
    ("纽约", -74.0060, 40.7128),
    ("洛杉矶", -118.2437, 34.0522),
    ("旧金山", -122.4194, 37.7749),
    ("西雅图", -122.3321, 47.6062),
    ("芝加哥", -87.6298, 41.8781),
    ("多伦多", -79.3832, 43.6532),
    ("温哥华", -123.1207, 49.2827),
    ("迪拜", 55.2708, 25.2048),
    ("莫斯科", 37.6173, 55.7558),
    ("伊斯坦布尔", 28.9784, 41.0082),
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def dhash64(gray: Image.Image) -> int:
    small = gray.resize((9, 8), Image.Resampling.LANCZOS)
    pixels = list(small.tobytes())
    value = 0
    for row in range(8):
        base = row * 9
        for col in range(8):
            value = (value << 1) | (1 if pixels[base + col] > pixels[base + col + 1] else 0)
    return value


def gray_fingerprint(gray: Image.Image) -> tuple[float, ...]:
    small = gray.resize((16, 16), Image.Resampling.LANCZOS)
    return tuple(round(v / 255.0, 4) for v in small.tobytes())


def image_fingerprint(path: Path) -> dict:
    with Image.open(path) as im:
        oriented = ImageOps.exif_transpose(im)
        gray = oriented.convert("L")
        ratio = gray.width / gray.height if gray.height else 0
        dhash_int = dhash64(gray)
        return {
            "sha256": sha256_file(path),
            "dhash": dhash_int,
            "dhash_hex": f"{dhash_int:016x}",
            "gray": gray_fingerprint(gray),
            "ratio": ratio,
        }


def similar_fingerprint(a: dict, b: dict, threshold: int) -> tuple[bool, str]:
    if a.get("sha256") and b.get("sha256") and a["sha256"] == b["sha256"]:
        return True, "文件摘要相同"
    if a.get("ratio") and b.get("ratio"):
        ratio_diff = abs(a["ratio"] - b["ratio"]) / max(a["ratio"], b["ratio"], 1e-6)
        if ratio_diff > 0.06:
            return False, ""
    b_hash = b.get("dhash")
    if isinstance(b_hash, str):
        try:
            b_hash = int(b_hash, 16)
        except ValueError:
            b_hash = 0
    if b_hash is None:
        return False, ""
    hamming = (int(a["dhash"]) ^ int(b_hash)).bit_count()
    if hamming <= threshold:
        return True, f"dHash 距离 {hamming}"
    if "gray" in b and isinstance(b.get("gray"), (list, tuple)):
        gray_diff = sum(abs(x - y) for x, y in zip(a["gray"], b["gray"])) / len(a["gray"])
        if hamming <= threshold + 4 and gray_diff <= 0.035:
            return True, f"灰度指纹接近（dHash {hamming}）"
    return False, ""


def ratio_text(value) -> float | None:
    if isinstance(value, (tuple, list)) and len(value) == 2:
        try:
            den = float(value[1])
            return float(value[0]) / den if den else None
        except (TypeError, ValueError, ZeroDivisionError):
            return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def trim_number(value: float, decimals: int = 1) -> str:
    text = f"{value:.{decimals}f}"
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text


def clean_text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, bytes):
        value = value.decode("utf-8", errors="ignore")
    return str(value).replace("\x00", "").strip()


def extract_safe_exif(im: Image.Image) -> dict:
    """只读取白名单里的 6 项拍摄参数，不读取 GPS、作者、版权与序列号。"""
    result: dict[str, str] = {}
    try:
        exif = im.getexif()
    except Exception:
        return result
    try:
        exif_ifd = exif.get_ifd(0x8769)
    except Exception:
        exif_ifd = {}

    make = clean_text(exif.get(0x010F))
    model = clean_text(exif.get(0x0110))
    if make and model and not model.upper().startswith(make.upper()):
        result["camera"] = f"{make} {model}"
    elif model:
        result["camera"] = model
    elif make:
        result["camera"] = make

    lens = clean_text(exif_ifd.get(0xA434))
    if lens:
        result["lens"] = lens

    focal = ratio_text(exif_ifd.get(0x920A))
    if focal and focal > 0:
        result["focal"] = f"{trim_number(focal, 1)}mm"

    fnumber = ratio_text(exif_ifd.get(0x829D))
    if fnumber and fnumber > 0:
        result["aperture"] = f"f/{trim_number(fnumber, 1)}"

    exposure = ratio_text(exif_ifd.get(0x829A))
    if exposure and exposure > 0:
        if exposure < 1:
            result["shutter"] = f"1/{max(1, round(1 / exposure))}s"
        else:
            result["shutter"] = f"{trim_number(exposure, 1)}s"

    iso = exif_ifd.get(0x8827)
    if isinstance(iso, (tuple, list)):
        iso = iso[0] if iso else None
    if iso is not None:
        try:
            iso_num = int(round(float(iso)))
            if iso_num > 0:
                result["iso"] = f"ISO {iso_num}"
        except (TypeError, ValueError):
            pass
    return result


def to_float(value) -> float | None:
    try:
        if isinstance(value, tuple) and len(value) == 2:
            return float(value[0]) / float(value[1]) if float(value[1]) else None
        return float(value)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def dms_to_degrees(value) -> float | None:
    if not isinstance(value, (tuple, list)) or len(value) < 1:
        return None
    parts = [to_float(v) for v in value[:3]]
    if not parts or any(p is None for p in parts):
        return None
    degrees = parts[0]
    if len(parts) > 1:
        degrees += parts[1] / 60.0
    if len(parts) > 2:
        degrees += parts[2] / 3600.0
    return degrees


def extract_raw_datetime(im: Image.Image) -> datetime | None:
    try:
        exif = im.getexif()
    except Exception:
        return None
    try:
        exif_ifd = exif.get_ifd(0x8769)
    except Exception:
        exif_ifd = {}
    raw_candidates = [exif_ifd.get(0x9003), exif_ifd.get(0x9004), exif.get(0x0132)]
    for raw in raw_candidates:
        text = clean_text(raw)
        if not text:
            continue
        for fmt in ("%Y:%m:%d %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%Y:%m:%d", "%Y-%m-%d"):
            try:
                dt = datetime.strptime(text[:19] if "%H" in fmt else text[:10], fmt)
                if 1990 <= dt.year <= 2100:
                    return dt
            except ValueError:
                continue
    return None


FILENAME_DATE_RE = re.compile(r"(?<!\d)(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)")


def extract_filename_datetime(name: str) -> datetime | None:
    for match in FILENAME_DATE_RE.finditer(name):
        y, m, d = match.groups()
        try:
            return datetime(int(y), int(m), int(d))
        except ValueError:
            continue
    return None


def extract_datetime(path: Path, im: Image.Image) -> tuple[datetime, str]:
    dt = extract_raw_datetime(im)
    if dt:
        return dt, "exif"
    name_dt = extract_filename_datetime(path.name)
    if name_dt:
        return name_dt, "filename"
    mtime = datetime.fromtimestamp(path.stat().st_mtime)
    return mtime, "mtime"


def extract_raw_gps(im: Image.Image) -> tuple[float, float] | None:
    try:
        exif = im.getexif()
        gps = exif.get_ifd(0x8825) if exif else {}
    except Exception:
        return None
    if not gps:
        return None
    lat = dms_to_degrees(gps.get(2))
    lon = dms_to_degrees(gps.get(4))
    if lat is None or lon is None:
        return None
    lat_ref = clean_text(gps.get(1)).upper()[:1] or "N"
    lon_ref = clean_text(gps.get(3)).upper()[:1] or "E"
    if lat_ref == "S":
        lat = -lat
    if lon_ref == "W":
        lon = -lon
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    if abs(lat) < 0.01 and abs(lon) < 0.01:
        return None
    return lat, lon


def resolve_location(lat: float | None, lon: float | None) -> tuple[str | None, list[float] | None]:
    """把精确 GPS 降级为城市/区县中心名称与公开中心坐标。"""
    if lat is None or lon is None:
        return None, None
    for name, (lat_min, lat_max, lon_min, lon_max), (clon, clat) in DISTRICT_BOXES:
        if lat_min <= lat <= lat_max and lon_min <= lon <= lon_max:
            return name, [round(clon, 4), round(clat, 4)]
    best_name = None
    best_center = None
    best_dist = None
    for name, clon, clat in CITY_CENTERS:
        dx = (lon - clon) * 102.0 * max(0.2, abs(math.cos(math.radians(lat))))
        dy = (lat - clat) * 111.0
        km = dx * dx + dy * dy
        if best_dist is None or km < best_dist:
            best_dist = km
            best_name = name
            best_center = [round(clon, 4), round(clat, 4)]
    if best_dist is None or best_dist > 550.0 ** 2:
        return None, None
    return best_name, best_center


def to_srgb_rgb(im: Image.Image) -> Image.Image:
    try:
        oriented = ImageOps.exif_transpose(im)
    except Exception:
        oriented = im
    icc = oriented.info.get("icc_profile")
    if icc:
        try:
            src_profile = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            dst_profile = ImageCms.createProfile("sRGB")
            converted = ImageCms.profileToProfile(
                oriented.convert("RGB"), src_profile, dst_profile, outputMode="RGB"
            )
            return Image.frombytes("RGB", converted.size, converted.tobytes())
        except Exception:
            pass
    if oriented.mode in ("RGBA", "LA") or "transparency" in oriented.info:
        canvas = Image.new("RGBA", oriented.size, (255, 255, 255, 255))
        canvas.alpha_composite(oriented.convert("RGBA"))
        rgb = canvas.convert("RGB")
    else:
        rgb = oriented.convert("RGB")
    return Image.frombytes("RGB", rgb.size, rgb.tobytes())


def encode_webp(im: Image.Image, max_side: int, max_bytes: int, start_quality: int) -> tuple[tuple[int, int], bytes, int]:
    work = im.copy()
    work.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    qualities = list(range(start_quality, 39, -4)) + list(range(38, 19, -2))
    for quality in qualities:
        buf = io.BytesIO()
        work.save(buf, format="WEBP", quality=quality, method=4)
        data = buf.getvalue()
        if len(data) <= max_bytes:
            return work.size, data, quality
    raise RuntimeError(f"无法在质量下限内压到 {max_bytes} 字节以内")


def next_sequence(docs_dir: Path, folder: str, prefix: str, gallery: list) -> tuple[int, set[str]]:
    used = set()
    for item in gallery:
        src = str(item.get("src", ""))
        if src:
            used.add(src)
    folder_path = docs_dir / "photos" / folder
    if folder_path.is_dir():
        for file in folder_path.iterdir():
            if file.is_file() and file.suffix.lower() in IMAGE_EXTS:
                used.add(f"photos/{folder}/{file.name}")
    highest = 0
    for src in used:
        name = Path(src).stem
        if name.startswith(prefix + "-"):
            suffix = name[len(prefix) + 1 :]
            if suffix.isdigit():
                highest = max(highest, int(suffix))
    return highest + 1, used


def scan_existing(docs_dir: Path) -> list[dict]:
    existing = []
    for folder in ("bird", "Photography"):
        folder_path = docs_dir / "photos" / folder
        if not folder_path.is_dir():
            continue
        for path in sorted(folder_path.iterdir()):
            if not path.is_file() or path.suffix.lower() not in IMAGE_EXTS:
                continue
            try:
                fp = image_fingerprint(path)
            except Exception as exc:
                print(f"警告：已有照片无法读取指纹，跳过 {path.name}：{exc}", file=sys.stderr)
                continue
            fp["label"] = f"photos/{folder}/{path.name}"
            existing.append(fp)
    return existing


def infer_category(source_dir: Path, raw_category: str | None) -> str:
    if raw_category:
        key = raw_category.strip()
        if key in CATEGORY_ALIASES:
            return CATEGORY_ALIASES[key]
        if key.lower() in CATEGORY_ALIASES:
            return CATEGORY_ALIASES[key.lower()]
        raise SystemExit(f"无法识别分类：{raw_category}（可选：鸟类摄影 / 风光人文）")
    lowered = source_dir.name.strip().lower()
    if lowered in CATEGORY_ALIASES:
        return CATEGORY_ALIASES[lowered]
    if "icloud" in lowered or lowered == "raw":
        return "风光人文"
    raise SystemExit("请用 --category 指定分类：鸟类摄影 或 风光人文")


def list_source_files(source_dir: Path) -> tuple[list[Path], int]:
    files = []
    videos = 0
    for path in sorted(source_dir.rglob("*")):
        if not path.is_file() or path.name.startswith("."):
            continue
        suffix = path.suffix.lower()
        if suffix in VIDEO_EXTS:
            videos += 1
            continue
        if suffix in IMAGE_EXTS:
            files.append(path)
    return files, videos


def load_dedup_entries(tracked_path: Path, local_index_path: Path) -> list[dict]:
    merged: dict[str, dict] = {}
    for path in (tracked_path, local_index_path):
        if not path.is_file():
            continue
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"警告：防重索引读取失败 {path}：{exc}", file=sys.stderr)
            continue
        photos = raw.get("photos", []) if isinstance(raw, dict) else raw
        if not isinstance(photos, list):
            continue
        for entry in photos:
            if not isinstance(entry, dict):
                continue
            sha = str(entry.get("sha256") or "")
            src = str(entry.get("src") or "")
            if not sha and not src:
                continue
            key = f"{sha}|{src}"
            current = merged.get(key)
            if current is None:
                merged[key] = dict(entry)
            else:
                for k, v in entry.items():
                    if v not in (None, "") and (k not in current or current.get(k) in (None, "")):
                        current[k] = v
    return list(merged.values())


def entry_stem_lower(entry: dict) -> str:
    stem = entry.get("stemLower")
    if stem:
        return str(stem).lower()
    name = entry.get("originalName") or ""
    return Path(str(name)).stem.lower()


def build_dedup_fingerprint(entry: dict) -> dict:
    dhash_hex = str(entry.get("dhash") or "0")
    try:
        dhash_int = int(dhash_hex, 16)
    except ValueError:
        dhash_int = 0
    w = entry.get("w")
    h = entry.get("h")
    ratio = entry.get("ratio")
    if ratio is None:
        try:
            ratio = float(w) / float(h) if w and h else None
        except (TypeError, ValueError, ZeroDivisionError):
            ratio = None
    return {
        "sha256": str(entry.get("sha256") or ""),
        "dhash": dhash_int,
        "dhash_hex": f"{dhash_int:016x}",
        "ratio": ratio,
        "label": str(entry.get("src") or entry.get("originalName") or "已入库照片"),
        "originalName": str(entry.get("originalName") or ""),
    }


def match_existing(path: Path, fp: dict, known_entries: list[dict], existing_photos: list[dict], session_entries: list[dict], threshold: int) -> str | None:
    stem_lower = path.stem.lower()
    name_lower = path.name.lower()
    for entry in known_entries + session_entries:
        stored_stem = entry_stem_lower(entry)
        stored_name = str(entry.get("originalName") or "").lower()
        if stem_lower and (stem_lower == stored_stem or name_lower == stored_name):
            return f"原始文件名重复：已入库 {entry.get('originalName') or entry.get('src') or '未知文件'}"
    for entry in known_entries:
        stored_sha = str(entry.get("sha256") or "")
        if stored_sha and stored_sha == fp["sha256"]:
            return f"SHA-256 重复：已入库 {entry.get('src') or entry.get('originalName') or '未知文件'}"
        if stored_sha:
            cmp = build_dedup_fingerprint(entry)
            ok, reason = similar_fingerprint(fp, cmp, threshold)
            if ok:
                return f"画面相似重复：{entry.get('src') or entry.get('originalName') or '已入库照片'}（{reason}）"
    for old in existing_photos:
        ok, reason = similar_fingerprint(fp, old, threshold)
        if ok:
            return f"已有照片 {old['label']}（{reason}）"
    for entry in session_entries:
        cmp = build_dedup_fingerprint(entry)
        ok, reason = similar_fingerprint(fp, cmp, threshold)
        if ok:
            return f"本次待导入的 {entry.get('originalName')}（{reason}）"
    return None


def timeline_sort_key(date_text: str) -> tuple[int, int, int]:
    parts = [p for p in re.split(r"[^\d]+", str(date_text)) if p]
    nums = [int(p) for p in parts[:3]]
    while len(nums) < 3:
        nums.append(0 if len(nums) == 0 else 1)
    return nums[0], nums[1], nums[2]


def pick_timeline_photos(items: list[dict], limit: int = 8) -> list[dict]:
    ordered = sorted(items, key=lambda it: (str(it.get("takenAt") or ""), str(it.get("src") or "")))
    n = len(ordered)
    if n <= limit:
        chosen = ordered
    else:
        indexes = sorted({round(i * (n - 1) / (limit - 1)) for i in range(limit)})
        chosen = [ordered[i] for i in indexes]
    result = []
    for it in chosen:
        result.append({
            "src": it.get("src", ""),
            "thumb": str(it.get("src", "")).replace("photos/", "photos/thumbs/", 1),
            "title": it.get("title", ""),
            "takenAt": it.get("takenAt", ""),
            "location": it.get("location", ""),
            "w": it.get("w"),
            "h": it.get("h"),
        })
    return result


def rebuild_timeline(content: dict) -> dict:
    existing_tl = content.get("timeline") if isinstance(content.get("timeline"), dict) else {}
    manual_nodes = [n for n in existing_tl.get("nodes", []) if isinstance(n, dict) and not n.get("autoYear")]
    if not manual_nodes:
        manual_nodes = [dict(n) for n in DEFAULT_MANUAL_NODES]
    by_year: dict[int, list[dict]] = defaultdict(list)
    for item in content.get("gallery", []):
        if not isinstance(item, dict):
            continue
        y = item.get("year")
        if isinstance(y, bool) or not isinstance(y, int):
            taken = str(item.get("takenAt") or "")
            match = re.match(r"^(\d{4})", taken)
            if not match:
                continue
            y = int(match.group(1))
        if not item.get("takenAt"):
            continue
        by_year[y].append(item)
    auto_nodes = []
    for year in sorted(by_year):
        items = by_year[year]
        by_month: dict[str, list[dict]] = defaultdict(list)
        for item in items:
            m = re.match(r"^(\d{4})-(\d{2})", str(item.get("takenAt") or ""))
            if m:
                by_month[m.group(0)].append(item)
        months = []
        for ym in sorted(by_month):
            month_items = by_month[ym]
            months.append({
                "date": ym.replace("-", "."),
                "title": f"{ym[:4]} 年 {int(ym[5:7])} 月",
                "autoMonth": ym,
                "count": len(month_items),
                "photos": pick_timeline_photos(month_items, 4),
            })
        auto_nodes.append({
            "date": str(year),
            "title": str(year),
            "autoYear": year,
            "count": len(items),
            "photos": pick_timeline_photos(items, 8),
            "months": months,
        })
    nodes = manual_nodes + auto_nodes
    nodes.sort(key=lambda n: timeline_sort_key(str(n.get("date") or "")))
    content["timeline"] = {
        "_如何修改": existing_tl.get("_如何修改") or DEFAULT_TIMELINE_NOTE,
        "nodes": nodes,
    }
    return content["timeline"]


def write_dedup_artifacts(repo_root: Path, docs_dir: Path, entries: list[dict], updated_at: str) -> None:
    local_dir = repo_root / "local_photo_dedup"
    local_dir.mkdir(parents=True, exist_ok=True)
    sanitized = []
    for entry in entries:
        clean = {
            "originalName": entry.get("originalName", ""),
            "stemLower": entry_stem_lower(entry),
            "takenAt": entry.get("takenAt", ""),
            "location": entry.get("location", ""),
            "src": entry.get("src", ""),
            "thumb": entry.get("thumb", ""),
            "sha256": entry.get("sha256", ""),
            "sha256_12": str(entry.get("sha256", ""))[:12],
            "dhash": entry.get("dhash", ""),
            "category": entry.get("category", ""),
            "year": entry.get("year"),
            "w": entry.get("w"),
            "h": entry.get("h"),
            "importedAt": entry.get("importedAt", ""),
        }
        sanitized.append(clean)
    local_payload = {
        "_说明": "本机照片防重台账，不纳入 git；scripts/photo_hashes.json 为不含本机路径的脱敏同步副本。",
        "updatedAt": updated_at,
        "photos": sanitized,
    }
    (local_dir / "dedup_index.json").write_text(
        json.dumps(local_payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    tracked_path = repo_root / "scripts" / "photo_hashes.json"
    tracked_payload = {
        "_说明": "脱敏后的照片指纹索引，用于追加照片时检查原始文件名、SHA-256 与 dHash；不记录本机路径。",
        "updatedAt": updated_at,
        "photos": sanitized,
    }
    tracked_path.write_text(
        json.dumps(tracked_payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    lines = [
        "# 照片防重导入台账",
        "",
        f"更新时间：{updated_at}",
        "",
        "原始目录与本台账目录已在 `.gitignore` 中排除，只保留在本机；脱敏指纹同步写入 `scripts/photo_hashes.json`。",
        "",
        "| 原始文件名 | 拍摄日期 | 脱敏地点 | 网站成品文件名 | SHA-256 前 12 位 | dHash | 导入时间 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for entry in sorted(sanitized, key=lambda e: (str(e.get("importedAt") or ""), str(e.get("originalName") or ""))):
        def cell(value) -> str:
            return str(value if value not in (None, "") else "—").replace("|", "\\|").replace("\n", " ")
        lines.append(
            "| "
            + " | ".join([
                cell(entry.get("originalName")),
                cell(entry.get("takenAt")),
                cell(entry.get("location")),
                cell(entry.get("src")),
                cell(entry.get("sha256_12")),
                cell(entry.get("dhash")),
                cell(entry.get("importedAt")),
            ])
            + " |"
        )
    (local_dir / "PHOTO_DEDUP_LOG.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="导入摄影集新原图：三重查重（原始文件名 + SHA-256 + dHash），读取时间与原始 GPS 并脱敏为城市/区县中心，生成无 EXIF/GPS 的 2400px 大图与 960px 缩略图，追加 docs/content.json 与 timeline 年度节点。"
    )
    parser.add_argument(
        "source_dir",
        nargs="?",
        default=None,
        help="待导入的原图目录；默认使用 docs/photos/Photography/iCloud 照片",
    )
    parser.add_argument("--category", default=None, help="分类：鸟类摄影 或 风光人文（默认自动推断，iCloud 目录默认为风光人文）")
    parser.add_argument("--docs", default=str(Path(__file__).resolve().parent.parent / "docs"), help="站点 docs 目录，默认是脚本上一级的 docs")
    parser.add_argument("--dry-run", action="store_true", help="只预览查重与年份筛选结果，不写入任何文件")
    parser.add_argument("--similar-threshold", type=int, default=6, help="dHash 近似判定阈值（0-64，默认 6；越小越严格）")
    parser.add_argument("--min-year", type=int, default=2024, help="只导入不早于该年份的照片（默认 2024）")
    parser.add_argument("--max-year", type=int, default=None, help="可选，只导入不晚于该年份的照片（默认不设上限）")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.similar_threshold < 0 or args.similar_threshold > 64:
        parser.error("--similar-threshold 必须在 0 到 64 之间")

    repo_root = Path(__file__).resolve().parent.parent
    docs_dir = Path(args.docs).expanduser().resolve()
    default_source = docs_dir / "photos" / "Photography" / "iCloud 照片"
    source_dir = Path(args.source_dir).expanduser().resolve() if args.source_dir else default_source.resolve()
    if not source_dir.is_dir():
        print(f"错误：来源目录不存在：{source_dir}", file=sys.stderr)
        return 2
    content_path = docs_dir / "content.json"
    if not content_path.is_file():
        print(f"错误：找不到 {content_path}", file=sys.stderr)
        return 2

    category = infer_category(source_dir, args.category)
    cfg = CATEGORY_CONFIG[category]
    with content_path.open("r", encoding="utf-8") as fh:
        content = json.load(fh)
    gallery = content.setdefault("gallery", [])
    if not isinstance(gallery, list):
        print("错误：content.json 的 gallery 不是数组", file=sys.stderr)
        return 2

    tracked_path = repo_root / "scripts" / "photo_hashes.json"
    local_index_path = repo_root / "local_photo_dedup" / "dedup_index.json"
    known_entries = load_dedup_entries(tracked_path, local_index_path)
    existing_photos = scan_existing(docs_dir)
    print(f"已入库图库：{len(existing_photos)} 张；防重台账记录：{len(known_entries)} 条")

    source_files, video_count = list_source_files(source_dir)
    print(f"扫描目录：{source_dir.name}")
    print(f"静态图候选：{len(source_files)} 张；已忽略实况/视频文件：{video_count} 个")

    accepted: list[dict] = []
    skipped: list[tuple[str, str, str]] = []
    session_entries: list[dict] = []
    date_source_counts: Counter[str] = Counter()
    year_counts: Counter[int] = Counter()
    unresolved_gps = 0
    zero_gps = 0
    for path in source_files:
        try:
            fp = image_fingerprint(path)
        except Exception as exc:
            skipped.append((path.name, "读取失败", f"无法读取图片：{exc}"))
            continue
        try:
            with Image.open(path) as im:
                dt, date_source = extract_datetime(path, im)
                raw_gps = extract_raw_gps(im)
                safe_exif = extract_safe_exif(im)
        except Exception as exc:
            skipped.append((path.name, "读取失败", f"无法读取 EXIF/时间：{exc}"))
            continue
        year = dt.year
        if year < args.min_year or (args.max_year is not None and year > args.max_year):
            skipped.append((path.name, "年份超出范围", f"拍摄年份 {year} 不在 {args.min_year}–{args.max_year or '最新'} 内"))
            continue
        matched = match_existing(path, fp, known_entries, existing_photos, session_entries, args.similar_threshold)
        if matched:
            label = "原始文件名重复" if matched.startswith("原始文件名重复") else ("SHA-256 重复" if matched.startswith("SHA-256") else "画面相似重复")
            skipped.append((path.name, label, matched))
            continue
        if raw_gps:
            location, coords = resolve_location(raw_gps[0], raw_gps[1])
            if not location:
                unresolved_gps += 1
        else:
            location, coords = None, None
            zero_gps += 1
        date_source_counts[date_source] += 1
        year_counts[year] += 1
        accepted.append({
            "path": path,
            "fingerprint": fp,
            "takenAt": dt.strftime("%Y-%m-%d"),
            "year": year,
            "dateSource": date_source,
            "location": location,
            "coords": coords,
            "safe_exif": safe_exif,
        })
        session_entries.append({
            "originalName": path.name,
            "stemLower": path.stem.lower(),
            "sha256": fp["sha256"],
            "dhash": fp["dhash_hex"],
            "ratio": fp["ratio"],
            "takenAt": dt.strftime("%Y-%m-%d"),
            "location": location or "",
            "src": "",
        })

    skipped_counts = Counter(label for _, label, _ in skipped)
    print(f"跳过：{len(skipped)} 张（{', '.join(f'{k} {v}' for k, v in skipped_counts.items()) or '无'}）")
    for name, label, reason in skipped[:30]:
        print(f"  跳过 {name} [{label}] -> {reason}")
    if len(skipped) > 30:
        print(f"  ……其余 {len(skipped) - 30} 张跳过明细省略")
    print(f"可导入：{len(accepted)} 张；年份分布：" + (", ".join(f"{y}年 {n} 张" for y, n in sorted(year_counts.items())) or "无"))
    print("时间来源：" + ", ".join(f"{k} {v}" for k, v in sorted(date_source_counts.items())) + f"；无 GPS {zero_gps} 张；GPS 未映射 {unresolved_gps} 张")

    if not accepted:
        print("没有需要导入的新照片。")
        return 0

    seq, used_rel = next_sequence(docs_dir, cfg["folder"], cfg["prefix"], gallery)
    folder_dir = docs_dir / "photos" / cfg["folder"]
    thumb_dir = docs_dir / "photos" / "thumbs" / cfg["folder"]
    if not args.dry_run:
        folder_dir.mkdir(parents=True, exist_ok=True)
        thumb_dir.mkdir(parents=True, exist_ok=True)

    new_items = []
    new_entries = []
    manifest = []
    now_text = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    for entry in accepted:
        path = entry["path"]
        number = seq
        while True:
            stem = f"{cfg['prefix']}-{number:02d}"
            rel_src = f"photos/{cfg['folder']}/{stem}.webp"
            if rel_src not in used_rel and not (folder_dir / f"{stem}.webp").exists():
                break
            number += 1
        seq += 1
        used_rel.add(rel_src)
        rel_thumb = f"photos/thumbs/{cfg['folder']}/{stem}.webp"

        with Image.open(path) as im:
            rgb = to_srgb_rgb(im)
        full_size, full_bytes, full_q = encode_webp(rgb, MAIN_MAX_SIDE, MAX_BYTES, 88)
        thumb_size, thumb_bytes, thumb_q = encode_webp(rgb, THUMB_MAX_SIDE, THUMB_MAX_BYTES, 82)

        title = entry["takenAt"] + (f" · {entry['location']}" if entry["location"] else "")
        item = {
            "src": rel_src,
            "category": category,
            "title": title,
            "w": full_size[0],
            "h": full_size[1],
            "takenAt": entry["takenAt"],
            "year": entry["year"],
        }
        if entry["location"]:
            item["location"] = entry["location"]
            item["coords"] = entry["coords"]
        if entry["safe_exif"]:
            item["exif"] = entry["safe_exif"]
        if not args.dry_run:
            (docs_dir / rel_src).write_bytes(full_bytes)
            (docs_dir / rel_thumb).write_bytes(thumb_bytes)
            new_items.append(item)
            new_entries.append({
                "originalName": path.name,
                "stemLower": path.stem.lower(),
                "takenAt": entry["takenAt"],
                "location": entry["location"] or "",
                "src": rel_src,
                "thumb": rel_thumb,
                "sha256": entry["fingerprint"]["sha256"],
                "sha256_12": entry["fingerprint"]["sha256"][:12],
                "dhash": entry["fingerprint"]["dhash_hex"],
                "category": category,
                "year": entry["year"],
                "w": full_size[0],
                "h": full_size[1],
                "importedAt": now_text,
            })
        manifest.append((path.name, rel_src, entry["takenAt"], entry["dateSource"], entry["location"] or "无地点", full_size, len(full_bytes), full_q, thumb_size, len(thumb_bytes)))

    mode_tag = "预览模式（未写入文件）" if args.dry_run else "已写入"
    print(f"\n{mode_tag}：")
    for idx, row in enumerate(manifest, 1):
        name, rel_src, taken, source, loc, fsize, fbytes, fq, tsize, tbytes = row
        print(f"  {idx:03d} {name} -> {rel_src} | {taken}({source}) | {loc} | {fsize[0]}x{fsize[1]} {fbytes} 字节(q{full_q}) | 缩略 {tsize[0]}x{tsize[1]} {tbytes} 字节")

    if args.dry_run:
        print("\n下一步：去掉 --dry-run 正式导入；原图目录不会被删除，也不会写入任何台账。")
        return 0

    gallery.extend(new_items)
    rebuild_timeline(content)
    howto = content.get("_如何修改")
    if isinstance(howto, str) and "timeline" not in howto:
        content["_如何修改"] = howto + "；timeline.nodes 为这些年节点，手动文字节点直接追加，带 autoYear 的照片年度节点由 scripts/import_photos.py 按导入照片真实年份自动重建；导入照片可带 takenAt、year、location（城市/区县名称）与 coords（脱敏中心坐标 [经度, 纬度]）。"
    with content_path.open("w", encoding="utf-8") as fh:
        json.dump(content, fh, ensure_ascii=False, indent=2)
        fh.write("\n")

    merged_entries = load_dedup_entries(tracked_path, local_index_path)
    existing_keys = {f"{e.get('sha256')}|{e.get('src')}" for e in merged_entries}
    for new_entry in new_entries:
        key = f"{new_entry['sha256']}|{new_entry['src']}"
        if key not in existing_keys:
            merged_entries.append(new_entry)
            existing_keys.add(key)
    write_dedup_artifacts(repo_root, docs_dir, merged_entries, now_text)
    print(f"\n已追加 {len(new_items)} 条到 {content_path}，并重建 timeline 年度节点")
    print(f"已更新防重台账：{repo_root / 'local_photo_dedup' / 'PHOTO_DEDUP_LOG.md'}")
    print(f"已同步脱敏指纹：{tracked_path}")
    print("原图目录未被删除，也未加入 git；下一步打开本地页面核验后自行提交。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())