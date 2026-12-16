#!/usr/bin/env python3
"""把新拍的原图导入摄影集：查重、提取安全 EXIF、脱敏压缩并追加 content.json。"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

try:
    from pillow_heif import register_heif_opener  # type: ignore

    register_heif_opener()
except Exception:
    pass

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp"}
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
        return {
            "sha256": sha256_file(path),
            "dhash": dhash64(gray),
            "gray": gray_fingerprint(gray),
            "ratio": ratio,
        }


def similar_fingerprint(a: dict, b: dict, threshold: int) -> tuple[bool, str]:
    if a["sha256"] == b["sha256"]:
        return True, "文件摘要相同"
    ratio_diff = abs(a["ratio"] - b["ratio"]) / max(a["ratio"], b["ratio"], 1e-6)
    if ratio_diff > 0.06:
        return False, ""
    hamming = (a["dhash"] ^ b["dhash"]).bit_count()
    if hamming <= threshold:
        return True, f"dHash 距离 {hamming}"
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
    """只读取白名单里的 6 项拍摄参数，不接触 GPS、作者、版权与序列号。"""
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
        work.save(buf, format="WEBP", quality=quality, method=6)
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
            fp["label"] = path.name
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
    raise SystemExit("请用 --category 指定分类：鸟类摄影 或 风光人文")


def list_source_files(source_dir: Path) -> list[Path]:
    files = []
    for path in sorted(source_dir.rglob("*")):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTS and not path.name.startswith("."):
            files.append(path)
    return files


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="导入摄影集新原图：自动查重（文件摘要 + dHash/灰度指纹）、只取 6 项安全 EXIF、转 sRGB 去元数据并压缩为 2400px 大图与 960px 缩略图，追加写入 docs/content.json。默认不删除原图。"
    )
    parser.add_argument("source_dir", help="待导入的原图目录")
    parser.add_argument("--category", help="分类：鸟类摄影 或 风光人文（不填时按来源目录名推断）")
    parser.add_argument("--docs", default=str(Path(__file__).resolve().parent.parent / "docs"), help="站点 docs 目录，默认是脚本上一级的 docs")
    parser.add_argument("--dry-run", action="store_true", help="只预览查重与处理结果，不写入任何文件")
    parser.add_argument("--similar-threshold", type=int, default=6, help="dHash 近似判定阈值（0-64，默认 6；越小越严格）")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.similar_threshold < 0 or args.similar_threshold > 64:
        parser.error("--similar-threshold 必须在 0 到 64 之间")

    source_dir = Path(args.source_dir).expanduser().resolve()
    docs_dir = Path(args.docs).expanduser().resolve()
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

    existing = scan_existing(docs_dir)
    print(f"已入库照片：{len(existing)} 张")

    source_files = list_source_files(source_dir)
    print(f"待检查原图：{len(source_files)} 张")

    accepted: list[dict] = []
    skipped: list[tuple[Path, str]] = []
    source_fps: list[tuple[Path, dict]] = []
    for path in source_files:
        try:
            fp = image_fingerprint(path)
        except Exception as exc:
            skipped.append((path, f"无法读取图片：{exc}"))
            continue
        matched = None
        for old in existing:
            ok, reason = similar_fingerprint(fp, old, args.similar_threshold)
            if ok:
                matched = f"已有照片 {old['label']}（{reason}）"
                break
        if matched is None:
            for new_name, new_fp in source_fps:
                ok, reason = similar_fingerprint(fp, new_fp, args.similar_threshold)
                if ok:
                    matched = f"本次待导入的 {new_name}（{reason}）"
                    break
        if matched:
            skipped.append((path, f"重复，已跳过：{matched}"))
            continue
        source_fps.append((path.name, fp))
        accepted.append({"path": path, "fingerprint": fp})

    print(f"重复跳过：{len(skipped)} 张；可导入：{len(accepted)} 张")
    for path, reason in skipped:
        print(f"  跳过 {path.name} -> {reason}")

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
    manifest = []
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
            safe_exif = extract_safe_exif(im)
            rgb = to_srgb_rgb(im)
        full_size, full_bytes, full_q = encode_webp(rgb, MAIN_MAX_SIDE, MAX_BYTES, 88)
        thumb_size, thumb_bytes, thumb_q = encode_webp(rgb, THUMB_MAX_SIDE, THUMB_MAX_BYTES, 82)

        if not args.dry_run:
            (docs_dir / rel_src).write_bytes(full_bytes)
            (docs_dir / rel_thumb).write_bytes(thumb_bytes)
            item = {
                "src": rel_src,
                "category": category,
                "title": f"{category} · {number:02d}",
                "w": full_size[0],
                "h": full_size[1],
            }
            if safe_exif:
                item["exif"] = safe_exif
            new_items.append(item)

        manifest.append((path.name, rel_src, rel_thumb, full_size, len(full_bytes), full_q, thumb_size, len(thumb_bytes), safe_exif))

    mode_tag = "预览模式（未写入文件）" if args.dry_run else "已写入"
    print(f"\n{mode_tag}：")
    for name, rel_src, rel_thumb, fsize, fbytes, fq, tsize, tbytes, safe_exif in manifest:
        exif_text = " / ".join(f"{k}:{v}" for k, v in safe_exif.items()) or "无可用安全 EXIF"
        print(
            f"  {name} -> {rel_src} {fsize[0]}x{fsize[1]} {fbytes} 字节（q{fq}）；"
            f"{rel_thumb} {tsize[0]}x{tsize[1]} {tbytes} 字节；{exif_text}"
        )

    if args.dry_run:
        print("\n下一步：去掉 --dry-run 正式导入；原图目录不会被删除。")
        return 0

    gallery.extend(new_items)
    with content_path.open("w", encoding="utf-8") as fh:
        json.dump(content, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    print(f"\n已追加 {len(new_items)} 条到 {content_path}")
    print("核验清单：")
    for item in new_items:
        print(f"  - {item['title']}  {item['src']}  {item['w']}x{item['h']}")
    print("下一步：打开本地页面核验显示与隐私信息，确认无误后自行决定是否清理原图目录；本脚本不会删除任何原图。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())