# KMC Campus Map — Real-Life Field Testing & Calibration Strategy

This guide defines the field verification protocol for **Kakatiya Medical College (KMC), Warangal** using the OSM ODbL campus network (`17.9970–18.0044° N`, `79.5872–79.5944° E`) and KRITI's built-in GPS smoothing + Admin Field Recorder.

---

## 1. Prerequisites Before Stepping on Campus
1. **HTTPS Required for Mobile GPS:** Mobile Safari and Chrome block `navigator.geolocation` on plain HTTP URLs (except `localhost`). Always test field walks over an **HTTPS** URL (Vercel/Netlify staging deploy, or a Cloudflare/ngrok HTTPS tunnel pointing to Vite).
2. **Location Permission:** Enable **Precise Location** (Android: *High Accuracy*, iOS: *Precise Location ON*).
3. **Device Preparation:** Use 2 phones (Android Chrome + iOS Safari) with Wi-Fi + Mobile Data enabled so assisted GPS (A-GPS) locks within 3–8 seconds.

---

## 2. Phase A — Static Entrance Coordinate Audit
Walk to each physical registration desk, dining counter, auditorium entrance, and stall door holding the Admin Panel (`/admin/login` → **KMC Campus Map**):
1. Stand **2–3 meters outside the main entrance doors** (not deep indoors where multi-path reflections add 20–40m drift).
2. Wait 10 seconds until accuracy settles at **≤ 10 m**.
3. Tap **Capture Current GPS** to populate exact latitude/longitude and confirm accuracy (`±Xm`), then enter the venue details and save.
4. Confirm in `Zoomed-Out` and `3D Nav Mode` that the beacon lands on the expected side of the building relative to its road (`kmcCampusGeoJson.ts`).

### Current Anchored Baseline Venues (OSM ODbL Verified)
| Venue | Latitude | Longitude | Physical Anchor |
| :--- | :--- | :--- | :--- |
| KMC Registration & Hospitality Desk | `18.00095` | `79.59088` | Main Academic Block Foyer Plaza |
| Main Dining Pavilion (Counter A) | `17.99947` | `79.59084` | Alumni Building & South Dining Court |
| Kakatiya Auditorium | `18.00222` | `79.59153` | North Academic Auditorium Wing |
| MedQuest Mini-Game Arena | `18.00052` | `79.59064` | Central Park Roundabout |

---

## 3. Phase B — Benchmark Campus Walk Tests
Open a Delegate Card (`/d/demo-kmc-2026` or printed QR) → tap **Open KMC Campus Map**, select each destination, and physically walk the suggested purple/crimson line:

1. **Walk 1 (South Entrance → Registration Desk):**
   - Start near NH-563 Main Gate (`17.9975, 79.5888`), select **KMC Registration & Hospitality Desk**.
   - **Pass criterion:** Route stays on `Main Campus Avenue` around Central Park Roundabout without cutting across compound walls; avatar dot leads within 10–15 m of actual position.
2. **Walk 2 (Registration Desk → Kakatiya Auditorium):**
   - Start at Main Academic Block plaza, select **Kakatiya Auditorium**.
   - **Pass criterion:** Turns mirror actual outdoor walkways around Main Bldg (`Boys Hostel Perimeter Road` / `North Academic`).
3. **Walk 3 (Auditorium → Main Dining Pavilion):**
   - Select **Main Dining Pavilion (Counter A)**.
   - **Pass criterion:** Distance counter counts down monotonically; no erratic backwards jump at corners.
4. **Walk 4 (Central Roundabout → MedQuest Mini-Game Arena):**
   - Walk toward Central Park (`18.00052, 79.59064`).
   - **Pass criterion:** Within **15 m**, banner transitions to `Arrived at MedQuest Mini-Game Arena!`.
5. **Walk 5 (West Avenue & Ladies Hostel Loop):**
   - Walk west courtyard (`18.0018, 79.5898` → `18.0025, 79.5888`) to verify Ladies Hostel / Library footpath alignment.

---

## 4. Phase C — Indoor / Corridor GPS Noise Stress Test
Walk inside the Main Academic Block portico or ground-floor hallway for 30 seconds while watching `[data-testid="inapp-turn-banner"]`:
- **Pass criterion:**
  - When browser GPS reports `accuracy > 25 m`, the **`Weak GPS`** amber badge appears in the navigation banner.
  - Coarse indoor spikes jumping `> 12 m` under `Weak GPS` are filtered by `filterGpsSample()`, preventing the delegate avatar from teleporting across walls.
  - Standing still outdoors does not jitter (`< 3 m` movement threshold suppressed).

---

## 5. Recording Missing Shortcuts & Re-Calibrating the Graph
If you discover an unmapped footpath, staircase, or temporary event barricade on campus:
1. Open **Admin Panel → KMC Campus Map → On-Campus Field GPS Walk Recorder**.
2. Enter the path name (e.g., `Library East Footpath`) and tap **Start Walk Recording**.
3. Walk the real footpath end-to-end at normal pace, then tap **Stop Recording** → **Export Walk GeoJSON**.
4. Add the exported GeoJSON way to OSM or merge its coordinates into `scripts/build_kmc_osm_geojson.py` and regenerate `src/data/kmcCampusGeoJson.ts`.

