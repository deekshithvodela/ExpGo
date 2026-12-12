#!/usr/bin/env python3
"""
Extract field survey GPS coordinates from `.geojson`, `.gpx`, and original camera `.jpg` EXIF
files placed inside `Input/` or `Input/surveys/` so verified trees, entrances, and corridors
can be merged accurately into `src/data/kmcCampusGeoJson.ts`.
"""

import json
import struct
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEARCH_DIRS = [ROOT / 'Input', ROOT / 'input']


def _rational_to_float(raw: bytes, endian: str) -> float:
    num, den = struct.unpack(endian + 'II', raw)
    return num / den if den else 0.0


def extract_exif_from_bytes(data: bytes) -> dict | None:
    """Minimal stdlib JPEG EXIF GPS + DateTime extractor from bytes."""
    pos = 2
    if not data.startswith(b'\xff\xd8'):
        return None
    while pos + 4 < len(data):
        if data[pos] != 0xFF:
            break
        marker = data[pos + 1]
        if marker == 0xDA:
            break
        seg_len = struct.unpack('>H', data[pos + 2:pos + 4])[0]
        seg = data[pos + 4:pos + 2 + seg_len]
        if marker == 0xE1 and seg.startswith(b'Exif\x00\x00'):
            tiff = seg[6:]
            endian = '<' if tiff[:2] == b'II' else '>' if tiff[:2] == b'MM' else ''
            if not endian:
                return None
            ifd0_off = struct.unpack(endian + 'I', tiff[4:8])[0]
            count0 = struct.unpack(endian + 'H', tiff[ifd0_off:ifd0_off + 2])[0]
            gps_ifd_off = None
            dt_str = None
            for i in range(count0):
                entry = tiff[ifd0_off + 2 + i * 12:ifd0_off + 14 + i * 12]
                tag, _typ, cnt, val = struct.unpack(endian + 'HHII', entry)
                if tag == 0x8825:
                    gps_ifd_off = val
                elif tag == 0x0132 and cnt <= 24:
                    dt_str = tiff[val:val + cnt].split(b'\x00', 1)[0].decode(errors='ignore')
            if gps_ifd_off is None:
                return {'timestamp': dt_str, 'lat': None, 'lng': None}
            g_count = struct.unpack(endian + 'H', tiff[gps_ifd_off:gps_ifd_off + 2])[0]
            gps_vals = {}
            for i in range(g_count):
                entry = tiff[gps_ifd_off + 2 + i * 12:gps_ifd_off + 14 + i * 12]
                tag, typ, cnt, val = struct.unpack(endian + 'HHII', entry)
                if tag in (1, 3):
                    gps_vals[tag] = entry[8:8 + 1].decode(errors='ignore')
                elif tag in (2, 4) and typ == 5 and cnt == 3:
                    d = _rational_to_float(tiff[val:val + 8], endian)
                    m = _rational_to_float(tiff[val + 8:val + 16], endian)
                    s = _rational_to_float(tiff[val + 16:val + 24], endian)
                    gps_vals[tag] = d + m / 60.0 + s / 3600.0
            if 2 in gps_vals and 4 in gps_vals:
                lat = gps_vals[2] * (-1 if gps_vals.get(1) == 'S' else 1)
                lng = gps_vals[4] * (-1 if gps_vals.get(3) == 'W' else 1)
                return {'timestamp': dt_str, 'lat': round(lat, 7), 'lng': round(lng, 7)}
            return {'timestamp': dt_str, 'lat': None, 'lng': None}
        pos += 2 + seg_len
    return None


def extract_jpg_exif_gps(path: Path) -> dict | None:
    return extract_exif_from_bytes(path.read_bytes())


def main() -> None:
    report = {'geojson': [], 'gpx': [], 'photos': [], 'bundles': []}
    for base in SEARCH_DIRS:
        if not base.exists():
            continue
        for file in sorted(base.rglob('*')):
            if not file.is_file():
                continue
            ext = file.suffix.lower()
            if ext in ('.geojson', '.json'):
                try:
                    data = json.loads(file.read_text(encoding='utf-8'))
                    feats = data.get('features', [])
                    report['geojson'].append({'file': str(file.relative_to(ROOT)), 'features': len(feats)})
                except Exception as exc:
                    report['geojson'].append({'file': str(file.relative_to(ROOT)), 'error': str(exc)})
            elif ext == '.gpx':
                try:
                    tree = ET.parse(file)
                    pts = tree.findall('.//{*}trkpt')
                    wpts = tree.findall('.//{*}wpt')
                    report['gpx'].append({'file': str(file.relative_to(ROOT)), 'trackpoints': len(pts), 'waypoints': len(wpts)})
                except Exception as exc:
                    report['gpx'].append({'file': str(file.relative_to(ROOT)), 'error': str(exc)})
            elif ext in ('.jpg', '.jpeg'):
                info = extract_jpg_exif_gps(file)
                if info:
                    report['photos'].append({'file': str(file.relative_to(ROOT)), **info})
            elif ext == '.zip':
                try:
                    with zipfile.ZipFile(file, 'r') as zf:
                        names = zf.namelist()
                        manifest = json.loads(zf.read('manifest.json').decode('utf-8')) if 'manifest.json' in names else {}
                        photo_entries = [n for n in names if n.startswith('photos/') and n.lower().endswith(('.jpg', '.jpeg', '.png', '.webp'))]
                        report['bundles'].append({
                            'file': str(file.relative_to(ROOT)),
                            'manifest': manifest,
                            'photoFiles': len(photo_entries),
                        })
                except Exception as exc:
                    report['bundles'].append({'file': str(file.relative_to(ROOT)), 'error': str(exc)})
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()

