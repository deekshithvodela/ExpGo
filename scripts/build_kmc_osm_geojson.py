#!/usr/bin/env python3
"""
Fetch verified OpenStreetMap (ODbL) ways/buildings for Kakatiya Medical College (KMC),
Warangal, and generate `src/data/kmcCampusGeoJson.ts` with real coordinates,
curved road polylines, 100%-connected walkable routing nodes/edges, and 3D building footprints.
"""

import json
import math
import urllib.request
from collections import defaultdict
from pathlib import Path

OSM_URL = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=79.5868,17.9946,79.5944,18.0050'
OVERTURE_SUPP_FILE = Path(__file__).resolve().parent / 'kmc_overture_supplemental.json'
CONFIRMED_TREES_FILE = Path(__file__).resolve().parent / 'kmc_confirmed_trees.json'
OUT_FILE = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'kmcCampusGeoJson.ts'

CONNECTED_CAMPUS_WAY_IDS = [
    197402767, 197402768, 197402770, 197402771, 197402772, 197402773, 197402774,
    279824250, 279824283, 279824306, 279824312, 414324848, 414324856,
    418890544, 426753693, 426756836, 876535527, 876535528, 876535529, 876535530,
    876535531, 876535532, 876535533, 876535534, 876535535, 876535536, 876535537,
    880030360, 880030361, 880030362, 880030363, 880030364, 880030365, 880030366,
    1043364975,
]

KNOWN_NODE_LABELS = {
    2076427221: 'Main Gate Exit (Outward • NH-563)',
    2076427222: 'Main Gate Entrance (Inward • NH-563)',
    2076427230: 'KMC Main Gate Plaza',
    2076427244: 'KMC West Avenue Junction',
    2076427255: 'Central Park South Approach',
    8186027385: 'Central Roundabout South',
    2076427375: 'Central Roundabout North',
    2076427333: 'KMC Main Academic Block Plaza',
    2076427292: 'East Campus Drive Junction',
    8186027384: 'Alumni Building Junction',
    8186027390: 'Alumni Building South Court',
    2076427337: 'Central Lawn West',
    2076427386: 'Library & Academic West Drive',
    2840154564: 'Academic West Crossroads',
    4260150002: 'KMC Library Courtyard Path',
    4260150003: 'Library & Exam Hall Entry',
    2076427350: 'Hostel Circle South',
    2076427379: 'Rayudu Hostel Approach',
    2076427405: 'KMC Boys Hostel North Loop',
    2076427409: 'North Academic Perimeter',
    8157999448: 'Ladies Hostel Approach',
    8157999453: 'Ladies Hostel Gate',
    8186027411: 'Auditorium & North Wing Walk',
    8186027416: 'Main Block North Garden',
}

# Campus road semantic labels by way id when an intermediate point needs a hint
WAY_HINTS = {
    197402771: 'Main Campus Avenue',
    197402773: 'Main Gate Entrance (Inward)',
    197402772: 'Central Park Loop East',
    880030360: 'Central Park Loop West',
    197402767: 'Main Academic Block Frontage',
    197402774: 'Dining & Hostel Drive',
    197402768: 'Boys Hostel Perimeter Road',
    197402770: 'Library Crosswalk',
    418890544: 'West Campus Avenue',
    279824306: 'North Hostel Road',
    414324848: 'Rayudu & Boys Hostel Loop',
    880030361: 'Alumni Pavilion Spur',
    880030362: 'Alumni Building Drive',
    876535533: 'Ladies Hostel Lane',
}


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def close_ring(coords: list[list[float]]) -> list[list[float]]:
    if not coords:
        return coords
    if coords[0] != coords[-1]:
        coords.append(list(coords[0]))
    return coords


def make_canopy_ring(
    lat: float,
    lng: float,
    radius_m: float,
    sides: int = 10,
    wobble: float = 0.0,
    phase_deg: float = 0.0,
) -> list[list[float]]:
    """Build a closed octagonal/decagonal GeoJSON ring cleanly scaled in meters around (lat, lng)."""
    cos_lat = max(0.2, math.cos(math.radians(lat)))
    pts: list[list[float]] = []
    for i in range(sides):
        angle = math.radians(phase_deg + (360.0 * i) / sides)
        radial = radius_m * (1.0 + wobble * math.sin(i * 2.3 + phase_deg))
        dlat = (radial * math.sin(angle)) / 110540.0
        dlng = (radial * math.cos(angle)) / (111320.0 * cos_lat)
        pts.append([round(lng + dlng, 7), round(lat + dlat, 7)])
    return close_ring(pts)


def make_wall_segments(
    polyline: list[list[float]],
    half_width_m: float = 0.65,
    height_m: float = 2.6,
) -> list[dict]:
    """Extrude an open polyline fence/wall strip into thin GeoJSON Polygon wall segments."""
    if len(polyline) < 2:
        return []
    feats: list[dict] = []
    for a, b in zip(polyline, polyline[1:]):
        mid_lat = 0.5 * (a[1] + b[1])
        cos_lat = max(0.2, math.cos(math.radians(mid_lat)))
        dx = (b[0] - a[0]) * 111320.0 * cos_lat
        dy = (b[1] - a[1]) * 110540.0
        length = math.hypot(dx, dy)
        if length < 0.5:
            continue
        nx = (-dy / length) * half_width_m / (111320.0 * cos_lat)
        ny = (dx / length) * half_width_m / 110540.0
        ring = [
            [round(a[0] + nx, 7), round(a[1] + ny, 7)],
            [round(b[0] + nx, 7), round(b[1] + ny, 7)],
            [round(b[0] - nx, 7), round(b[1] - ny, 7)],
            [round(a[0] - nx, 7), round(a[1] - ny, 7)],
            [round(a[0] + nx, 7), round(a[1] + ny, 7)],
        ]
        feats.append({
            'type': 'Feature',
            'properties': {'kind': 'compound-wall', 'height': height_m},
            'geometry': {'type': 'Polygon', 'coordinates': [ring]},
        })
    return feats


def point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    for i in range(len(ring) - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        if ((y1 > lat) != (y2 > lat)) and (
            lng < (x2 - x1) * (lat - y1) / ((y2 - y1) or 1e-12) + x1
        ):
            inside = not inside
    return inside


def min_dist_to_roads_m(lat: float, lng: float, road_features: list[dict]) -> float:
    cos_lat = math.cos(math.radians(lat))
    px, py = lng * 111320.0 * cos_lat, lat * 110540.0
    best = 1e9
    for road in road_features:
        coords = road.get('geometry', {}).get('coordinates', [])
        for a, b in zip(coords, coords[1:]):
            ax, ay = a[0] * 111320.0 * cos_lat, a[1] * 110540.0
            bx, by = b[0] * 111320.0 * cos_lat, b[1] * 110540.0
            dx, dy = bx - ax, by - ay
            denom = dx * dx + dy * dy
            t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / denom)) if denom else 0.0
            dist = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if dist < best:
                best = dist
    return best


def main() -> None:
    req = urllib.request.Request(OSM_URL, headers={'User-Agent': 'KritiMapBuilder/1.0'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode('utf-8'))

    nodes = {el['id']: el for el in data['elements'] if el['type'] == 'node'}
    ways = {el['id']: el for el in data['elements'] if el['type'] == 'way'}
    rels = [el for el in data['elements'] if el['type'] == 'relation']

    # 1. Determine way usage count per node among CONNECTED_CAMPUS_WAY_IDS
    way_count = defaultdict(int)
    for wid in CONNECTED_CAMPUS_WAY_IDS:
        w = ways.get(wid)
        if not w:
            continue
        for idx, nid in enumerate(w['nodes']):
            # endpoints and repeated closed-loop nodes count as junctions
            if idx == 0 or idx == len(w['nodes']) - 1:
                way_count[nid] += 2
            else:
                way_count[nid] += 1

    # Blocked campus road segment (impassable in real life between 18.0000732 and 18.0011862 along way 418890544)
    BLOCKED_EDGES = {('n2076427386', 'n2840154520'), ('n2840154520', 'n2076427386')}
    kept_nodes: dict[int, dict] = {}
    edges_set: set[tuple[str, str]] = set()
    road_features = []

    for wid in CONNECTED_CAMPUS_WAY_IDS:
        w = ways.get(wid)
        if not w:
            continue
        nds = [nid for nid in w['nodes'] if nid in nodes]
        if wid == 279824250:
            # Remove non-existent upper diagonal Library->PMSSY stretch; keep western vertical perimeter edge
            nds = [nid for nid in nds if nid in (8157999434, 2840154524)]
        elif wid == 876535527:
            # Road from West Campus Ave ends cleanly at District TB Control Office (no western extension)
            start_nid = 2840154379
            if start_nid in nodes:
                tb_end_lat, tb_end_lng = 17.99926, 79.58888
                road_features.append({
                    'type': 'Feature',
                    'properties': {
                        'kind': w.get('tags', {}).get('highway', 'path'),
                        'wayId': wid,
                        'name': WAY_HINTS.get(wid, 'District TB Office Lane'),
                    },
                    'geometry': {
                        'type': 'LineString',
                        'coordinates': [
                            [round(nodes[start_nid]['lon'], 7), round(nodes[start_nid]['lat'], 7)],
                            [tb_end_lng, tb_end_lat],
                        ],
                    },
                })
                if start_nid not in kept_nodes:
                    kept_nodes[start_nid] = {
                        'id': f'n{start_nid}',
                        'label': KNOWN_NODE_LABELS.get(start_nid, 'Campus Drive'),
                        'lat': round(nodes[start_nid]['lat'], 7),
                        'lng': round(nodes[start_nid]['lon'], 7),
                    }
                kept_nodes['tb_road_end'] = {
                    'id': 'n_tb_road_end',
                    'label': 'District TB Control Office End',
                    'lat': tb_end_lat,
                    'lng': tb_end_lng,
                }
                edges_set.add((f'n{start_nid}', 'n_tb_road_end'))
            continue
        if len(nds) < 2:
            continue

        # Full geometry polyline for crisp 3D road rendering (split way 418890544 across blocked stretch)
        if wid == 418890544:
            segments_nds = [
                [nid for nid in nds if nodes[nid]['lat'] >= 18.0011],
                [nid for nid in nds if nodes[nid]['lat'] <= 18.0001],
            ]
        else:
            segments_nds = [nds]
        for seg_nds in segments_nds:
            if len(seg_nds) < 2:
                continue
            full_coords = [[round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)] for nid in seg_nds]
            road_features.append({
                'type': 'Feature',
                'properties': {
                    'kind': w.get('tags', {}).get('highway', 'service'),
                    'wayId': wid,
                    'name': WAY_HINTS.get(wid, w.get('tags', {}).get('name', 'Campus Path')),
                },
                'geometry': {
                    'type': 'LineString',
                    'coordinates': full_coords,
                },
            })

        # Simplified curve-preserving node sequence for Dijkstra
        chain: list[int] = [nds[0]]
        last_kept = nodes[nds[0]]
        for idx in range(1, len(nds)):
            nid = nds[idx]
            is_end = idx == len(nds) - 1
            is_junction = way_count[nid] >= 2 or nid in KNOWN_NODE_LABELS
            pt = nodes[nid]
            dist = haversine_m(last_kept['lat'], last_kept['lon'], pt['lat'], pt['lon'])
            if is_end or is_junction or dist >= 22.0:
                chain.append(nid)
                last_kept = pt

        for nid in chain:
            if nid not in kept_nodes:
                pt = nodes[nid]
                label = KNOWN_NODE_LABELS.get(nid, WAY_HINTS.get(wid, 'Campus Drive'))
                kept_nodes[nid] = {
                    'id': f'n{nid}',
                    'label': label,
                    'lat': round(pt['lat'], 7),
                    'lng': round(pt['lon'], 7),
                }

        for a_id, b_id in zip(chain, chain[1:]):
            if a_id == b_id:
                continue
            u, v = f'n{a_id}', f'n{b_id}'
            if (u, v) in BLOCKED_EDGES:
                continue
            edge = (u, v) if u < v else (v, u)
            edges_set.add(edge)

    # Also include adjacent NH-563 trunk approach road purely as visual context geometry
    # (demolished jail rings, messy draft traces, and crossed-out SE perimeter road 418930836 are excluded)
    visual_context_ways = (
        101825011, 835283078,
    )
    for wid, w in ways.items():
        if wid in CONNECTED_CAMPUS_WAY_IDS:
            continue
        tags = w.get('tags', {})
        if tags.get('highway') in ('trunk', 'residential', 'service') and wid in visual_context_ways:
            nds = [nid for nid in w['nodes'] if nid in nodes]
            coords = [
                [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
                for nid in nds
                if 17.9946 <= nodes[nid]['lat'] <= 18.0050 and 79.5868 <= nodes[nid]['lon'] <= 79.5944
            ]
            if len(coords) >= 2:
                road_features.append({
                    'type': 'Feature',
                    'properties': {
                        'kind': tags.get('highway', 'road'),
                        'wayId': wid,
                        'name': tags.get('ref', tags.get('name', 'Campus Perimeter Road')),
                    },
                    'geometry': {
                        'type': 'LineString',
                        'coordinates': coords,
                    },
                })

    # 3. Build 3D buildings from OSM relations + campus building ways
    building_features = []
    consumed_way_ids: set[int] = set()

    rel_styles = {
        2650263: ('Kakatiya Medical College Main Bldg', 22, '#9e9480'),
        2650445: ('Ladies Hostel Wing', 17, '#787066'),
        2650446: ('North Hostel Annex', 15, '#787066'),
        6158167: ('College Library & Exam Block', 16, '#876f63'),
        6132579: ('Government College of Nursing', 16, '#877d6d'),
    }

    for r in rels:
        tags = r.get('tags', {})
        if 'building' not in tags:
            continue
        rid = r['id']
        outers = []
        inners = []
        for m in r.get('members', []):
            if m['type'] != 'way' or m['ref'] not in ways:
                continue
            consumed_way_ids.add(m['ref'])
            pts = [
                [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
                for nid in ways[m['ref']]['nodes']
                if nid in nodes
            ]
            if len(pts) >= 4:
                close_ring(pts)
                if m.get('role') == 'inner':
                    inners.append(pts)
                else:
                    outers.append(pts)
        if not outers:
            continue
        name, height, color = rel_styles.get(rid, (tags.get('name', 'KMC Building'), 14, '#292725'))
        building_features.append({
            'type': 'Feature',
            'properties': {'name': name, 'height': height, 'color': color},
            'geometry': {
                'type': 'Polygon',
                'coordinates': [outers[0], *inners],
            },
        })

    # Include standalone KMC buildings in campus core with photo-matched tones
    named_way_styles = {
        265628274: ('Ladies Hostel', 16, '#766e64'),
        410240608: ('KMC Academic Wing East', 18, '#857d70'),
        412372002: ('NRI Alumni Auditorium', 13, '#9e856f'),
        412371787: ('Bank & Campus Services', 10, '#8a8172'),
        412371836: ('KMC Guest House', 11, '#b8b3a6'),
        412371832: ('District TB Control Office', 11, '#b0a794'),
        197403101: ('Sports Auditorium', 15, '#856b5e'),
        688087839: ('Union Bank', 10, '#ad964a'),
    }

    for wid, w in ways.items():
        if wid in consumed_way_ids:
            continue
        tags = w.get('tags', {})
        if 'building' not in tags:
            continue
        pts = [
            [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
            for nid in w.get('nodes', [])
            if nid in nodes
        ]
        if len(pts) < 4:
            continue
        clat = sum(p[1] for p in pts) / len(pts)
        clon = sum(p[0] for p in pts) / len(pts)
        if not (17.9948 <= clat <= 18.0044 and 79.5870 <= clon <= 79.5939):
            continue
        close_ring(pts)
        raw_name = str(tags.get('name', 'Campus Structure'))
        if 'jail' in raw_name.lower() or 'prison' in raw_name.lower():
            raw_name = 'Mahatma Gandhi Memorial Super Speciality Hospital Campus Wing'
        name, height, color = named_way_styles.get(
            wid,
            (raw_name, 11 if clon > 79.592 else 13, '#262523'),
        )
        building_features.append({
            'type': 'Feature',
            'properties': {'name': name, 'height': height, 'color': color},
            'geometry': {
                'type': 'Polygon',
                'coordinates': [pts],
            },
        })

    # 3b. Append verified present-day non-OSM Overture Maps footprints (e.g., KMC Skill Center)
    if OVERTURE_SUPP_FILE.exists():
        overture_items = json.loads(OVERTURE_SUPP_FILE.read_text(encoding='utf-8'))
        overture_styles = {
            227: ('KMC Skill Center', 18, '#dcd0bc'),
            239: ('Boys Hostel Annex', 15, '#262523'),
            251: ('KMC Boys Hostel Wing', 16, '#262523'),
            252: ('Rayudu Hostel Wing', 16, '#262523'),
            358: ('East Campus Academic Wing', 17, '#2b2a27'),
            216: ('South Campus Complex', 14, '#292725'),
        }
        for item in overture_items:
            pts = list(item['coords'])
            close_ring(pts)
            idx = item['idx']
            name, height, color = overture_styles.get(idx, ('Campus Structure (2026)', 13, '#272624'))
            building_features.append({
                'type': 'Feature',
                'properties': {'name': name, 'height': height, 'color': color},
                'geometry': {
                    'type': 'Polygon',
                    'coordinates': [pts],
                },
            })

    # 3c. Semantic renames for verified KMC landmarks
    landmark_centroid_renames = [
        # (target_lng, target_lat, max_deg, name, height, color)
        (79.58993, 18.00131, 0.00004, 'MRU (Multidisciplinary Research Unit)', 13, '#8a8376'),
        (79.58928, 18.00158, 0.00004, 'Post Office', 11, '#948673'),
        (79.59179, 18.00017, 0.00004, 'Gymkhana (G) / Student Body Room (1F)', 13, '#8a8172'),
    ]
    for b in building_features:
        ring = b['geometry']['coordinates'][0]
        bx = sum(p[0] for p in ring) / len(ring)
        by = sum(p[1] for p in ring) / len(ring)
        for tx, ty, tol, nm, h, col in landmark_centroid_renames:
            if abs(bx - tx) <= tol and abs(by - ty) <= tol:
                b['properties']['name'] = nm
                b['properties']['height'] = h
                b['properties']['color'] = col
                break

    # Data-Only Navigable & Visual KMC Polygons (enclosing KMC Guest House & TB Control Office while leaving BSNL/KIA outside)
    kmc_navigable_polygon = [
        [79.58870, 18.00450],  # NW Cricket Ground corner (west of 876535537)
        [79.59130, 18.00470],  # NE Canal greenbelt corner
        [79.59308, 18.00330],  # NE above Boys Hostel loop
        [79.59315, 18.00175],  # East Hostel loop (excludes NE crossed-out scrub at x>=79.59318)
        [79.59312, 18.00005],  # East academic drive before Nursing turn
        [79.59432, 17.99885],  # East edge enclosing Government College of Nursing [003]
        [79.59418, 17.99835],  # SE corner of Nursing grounds
        [79.59255, 17.99850],  # North edge of MGMSS Hospital tract (route not functional yet)
        [79.59028, 17.99748],  # Junction above MGMSS oval
        [79.58925, 17.99710],  # South Union Bank / Main Gate shoulder
        [79.58818, 17.99710],  # Main Gate Inward / Outward NH-563 mouth
        [79.58818, 17.99745],  # Encloses Main Gate Inward fork (way 197402773)
        [79.58882, 17.99768],  # West edge along Main Campus Ave (excludes BSNL & SW neighborhood)
        [79.58865, 17.99875],  # Encloses KMC Guest House (NE of BSNL/KIA)
        [79.58865, 17.99915],  # Encloses District TB Control Office south of PMSSY spur
        [79.58715, 17.99915],  # SW PMSSY Super Speciality corner
        [79.58718, 18.00128],  # West edge of PMSSY quad
        [79.58825, 18.00205],  # West of Ladies Hostel
        [79.58855, 18.00335],  # West of Ladies Hostel North Annex
        [79.58870, 18.00450],  # Close loop
    ]

    # Visual KMC Campus boundary (hugs Cricket Ground, Ladies Hostel, PMSSY, TB/Guest House, Main Gate, MGMSS, Nursing, Boys Hostel)
    kmc_visual_campus_polygon = [
        [79.58870, 18.00450],
        [79.59130, 18.00470],
        [79.59308, 18.00330],
        [79.59315, 18.00175],
        [79.59312, 18.00005],
        [79.59432, 17.99885],
        [79.59430, 17.99825],
        [79.59405, 17.99595],
        [79.59225, 17.99472],
        [79.59130, 17.99495],
        [79.58985, 17.99635],
        [79.58950, 17.99702],
        [79.58815, 17.99702],
        [79.58815, 17.99742],
        [79.58882, 17.99768],
        [79.58865, 17.99875],
        [79.58865, 17.99915],
        [79.58715, 17.99915],
        [79.58718, 18.00128],
        [79.58825, 18.00205],
        [79.58855, 18.00335],
        [79.58870, 18.00450],
    ]

    SW_VERIFIED_LANDMARKS = {
        'Union Bank',
        'Government College of Nursing',
        'KMC Guest House',
        'District TB Control Office',
    }

    # Filter out legacy pre-demolition huts in west hospital quad & all red-X crossed-out blocks
    def _is_kept_building(b: dict) -> bool:
        ring = b['geometry']['coordinates'][0]
        cx = sum(p[0] for p in ring) / len(ring)
        cy = sum(p[1] for p in ring) / len(ring)
        nm = b['properties']['name']
        if not point_in_ring(cx, cy, kmc_visual_campus_polygon):
            return False
        # Replace all ~27 tiny demolished quarter huts in the PMSSY west quad with 1 unified hospital block
        if 79.58735 <= cx <= 79.58955 and 17.99925 <= cy <= 18.00125:
            return False
        # Drop minor unnamed huts inside the Guest House / TB Office pocket (keep only the verified named buildings)
        if 79.58855 <= cx <= 79.58935 and 17.99870 <= cy <= 17.99925 and nm not in SW_VERIFIED_LANDMARKS:
            return False
        # Remove crossed-out NE off-loop scrub structures east of Boys Hostel / Academic Wing East
        if cx >= 79.59312 and cy >= 18.0000:
            return False
        # Remove small external shacks west of Main Gate Inward fork across NH-563
        if cy < 17.99742 and cx < 79.58890:
            return False
        # Remove crossed-out South-Center & SE cleared blocks (preserving verified landmarks)
        if cx >= 79.58912 and cy < 17.99890 and nm not in SW_VERIFIED_LANDMARKS:
            return False
        return True

    building_features = [b for b in building_features if _is_kept_building(b)]

    # Satellite-verified KMC Super Speciality Hospital (PMSSY) complex + east-facing blue glass atrium
    # Matched against Google Satellite GCPs (lng 79.58757..79.58858, lat 17.99976..18.00075), Pin P05, and photos #026-#029
    pmssy_hospital_ring = close_ring([
        [79.58760, 17.99985],
        [79.58815, 17.99985],
        [79.58838, 17.99998],
        [79.58838, 18.00056],
        [79.58805, 18.00058],
        [79.58805, 18.00066],
        [79.58760, 18.00066],
    ])
    building_features.append({
        'type': 'Feature',
        'properties': {'name': 'KMC Super Speciality Hospital (PMSSY)', 'height': 22, 'color': '#8d96a0'},
        'geometry': {'type': 'Polygon', 'coordinates': [pmssy_hospital_ring]},
    })
    pmssy_atrium_ring = close_ring([
        [79.58828, 18.00010],
        [79.58858, 18.00010],
        [79.58858, 18.00045],
        [79.58828, 18.00045],
    ])
    building_features.append({
        'type': 'Feature',
        'properties': {'name': 'PMSSY Glass Atrium', 'height': 23.2, 'color': '#2a5d8f'},
        'geometry': {'type': 'Polygon', 'coordinates': [pmssy_atrium_ring]},
    })

    # Add Mahatma Gandhi Memorial Super Speciality Hospital (MGMSS) 24-storey main hospital (podium 22m + central tower 78m)
    # Calibrated via affine GCP fit (max residual 4.66m) to Google Maps satellite screenshots across the demolished Central Jail site
    mgmss_podium_ring = close_ring([
        [79.59085, 17.99563],
        [79.59108, 17.99587],
        [79.59192, 17.99644],
        [79.59279, 17.99690],
        [79.59318, 17.99638],
        [79.59228, 17.99536],
        [79.59140, 17.99533],
    ])
    mgmss_tower_ring = close_ring([
        [79.59173, 17.99572],
        [79.59235, 17.99625],
        [79.59280, 17.99595],
        [79.59220, 17.99540],
    ])
    building_features.append({
        'type': 'Feature',
        'properties': {'name': 'Mahatma Gandhi Memorial Super Speciality Hospital (MGMSS)', 'height': 22, 'color': '#868d96'},
        'geometry': {'type': 'Polygon', 'coordinates': [mgmss_podium_ring]},
    })
    building_features.append({
        'type': 'Feature',
        'properties': {'name': 'MGMSS 24-Storey Main Tower', 'height': 78, 'color': '#9ca4ae'},
        'geometry': {'type': 'Polygon', 'coordinates': [mgmss_tower_ring]},
    })

    signage_features: list[dict] = []

    # Low stone island plinth for KMC Kakatiya Kala Thoranam (superstructure rendered by Three.js custom 3D layer)
    kt_lat0, kt_lng0, kt_th = 17.997385, 79.588655, 29.5
    kt_cos = math.cos(math.radians(kt_lat0))
    kt_th_r = math.radians(kt_th)
    kt_ux, kt_uy = math.cos(kt_th_r), -math.sin(kt_th_r)
    kt_dx, kt_dy = math.sin(kt_th_r), math.cos(kt_th_r)

    def kt_box(s0: float, s1: float, d0: float, d1: float) -> list[list[float]]:
        ring = []
        for s, d in [(s0, d0), (s1, d0), (s1, d1), (s0, d1), (s0, d0)]:
            mx = s * kt_ux + d * kt_dx
            my = s * kt_uy + d * kt_dy
            ring.append([round(kt_lng0 + mx / (111320.0 * kt_cos), 7), round(kt_lat0 + my / 110540.0, 7)])
        return ring

    building_features.append({
        'type': 'Feature',
        'properties': {'name': 'KMC Kakatiya Kala Thoranam', 'height': 0.25, 'color': '#2a2d33'},
        'geometry': {'type': 'Polygon', 'coordinates': [kt_box(-5.2, 5.2, -1.25, 1.25)]},
    })

    # Photo-matched "I ❤️ KMC" Monument Signage at Central Park south turf edge (photos #043 & #044)
    # Inset ~5.5m north of Central Park Loop curb so it clears the road and faces SSW down Main Campus Avenue
    sign_lat0, sign_lng0 = 18.000168, 79.590398
    sign_cos = math.cos(math.radians(sign_lat0))
    sign_th = math.radians(29.5)
    # Local frame: s = along monument left->right (ESE), d = front->back depth (NNE along Main Campus Ave)
    su_x, su_y = math.cos(sign_th), -math.sin(sign_th)
    sd_x, sd_y = math.sin(sign_th), math.cos(sign_th)

    def sign_box(s0: float, s1: float, d0: float, d1: float) -> list[list[float]]:
        corners = [(s0, d0), (s1, d0), (s1, d1), (s0, d1), (s0, d0)]
        ring = []
        for s, d in corners:
            mx = s * su_x + d * sd_x
            my = s * su_y + d * sd_y
            ring.append([
                round(sign_lng0 + mx / (111320.0 * sign_cos), 7),
                round(sign_lat0 + my / 110540.0, 7),
            ])
        return ring

    # Dark polished granite plinth base in KMC_CAMPUS_BUILDINGS_GEOJSON (replaces old red block)
    building_features.append({
        'type': 'Feature',
        'properties': {'name': 'I ♥ KMC Signage Plinth', 'height': 0.28, 'color': '#1e2227'},
        'geometry': {'type': 'Polygon', 'coordinates': [sign_box(-2.85, 2.85, -0.45, 0.45)]},
    })

    # Appending sculpted I ♥ KMC glyph layers to signage_features (started above for Kala Thoranam)

    def add_sign_part(part_name: str, s0: float, s1: float, base_z: float, top_z: float, color: str, d0: float = -0.18, d1: float = 0.18):
        signage_features.append({
            'type': 'Feature',
            'properties': {
                'name': part_name,
                'base': round(base_z, 2),
                'height': round(top_z, 2),
                'color': color,
            },
            'geometry': {'type': 'Polygon', 'coordinates': [sign_box(s0, s1, d0, d1)]},
        })

    # Crimson horizontal mounting sill rail
    add_sign_part('I ♥ KMC Red Rail', -2.70, 2.70, 0.28, 0.38, '#c92a2a', -0.22, 0.22)

    # White "I"
    add_sign_part('Signage Letter I', -2.52, -2.14, 0.38, 2.25, '#f4f6f8')

    # Sculpted 3D Crimson Heart "♥" (tapered bottom apex -> full belly -> dual upper lobes with V-cleft)
    heart_slices = [
        (-1.48, -1.24, 0.38, 0.54),
        (-1.62, -1.10, 0.54, 0.72),
        (-1.76, -0.96, 0.72, 0.94),
        (-1.88, -0.84, 0.94, 1.18),
        (-1.95, -0.77, 1.18, 1.46),
        (-1.95, -0.77, 1.46, 1.72),
    ]
    for s0, s1, bz, tz in heart_slices:
        add_sign_part('Signage Heart ♥', s0, s1, bz, tz, '#d62828', -0.20, 0.20)
    # Dual upper lobes of heart
    for (ls0, ls1), (rs0, rs1), bz, tz in [
        ((-1.92, -1.40), (-1.32, -0.80), 1.72, 1.94),
        ((-1.84, -1.45), (-1.27, -0.88), 1.94, 2.11),
        ((-1.72, -1.53), (-1.19, -1.00), 2.11, 2.25),
    ]:
        add_sign_part('Signage Heart ♥ Left Lobe', ls0, ls1, bz, tz, '#d62828', -0.20, 0.20)
        add_sign_part('Signage Heart ♥ Right Lobe', rs0, rs1, bz, tz, '#d62828', -0.20, 0.20)

    # White "K" (vertical spine + stepped upper & lower diagonal arms)
    add_sign_part('Signage Letter K Spine', -0.58, -0.34, 0.38, 2.25, '#f4f6f8')
    k_steps = [
        # Lower leg descending right from waist (z=1.32 -> 0.38)
        (-0.34, -0.14, 1.08, 1.32),
        (-0.22, -0.02, 0.84, 1.08),
        (-0.10, 0.12, 0.60, 0.84),
        (0.02, 0.26, 0.38, 0.60),
        # Upper arm ascending right from waist (z=1.32 -> 2.25)
        (-0.34, -0.14, 1.32, 1.56),
        (-0.22, -0.02, 1.56, 1.80),
        (-0.10, 0.12, 1.80, 2.02),
        (0.02, 0.26, 2.02, 2.25),
    ]
    for s0, s1, bz, tz in k_steps:
        add_sign_part('Signage Letter K Arm', s0, s1, bz, tz, '#f4f6f8')

    # White "M" (left & right vertical stems + stepped center V strokes)
    add_sign_part('Signage Letter M Left', 0.44, 0.66, 0.38, 2.25, '#f4f6f8')
    add_sign_part('Signage Letter M Right', 1.34, 1.56, 0.38, 2.25, '#f4f6f8')
    m_v_slices = [
        ((0.62, 0.80), (1.20, 1.38), 1.90, 2.25),
        ((0.70, 0.88), (1.12, 1.30), 1.56, 1.90),
        ((0.78, 0.96), (1.04, 1.22), 1.24, 1.56),
        ((0.88, 1.12), None, 0.94, 1.24),
    ]
    for left_arm, right_arm, bz, tz in m_v_slices:
        add_sign_part('Signage Letter M Diagonal', left_arm[0], left_arm[1], bz, tz, '#f4f6f8')
        if right_arm:
            add_sign_part('Signage Letter M Diagonal', right_arm[0], right_arm[1], bz, tz, '#f4f6f8')

    # White "C" (open east mouth showing green park through center)
    add_sign_part('Signage Letter C Spine', 1.74, 1.98, 0.58, 2.05, '#f4f6f8')
    add_sign_part('Signage Letter C Bottom', 1.78, 2.52, 0.38, 0.60, '#f4f6f8')
    add_sign_part('Signage Letter C Bottom Tip', 2.28, 2.54, 0.60, 0.84, '#f4f6f8')
    add_sign_part('Signage Letter C Top', 1.78, 2.52, 2.03, 2.25, '#f4f6f8')
    add_sign_part('Signage Letter C Top Tip', 2.28, 2.54, 1.78, 2.03, '#f4f6f8')

    # East Sponsor Stone Pedestal (photo #044 "SPONSORED BY")
    add_sign_part('I ♥ KMC Sponsor Stone', 2.95, 3.65, 0.0, 0.56, '#e5e7eb', -0.26, 0.26)
    add_sign_part('I ♥ KMC Sponsor Plaque', 3.03, 3.57, 0.56, 0.62, '#23252a', -0.20, 0.20)
    signage_fc = {'type': 'FeatureCollection', 'features': signage_features}

    # Tight 31-degree oriented rectangular campus grounds boundary (~910m x 885m)
    lat0, lng0 = 18.0000, 79.5905
    cos_l = math.cos(math.radians(lat0))
    th = math.radians(31.0)
    ux, uy = math.cos(th), -math.sin(th)
    vx, vy = math.sin(th), math.cos(th)

    def to_uv(lng: float, lat: float) -> tuple[float, float]:
        mx = (lng - lng0) * 111320.0 * cos_l
        my = (lat - lat0) * 110540.0
        return mx * ux + my * uy, mx * vx + my * vy

    def to_ll(u: float, v: float) -> list[float]:
        mx = u * ux + v * vx
        my = u * uy + v * vy
        return [round(lng0 + mx / (111320.0 * cos_l), 7), round(lat0 + my / 110540.0, 7)]

    umin, umax = -365.0, 545.0
    vmin, vmax = -435.0, 480.0
    oriented_turf_rect = [
        to_ll(umin, vmin),
        to_ll(umax, vmin),
        to_ll(umax, vmax),
        to_ll(umin, vmax),
        to_ll(umin, vmin),
    ]

    # Clip visual context roads flush against the 4 edges of the 31-degree rectangle
    def clip_segment_uv(p1: list[float], p2: list[float]) -> tuple[list[float], list[float]] | None:
        u1, v1 = to_uv(p1[0], p1[1])
        u2, v2 = to_uv(p2[0], p2[1])
        du, dv = u2 - u1, v2 - v1
        t0, t1 = 0.0, 1.0
        for p, q in [(-du, u1 - umin), (du, umax - u1), (-dv, v1 - vmin), (dv, vmax - v1)]:
            if abs(p) < 1e-9:
                if q < 0:
                    return None
            else:
                r = q / p
                if p < 0:
                    if r > t1:
                        return None
                    t0 = max(t0, r)
                else:
                    if r < t0:
                        return None
                    t1 = min(t1, r)
        if t0 >= t1:
            return None
        return to_ll(u1 + t0 * du, v1 + t0 * dv), to_ll(u1 + t1 * du, v1 + t1 * dv)

    clipped_roads = []
    for r in road_features:
        wid = int(r['properties'].get('wayId', 0))
        if wid not in visual_context_ways:
            clipped_roads.append(r)
            continue
        coords = r['geometry']['coordinates']
        seg_pts: list[list[float]] = []
        for a, b in zip(coords, coords[1:]):
            res = clip_segment_uv(a, b)
            if res:
                ca, cb = res
                if not seg_pts:
                    seg_pts = [ca, cb]
                elif haversine_m(seg_pts[-1][1], seg_pts[-1][0], ca[1], ca[0]) < 1.5:
                    seg_pts.append(cb)
                else:
                    clipped_roads.append({**r, 'geometry': {'type': 'LineString', 'coordinates': seg_pts}})
                    seg_pts = [ca, cb]
            elif len(seg_pts) >= 2:
                clipped_roads.append({**r, 'geometry': {'type': 'LineString', 'coordinates': seg_pts}})
                seg_pts = []
        if len(seg_pts) >= 2:
            clipped_roads.append({**r, 'geometry': {'type': 'LineString', 'coordinates': seg_pts}})
    road_features = clipped_roads

    # Clean symmetric MGMSS Parking Area matching the red plaza outline (clean 4-sided rect + centered roundabout + 4 spokes)
    pk_lat0, pk_lng0 = 17.99718, 79.59150
    pk_cos = math.cos(math.radians(pk_lat0))
    pk_th = math.radians(32.5)
    # t points SW->NE parallel to 24F MGMSS facade; n points NW->SE toward hospital front
    pk_tx, pk_ty = math.cos(pk_th), math.sin(pk_th)
    pk_nx, pk_ny = math.sin(pk_th), -math.cos(pk_th)

    def pk_pt(a: float, b: float) -> list[float]:
        mx = a * pk_tx + b * pk_nx
        my = a * pk_ty + b * pk_ny
        return [round(pk_lng0 + mx / (111320.0 * pk_cos), 7), round(pk_lat0 + my / 110540.0, 7)]

    pk_a, pk_b, pk_r = 142.0, 72.0, 25.0
    parking_roundabout = make_canopy_ring(pk_lat0, pk_lng0, pk_r, 20, 0.0, 0.0)
    parking_roads = [
        (
            'MGMSS Parking Outer Loop',
            [pk_pt(-pk_a, -pk_b), pk_pt(pk_a, -pk_b), pk_pt(pk_a, pk_b), pk_pt(-pk_a, pk_b), pk_pt(-pk_a, -pk_b)],
            9900010,
            'service',
        ),
        ('MGMSS Parking Roundabout', parking_roundabout, 9900011, 'service'),
        ('MGMSS Parking SW Spoke', [pk_pt(-pk_a, 0.0), pk_pt(-pk_r, 0.0)], 9900012, 'service'),
        ('MGMSS Parking NE Spoke', [pk_pt(pk_r, 0.0), pk_pt(pk_a, 0.0)], 9900013, 'service'),
        ('MGMSS Parking NW Spoke', [pk_pt(0.0, -pk_b), pk_pt(0.0, -pk_r)], 9900014, 'service'),
        ('MGMSS Parking SE Spoke', [pk_pt(0.0, pk_r), pk_pt(0.0, pk_b)], 9900015, 'service'),
        ('MGMSS Parking Y-Junction Approach', [[79.5895507, 17.9987595], pk_pt(-65.0, -pk_b)], 9900020, 'service'),
    ]
    for p_name, p_coords, p_wid, p_kind in parking_roads:
        road_features.append({
            'type': 'Feature',
            'properties': {'kind': p_kind, 'wayId': p_wid, 'name': p_name},
            'geometry': {'type': 'LineString', 'coordinates': p_coords},
        })

    # Campus Building & Landmark Labels (collision-checked offline HTML markers)
    campus_label_points = [
        {'lng': 79.59106, 'lat': 18.00122, 'label': 'Main Building', 'kind': 'major'},
        {'lng': 79.59128, 'lat': 18.00227, 'label': 'Skill Center', 'kind': 'major'},
        {'lng': 79.59177, 'lat': 18.00226, 'label': 'Sports Auditorium', 'kind': 'major'},
        {'lng': 79.59078, 'lat': 18.00330, 'label': 'KMC Cricket Ground', 'kind': 'campus'},
        {'lng': 79.58987, 'lat': 18.00164, 'label': 'Library', 'kind': 'campus'},
        {'lng': 79.58994, 'lat': 18.00128, 'label': 'MRU', 'kind': 'campus'},
        {'lng': 79.58928, 'lat': 18.00158, 'label': 'Post Office', 'kind': 'campus'},
        {'lng': 79.59085, 'lat': 17.99944, 'label': 'NRI Alumni Auditorium', 'kind': 'campus'},
        {'lng': 79.59040, 'lat': 18.00017, 'label': 'I ♥ KMC', 'kind': 'campus'},
        {'lng': 79.59181, 'lat': 18.00017, 'label': 'Gymkhana (G)\nStudent Body Room (1F)', 'kind': 'campus'},
        {'lng': 79.59370, 'lat': 17.99879, 'label': 'Government College\nof Nursing', 'kind': 'campus'},
        {'lng': 79.58923, 'lat': 17.99884, 'label': 'KMC Guest House', 'kind': 'campus'},
        {'lng': 79.58895, 'lat': 17.99910, 'label': 'District TB\nControl Office', 'kind': 'campus'},
        {'lng': 79.58812, 'lat': 18.00026, 'label': 'KMC Super Speciality\nHospital (PMSSY)', 'kind': 'hospital'},
        {'lng': 79.59225, 'lat': 17.99585, 'label': 'Mahatma Gandhi Memorial\nSuper Speciality Hospital (MGMSS • 24 Floors)', 'kind': 'hospital'},
        {'lng': 79.58902, 'lat': 17.99758, 'label': 'Union Bank', 'kind': 'campus'},
        {'lng': 79.58848, 'lat': 17.99738, 'label': 'Main Gate Inward', 'kind': 'campus'},
        {'lng': 79.58882, 'lat': 17.99722, 'label': 'Main Gate Outward', 'kind': 'campus'},
        {'lng': 79.58888, 'lat': 18.00263, 'label': 'Ladies Hostel', 'kind': 'hostel'},
        {'lng': 79.59253, 'lat': 18.00255, 'label': 'Boys & Rayudu Hostel', 'kind': 'hostel'},
    ]
    building_labels_fc = {
        'type': 'FeatureCollection',
        'features': [
            {
                'type': 'Feature',
                'properties': {'label': item['label'], 'kind': item['kind']},
                'geometry': {'type': 'Point', 'coordinates': [item['lng'], item['lat']]},
            }
            for item in campus_label_points
        ],
    }

    turf_features = [
        {
            'type': 'Feature',
            'properties': {'name': 'KMC Campus Grounds', 'kind': 'grounds'},
            'geometry': {
                'type': 'Polygon',
                'coordinates': [oriented_turf_rect],
            },
        }
    ]
    # Cricket Ground Oval (sandy-earth field inside track ways 279824283 + 876535534)
    w_oval_a = ways.get(279824283)
    w_oval_b = ways.get(876535534)
    if w_oval_a and w_oval_b:
        pts_a = [
            [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
            for nid in w_oval_a['nodes']
            if nid in nodes
        ]
        pts_b = [
            [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
            for nid in w_oval_b['nodes']
            if nid in nodes
        ]
        if len(pts_a) >= 4 and len(pts_b) >= 4:
            oval_ring = close_ring(pts_a + pts_b[1:])
            turf_features.append({
                'type': 'Feature',
                'properties': {'name': 'KMC Cricket Ground Field', 'kind': 'cricket_oval'},
                'geometry': {'type': 'Polygon', 'coordinates': [oval_ring]},
            })
    park_way = ways.get(197402775)
    if park_way:
        park_pts = [
            [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
            for nid in park_way['nodes']
            if nid in nodes
        ]
        if len(park_pts) >= 4:
            close_ring(park_pts)
            turf_features.append({
                'type': 'Feature',
                'properties': {'name': 'Central Park Roundabout', 'kind': 'park'},
                'geometry': {
                    'type': 'Polygon',
                    'coordinates': [park_pts],
                },
            })
            # Central Fountain basin (photo #056 at P10: 18.0005683, 79.5907733)
            turf_features.append({
                'type': 'Feature',
                'properties': {'name': 'Central Park Fountain', 'kind': 'fountain'},
                'geometry': {
                    'type': 'Polygon',
                    'coordinates': [make_canopy_ring(18.0005683, 79.5907733, 7.2, 16, 0.0, 0.0)],
                },
            })

    # 5. Build Verified 3D Tree Trunks & Tiered Canopy Polygons (collision-checked vs buildings & roads)
    tree_meta = []
    tree_trunk_features = []
    tree_lower_features = []
    tree_upper_features = []

    if CONFIRMED_TREES_FILE.exists():
        raw_trees = json.loads(CONFIRMED_TREES_FILE.read_text(encoding='utf-8'))
        for idx, item in enumerate(raw_trees):
            tlat = float(item['lat'])
            tlng = float(item['lng'])
            kind = str(item.get('kind', 'spreading_neem'))
            radius_m = float(item.get('radiusM', 4.2 if kind == 'spreading_neem' else 1.8))
            height_m = float(item.get('heightM', 10.0 if kind == 'spreading_neem' else 12.4))

            inside_bldg = any(
                point_in_ring(tlng, tlat, b['geometry']['coordinates'][0])
                for b in building_features
            )
            road_dist = min_dist_to_roads_m(tlat, tlng, road_features)
            if inside_bldg or road_dist < 6.5:
                print(
                    f"Skipping tree {item.get('id')} due to clearance collision "
                    f"(inside_bldg={inside_bldg}, road_dist={road_dist:.1f}m)"
                )
                continue

            tree_meta.append({
                'id': item['id'],
                'lat': round(tlat, 7),
                'lng': round(tlng, 7),
                'kind': kind,
                'radiusM': round(radius_m, 2),
                'heightM': round(height_m, 2),
                'label': item.get('label', 'Campus Tree'),
            })

            if kind == 'ashoka_column':
                trunk_r = 0.36
                trunk_h = 2.2
                low_r, low_base, low_h, low_color = radius_m, 2.0, height_m * 0.62, '#214d33'
                top_r, top_base, top_h, top_color = radius_m * 0.56, height_m * 0.58, height_m, '#326d4a'
                wobble = 0.04
                crown_sides = 10
            elif kind == 'palm_royal':
                trunk_r = 0.26
                trunk_h = round(height_m * 0.60, 2)
                low_r, low_base, low_h, low_color = radius_m, round(trunk_h - 0.3, 2), round(height_m * 0.84, 2), '#245d3a'
                top_r, top_base, top_h, top_color = round(radius_m * 0.68, 2), round(height_m * 0.80, 2), round(height_m, 2), '#378251'
                wobble = 0.22
                crown_sides = 12
            else:
                trunk_r = 0.58
                trunk_h = round(height_m * 0.38, 2)
                low_r, low_base, low_h, low_color = radius_m, round(trunk_h - 0.3, 2), round(height_m * 0.72, 2), '#1f4a31'
                top_r, top_base, top_h, top_color = round(radius_m * 0.72, 2), round(height_m * 0.66, 2), round(height_m, 2), '#2e6a47'
                wobble = 0.08
                crown_sides = 10

            phase = float((idx * 29) % 360)
            tree_trunk_features.append({
                'type': 'Feature',
                'properties': {'id': item['id'], 'height': trunk_h, 'base': 0, 'color': '#6e6456' if kind == 'palm_royal' else '#4a3728'},
                'geometry': {'type': 'Polygon', 'coordinates': [make_canopy_ring(tlat, tlng, trunk_r, 8, 0.0, phase)]},
            })
            tree_lower_features.append({
                'type': 'Feature',
                'properties': {'id': item['id'], 'height': low_h, 'base': low_base, 'color': low_color},
                'geometry': {'type': 'Polygon', 'coordinates': [make_canopy_ring(tlat, tlng, low_r, crown_sides, wobble, phase)]},
            })
            tree_upper_features.append({
                'type': 'Feature',
                'properties': {'id': item['id'], 'height': top_h, 'base': top_base, 'color': top_color},
                'geometry': {'type': 'Polygon', 'coordinates': [make_canopy_ring(tlat, tlng, top_r, crown_sides, wobble, phase + 18.0)]},
            })

    # 4b. Append verified KMC Main Building & Union Bank connecting footpaths (no unbuilt SE Hospital spur)
    supplemental_nodes = [
        {'id': 'kmc_anat_entry_door', 'label': 'Anatomy Wing Entry Walk', 'lat': 18.0013942, 'lng': 79.5905371},
        {'id': 'kmc_anat_loop_jn', 'label': 'Central Roundabout North', 'lat': 18.0010583, 'lng': 79.5905639},
        {'id': 'kmc_phys_entry_door', 'label': 'Physiology Wing Entry Walk', 'lat': 18.0007819, 'lng': 79.5914881},
        {'id': 'kmc_phys_loop_jn', 'label': 'Central Park Loop East Curve', 'lat': 18.0006223, 'lng': 79.5912582},
        {'id': 'kmc_north_nw_door', 'label': 'Way to Skill Center (NW Portico)', 'lat': 18.0018638, 'lng': 79.5912935},
        {'id': 'kmc_north_nw_mid', 'label': 'Skill Center South Courtyard Walk', 'lat': 18.00205, 'lng': 79.591418},
        {'id': 'kmc_north_ne_door', 'label': 'Way to Skill Center (NE Portico)', 'lat': 18.0017127, 'lng': 79.5915446},
        {'id': 'kmc_north_ne_mid', 'label': 'Auditorium Courtyard Walk', 'lat': 18.00189, 'lng': 79.591755},
        {'id': 'kmc_union_bank_entry', 'label': 'Union Bank Main Gate', 'lat': 17.99758, 'lng': 79.58902},
    ]
    for sn in supplemental_nodes:
        kept_nodes[sn['id']] = sn

    supplemental_edges = [
        ('kmc_anat_loop_jn', 'n2076427355'),
        ('kmc_anat_loop_jn', 'n2076427375'),
        ('kmc_anat_entry_door', 'kmc_anat_loop_jn'),
        ('kmc_phys_loop_jn', 'n2076427333'),
        ('kmc_phys_loop_jn', 'n2076427309'),
        ('kmc_phys_entry_door', 'kmc_phys_loop_jn'),
        ('kmc_north_nw_door', 'kmc_north_nw_mid'),
        ('kmc_north_nw_mid', 'n8186027411'),
        ('kmc_north_ne_door', 'n8186027416'),
        ('kmc_north_ne_mid', 'n8186027416'),
        ('kmc_north_ne_mid', 'kmc_north_nw_mid'),
        ('n2076427230', 'kmc_union_bank_entry'),
    ]
    for a, b in supplemental_edges:
        edges_set.add((a, b) if a < b else (b, a))

    supplemental_roads = [
        ('Main Bldg Anatomy Entry Walk', [[79.5905371, 18.0013942], [79.5905639, 18.0010583]], 9900001),
        ('Main Bldg Physiology Entry Walk', [[79.5914881, 18.0007819], [79.5912582, 18.0006223]], 9900002),
        ('Skill Center NW Portico Walk', [[79.5912935, 18.0018638], [79.591418, 18.00205], [79.591531, 18.0022195]], 9900003),
        ('Main Block NE Portico Link', [[79.5915446, 18.0017127], [79.5916343, 18.001703]], 9900004),
        ('Main Block Rear Cross Courtyard Path', [[79.591418, 18.00205], [79.591755, 18.00189]], 9900005),
        ('Union Bank Main Gate Spur', [[79.5887762, 17.9975703], [79.58902, 17.99758]], 9900008),
    ]
    for name, coords, wid in supplemental_roads:
        road_features.append({
            'type': 'Feature',
            'properties': {'kind': 'path', 'wayId': wid, 'name': name},
            'geometry': {'type': 'LineString', 'coordinates': coords},
        })

    nodes_list = sorted(kept_nodes.values(), key=lambda n: n['id'])
    edges_list = sorted(list(edges_set))

    roads_fc = {'type': 'FeatureCollection', 'features': road_features}
    buildings_fc = {'type': 'FeatureCollection', 'features': building_features}
    turf_fc = {'type': 'FeatureCollection', 'features': turf_features}
    trunks_fc = {'type': 'FeatureCollection', 'features': tree_trunk_features}
    canopies_lower_fc = {'type': 'FeatureCollection', 'features': tree_lower_features}
    canopies_upper_fc = {'type': 'FeatureCollection', 'features': tree_upper_features}

    ts = (
        "// Auto-generated from OpenStreetMap ODbL + Overture Maps (Google Open Buildings / Microsoft ML) for KMC, Warangal.\n"
        "// Attribution: © OpenStreetMap contributors (ODbL) & Overture Maps Foundation. Regenerate via `python3 scripts/build_kmc_osm_geojson.py`.\n\n"
        "export interface RoadNode {\n"
        "  id: string;\n"
        "  label: string;\n"
        "  lat: number;\n"
        "  lng: number;\n"
        "}\n\n"
        "export interface CampusTreeMeta {\n"
        "  id: string;\n"
        "  lat: number;\n"
        "  lng: number;\n"
        "  kind: 'spreading_neem' | 'ashoka_column' | 'palm_royal';\n"
        "  radiusM: number;\n"
        "  heightM: number;\n"
        "  label: string;\n"
        "}\n\n"
        f"export const KMC_ROAD_NODES: RoadNode[] = {json.dumps(nodes_list, indent=2)};\n\n"
        f"export const KMC_ROAD_EDGES: Array<[string, string]> = {json.dumps(edges_list, indent=2)};\n\n"
        f"export const KMC_CAMPUS_ROADS_GEOJSON = {json.dumps(roads_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_BUILDINGS_GEOJSON = {json.dumps(buildings_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_SIGNAGE_GEOJSON = {json.dumps(signage_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_TURF_GEOJSON = {json.dumps(turf_fc)} as const;\n\n"
        f"export const KMC_NAVIGABLE_CAMPUS_POLYGON: Array<[number, number]> = {json.dumps(kmc_navigable_polygon)};\n\n"
        f"export const KMC_VISUAL_CAMPUS_POLYGON: Array<[number, number]> = {json.dumps(kmc_visual_campus_polygon)};\n\n"
        f"export const KMC_BUILDING_LABELS_GEOJSON = {json.dumps(building_labels_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_TREES_META: CampusTreeMeta[] = {json.dumps(tree_meta, indent=2)};\n\n"
        f"export const KMC_CAMPUS_TREE_TRUNKS_GEOJSON = {json.dumps(trunks_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON = {json.dumps(canopies_lower_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_TREE_CANOPIES_UPPER_GEOJSON = {json.dumps(canopies_upper_fc)} as const;\n"
    )

    OUT_FILE.write_text(ts, encoding='utf-8')
    print(
        f"Wrote {OUT_FILE}: {len(nodes_list)} nodes, {len(edges_list)} edges, "
        f"{len(road_features)} roads, {len(building_features)} buildings, {len(tree_meta)} trees"
    )


if __name__ == '__main__':
    main()

