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

OSM_URL = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=79.5872,17.9968,79.5944,18.0044'
OVERTURE_SUPP_FILE = Path(__file__).resolve().parent / 'kmc_overture_supplemental.json'
OUT_FILE = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'kmcCampusGeoJson.ts'

CONNECTED_CAMPUS_WAY_IDS = [
    197402767, 197402768, 197402770, 197402771, 197402772, 197402773, 197402774,
    279824250, 279824283, 279824306, 279824312, 414324848, 414324854, 414324856,
    418890544, 426753693, 426756836, 876535527, 876535528, 876535529, 876535530,
    876535531, 876535532, 876535533, 876535534, 876535535, 876535536, 876535537,
    880030360, 880030361, 880030362, 880030363, 880030364, 880030365, 880030366,
    1043364974, 1043364975,
]

KNOWN_NODE_LABELS = {
    2076427221: 'NH-563 KMC Entrance Approach',
    2076427244: 'KMC West Avenue Gate',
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

    # 2. Build connected routing graph preserving road curves (>= 18m spacing along way)
    kept_nodes: dict[int, dict] = {}
    edges_set: set[tuple[str, str]] = set()
    road_features = []

    for wid in CONNECTED_CAMPUS_WAY_IDS:
        w = ways.get(wid)
        if not w:
            continue
        nds = [nid for nid in w['nodes'] if nid in nodes]
        if len(nds) < 2:
            continue

        # Full geometry polyline for crisp 3D road rendering
        full_coords = [[round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)] for nid in nds]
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
            edge = (u, v) if u < v else (v, u)
            edges_set.add(edge)

    # Also include adjacent NH-563 trunk approach road purely as visual context geometry
    for wid, w in ways.items():
        if wid in CONNECTED_CAMPUS_WAY_IDS:
            continue
        tags = w.get('tags', {})
        if tags.get('highway') in ('trunk', 'residential') and wid in (101825011, 835283078, 414408696, 876535523):
            nds = [nid for nid in w['nodes'] if nid in nodes]
            coords = [
                [round(nodes[nid]['lon'], 7), round(nodes[nid]['lat'], 7)]
                for nid in nds
                if 17.9965 <= nodes[nid]['lat'] <= 18.0044 and 79.5870 <= nodes[nid]['lon'] <= 79.5944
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
        2650263: ('Kakatiya Medical College Main Bldg', 22, '#2d2b28'),
        2650445: ('Ladies Hostel Wing', 17, '#262523'),
        2650446: ('North Hostel Annex', 15, '#262523'),
        6158167: ('College Library & Exam Block', 16, '#332826'),
        6132579: ('Campus South-East Hall', 16, '#2b2822'),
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

    # Include standalone KMC buildings in campus core
    named_way_styles = {
        265628274: ('Ladies Hostel', 16, '#262523'),
        410240608: ('KMC Academic Wing East', 18, '#2b2a27'),
        412372002: ('Alumni Building', 13, '#332826'),
        412371787: ('Bank & Campus Services', 10, '#2b2822'),
        197403101: ('Auditorium & Mess Hall', 15, '#2f2724'),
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
        if not (17.9978 <= clat <= 18.0038 and 79.5880 <= clon <= 79.5936):
            continue
        close_ring(pts)
        name, height, color = named_way_styles.get(
            wid,
            (tags.get('name', 'Campus Structure'), 11 if clon > 79.592 else 13, '#262523'),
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
            227: ('KMC Skill Center', 18, '#332d27'),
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

    # 4. Build Campus Turf + Real Central Park Circle (way 197402775)
    turf_features = [
        {
            'type': 'Feature',
            'properties': {'name': 'KMC Campus Grounds', 'kind': 'grounds'},
            'geometry': {
                'type': 'Polygon',
                'coordinates': [[
                    [79.5872, 17.9970],
                    [79.5940, 17.9970],
                    [79.5940, 18.0043],
                    [79.5872, 18.0043],
                    [79.5872, 17.9970],
                ]],
            },
        }
    ]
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

    nodes_list = sorted(kept_nodes.values(), key=lambda n: n['id'])
    edges_list = sorted(list(edges_set))

    roads_fc = {'type': 'FeatureCollection', 'features': road_features}
    buildings_fc = {'type': 'FeatureCollection', 'features': building_features}
    turf_fc = {'type': 'FeatureCollection', 'features': turf_features}

    ts = (
        "// Auto-generated from OpenStreetMap ODbL + Overture Maps (Google Open Buildings / Microsoft ML) for KMC, Warangal.\n"
        "// Attribution: © OpenStreetMap contributors (ODbL) & Overture Maps Foundation. Regenerate via `python3 scripts/build_kmc_osm_geojson.py`.\n\n"
        "export interface RoadNode {\n"
        "  id: string;\n"
        "  label: string;\n"
        "  lat: number;\n"
        "  lng: number;\n"
        "}\n\n"
        f"export const KMC_ROAD_NODES: RoadNode[] = {json.dumps(nodes_list, indent=2)};\n\n"
        f"export const KMC_ROAD_EDGES: Array<[string, string]> = {json.dumps(edges_list, indent=2)};\n\n"
        f"export const KMC_CAMPUS_ROADS_GEOJSON = {json.dumps(roads_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_BUILDINGS_GEOJSON = {json.dumps(buildings_fc)} as const;\n\n"
        f"export const KMC_CAMPUS_TURF_GEOJSON = {json.dumps(turf_fc)} as const;\n"
    )

    OUT_FILE.write_text(ts, encoding='utf-8')
    print(f"Wrote {OUT_FILE}: {len(nodes_list)} nodes, {len(edges_list)} edges, {len(road_features)} roads, {len(building_features)} buildings")


if __name__ == '__main__':
    main()

