import type {
  IndoorFloorBlueprint,
  IndoorNavEdge,
  IndoorNavNode,
  IndoorRoomPoi,
} from './kmcIndoorVenues';

/**
 * Sketch & Redline Ground Floor Blueprint for KMC Main Building (`Kakatiya Medical College Main Bldg`)
 * - Outer perimeter + 8 real open-to-sky courtyard cutouts (`H1..H8`) from verified OSM footprint
 * - Incorporates all Phase 35 annotated fixes:
 *   * West Exit opening through West outer wall below Anatomy Lecture Hall
 *   * Anatomy Wing Entry between Anatomy HOD Office & Professors Cabins
 *   * Seamless South Wall joins (`Ladies Toilet <-> Sargent Office <-> Principal Office`)
 *   * Principal Office opening NW into West Corridor leading toward Academic Office & Skill Center
 *   * Main Entrance & Inward Office aligned NE toward Central Curved Stairs
 *   * Solid `closed` bridge corners between Academic / Admin Office and Courtyard H4
 *   * North Gallery `Student Store` & `Reading Room`, relocated AC Conf Hall (SE) & extended VRDL (SW) doors,
 *     and twin corner `Way to Skill Center` exits connected to the rear garden & alley footpaths
 */

export const MAIN_BLDG_OUTER_RING: Array<[number, number]> = [
  [
    79.59106,
    18.0016814
  ],
  [
    79.5911992,
    18.0018907
  ],
  [
    79.59126,
    18.0018541
  ],
  [
    79.5912743,
    18.0018754
  ],
  [
    79.5915679,
    18.0016987
  ],
  [
    79.5915527,
    18.0016758
  ],
  [
    79.5916191,
    18.0016359
  ],
  [
    79.5914808,
    18.0014281
  ],
  [
    79.5915285,
    18.0013965
  ],
  [
    79.5919775,
    18.000736
  ],
  [
    79.5918972,
    18.0006866
  ],
  [
    79.5919086,
    18.0006697
  ],
  [
    79.591753,
    18.000574
  ],
  [
    79.5917408,
    18.0005919
  ],
  [
    79.5916567,
    18.0005401
  ],
  [
    79.5912505,
    18.0011452
  ],
  [
    79.5911509,
    18.0012057
  ],
  [
    79.5911263,
    18.0011786
  ],
  [
    79.5909969,
    18.0012607
  ],
  [
    79.5910111,
    18.0012813
  ],
  [
    79.5908947,
    18.0013476
  ],
  [
    79.5909003,
    18.0013564
  ],
  [
    79.5901568,
    18.0014338
  ],
  [
    79.5901679,
    18.0015318
  ],
  [
    79.5901409,
    18.0015346
  ],
  [
    79.5901603,
    18.0017055
  ],
  [
    79.5901897,
    18.0017025
  ],
  [
    79.5902004,
    18.0017966
  ],
  [
    79.5910097,
    18.0017147
  ],
  [
    79.59106,
    18.0016814
  ]
];

export const MAIN_BLDG_COURTYARD_HOLES: Array<Array<[number, number]>> = [
  [
    [
      79.5905574,
      18.0014823
    ],
    [
      79.5905812,
      18.0016486
    ],
    [
      79.5906319,
      18.0016421
    ],
    [
      79.5906272,
      18.0016097
    ],
    [
      79.5907059,
      18.0015995
    ],
    [
      79.5907113,
      18.001637
    ],
    [
      79.5907687,
      18.0016296
    ],
    [
      79.5907441,
      18.0014581
    ],
    [
      79.5905574,
      18.0014823
    ]
  ],
  [
    [
      79.5904514,
      18.0015026
    ],
    [
      79.5904695,
      18.0016619
    ],
    [
      79.5902922,
      18.0016801
    ],
    [
      79.5902741,
      18.0015209
    ],
    [
      79.5904514,
      18.0015026
    ]
  ],
  [
    [
      79.5909721,
      18.001615
    ],
    [
      79.59086,
      18.0016235
    ],
    [
      79.5908361,
      18.0014591
    ],
    [
      79.5909135,
      18.0014582
    ],
    [
      79.5909803,
      18.0014159
    ],
    [
      79.591073,
      18.0015536
    ],
    [
      79.5909721,
      18.001615
    ]
  ],
  [
    [
      79.5913925,
      18.0014905
    ],
    [
      79.5914804,
      18.0016284
    ],
    [
      79.5912478,
      18.0017626
    ],
    [
      79.5911599,
      18.0016247
    ],
    [
      79.5913925,
      18.0014905
    ]
  ],
  [
    [
      79.5914894,
      18.0013103
    ],
    [
      79.5913932,
      18.0013657
    ],
    [
      79.5912942,
      18.0012291
    ],
    [
      79.591363,
      18.0011952
    ],
    [
      79.5914026,
      18.0011289
    ],
    [
      79.5915505,
      18.0012123
    ],
    [
      79.5914894,
      18.0013103
    ]
  ],
  [
    [
      79.5914439,
      18.001064
    ],
    [
      79.5915937,
      18.0011527
    ],
    [
      79.5916207,
      18.0011114
    ],
    [
      79.5915915,
      18.0010941
    ],
    [
      79.5916335,
      18.0010301
    ],
    [
      79.5916673,
      18.0010501
    ],
    [
      79.591698,
      18.0010033
    ],
    [
      79.5915436,
      18.0009118
    ],
    [
      79.5914439,
      18.001064
    ]
  ],
  [
    [
      79.5916768,
      18.0007172
    ],
    [
      79.5918198,
      18.0008039
    ],
    [
      79.5917335,
      18.0009326
    ],
    [
      79.5915905,
      18.0008458
    ],
    [
      79.5916768,
      18.0007172
    ]
  ],
  [
    [
      79.5911139,
      18.0013529
    ],
    [
      79.5911109,
      18.0013547
    ],
    [
      79.5911915,
      18.0014754
    ],
    [
      79.5912986,
      18.0014107
    ],
    [
      79.5912181,
      18.00129
    ],
    [
      79.591215,
      18.0012919
    ],
    [
      79.5912223,
      18.0013066
    ],
    [
      79.5912248,
      18.0013199
    ],
    [
      79.5912243,
      18.0013316
    ],
    [
      79.5912191,
      18.0013479
    ],
    [
      79.5912118,
      18.001359
    ],
    [
      79.5912006,
      18.0013692
    ],
    [
      79.5911883,
      18.0013759
    ],
    [
      79.5911747,
      18.0013796
    ],
    [
      79.5911629,
      18.0013803
    ],
    [
      79.5911466,
      18.0013775
    ],
    [
      79.5911302,
      18.0013697
    ],
    [
      79.5911139,
      18.0013529
    ]
  ]
];

export interface MainBldgExteriorLink {
  indoorNodeId: string;
  campusNodeHint: { lat: number; lng: number };
  entryLabel: string;
  entranceInstruction: string;
}

export const MAIN_BLDG_EXTERIOR_LINKS: MainBldgExteriorLink[] = [
  {
    indoorNodeId: 'mb-g-ent-main',
    campusNodeHint: { lat: 18.0011944, lng: 79.591098 },
    entryLabel: 'KMC Main Bldg — Main Entrance',
    entranceInstruction: 'Enter KMC Main Bldg through Main Entrance (South Lawn)',
  },
  {
    indoorNodeId: 'mb-g-ent-anat',
    campusNodeHint: { lat: 18.0013942, lng: 79.5905371 },
    entryLabel: 'KMC Main Bldg — Anatomy Wing Entry',
    entranceInstruction: 'Enter KMC Main Bldg via South-West Anatomy Entry Porch',
  },
  {
    indoorNodeId: 'mb-g-ent-west',
    campusNodeHint: { lat: 18.0014721, lng: 79.5901469 },
    entryLabel: 'KMC Main Bldg — West Exit (West Wall)',
    entranceInstruction: 'Enter KMC Main Bldg via West Exit Vestibule beside Anatomy Lecture Hall',
  },
  {
    indoorNodeId: 'mb-g-ent-phys',
    campusNodeHint: { lat: 18.0007819, lng: 79.5914881 },
    entryLabel: 'KMC Main Bldg — Physiology Wing Entry',
    entranceInstruction: 'Enter KMC Main Bldg via South-East Physiology Wing Entry',
  },
  {
    indoorNodeId: 'mb-g-ent-skill',
    campusNodeHint: { lat: 18.0017127, lng: 79.5915446 },
    entryLabel: 'KMC Main Bldg — Way to Skill Center (NE Portico)',
    entranceInstruction: 'Enter KMC Main Bldg North-East Portico Exit (Way to Skill Center)',
  },
  {
    indoorNodeId: 'mb-g-ent-skill2',
    campusNodeHint: { lat: 18.0018638, lng: 79.5912935 },
    entryLabel: 'KMC Main Bldg — Way to Skill Center (NW Portico)',
    entranceInstruction: 'Enter KMC Main Bldg North-West Portico Exit (Way to Skill Center)',
  },
];

export const MAIN_BLDG_NAV_NODES: IndoorNavNode[] = [
  {
    "id": "mb-g-ent-west",
    "floor": 0,
    "lat": 18.0014721,
    "lng": 79.5901714,
    "label": "West Exit (West Wall)",
    "kind": "entrance"
  },
  {
    "id": "mb-g-ent-anat",
    "floor": 0,
    "lat": 18.0014141,
    "lng": 79.5905371,
    "label": "Anatomy Wing Entry",
    "kind": "entrance"
  },
  {
    "id": "mb-g-ent-main",
    "floor": 0,
    "lat": 18.001202,
    "lng": 79.591109,
    "label": "Main Entrance",
    "kind": "entrance"
  },
  {
    "id": "mb-g-ent-phys",
    "floor": 0,
    "lat": 18.0007964,
    "lng": 79.5915014,
    "label": "Physiology Wing Entry",
    "kind": "entrance"
  },
  {
    "id": "mb-g-ent-skill",
    "floor": 0,
    "lat": 18.0016991,
    "lng": 79.5915371,
    "label": "Way to Skill Center (NE Exit)",
    "kind": "entrance"
  },
  {
    "id": "mb-g-ent-skill2",
    "floor": 0,
    "lat": 18.0018503,
    "lng": 79.5912859,
    "label": "Way to Skill Center (NW Exit)",
    "kind": "entrance"
  },
  {
    "id": "mb-g-cw-cap-s",
    "floor": 0,
    "lat": 18.0014875,
    "lng": 79.5902451,
    "label": "West Exit Vestibule",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-cap-m",
    "floor": 0,
    "lat": 18.0015897,
    "lng": 79.5902413,
    "label": "West End Corridor Mid",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-cap-n",
    "floor": 0,
    "lat": 18.0017046,
    "lng": 79.5902508,
    "label": "West End Corridor N",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h2n-1",
    "floor": 0,
    "lat": 18.0017046,
    "lng": 79.5903707,
    "label": "Dissection Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h2h1-n",
    "floor": 0,
    "lat": 18.0016892,
    "lng": 79.5905313,
    "label": "Anatomy North Junction W",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h2h1-m",
    "floor": 0,
    "lat": 18.0015807,
    "lng": 79.5905313,
    "label": "Anatomy Office Cross",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h2h1-s",
    "floor": 0,
    "lat": 18.0014604,
    "lng": 79.5905342,
    "label": "Anatomy Entry Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h2s-m",
    "floor": 0,
    "lat": 18.0014785,
    "lng": 79.5903755,
    "label": "Anatomy South Corridor W",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h1n-m",
    "floor": 0,
    "lat": 18.0016775,
    "lng": 79.5906588,
    "label": "Histology / Stairs Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h1h3-n",
    "floor": 0,
    "lat": 18.0016621,
    "lng": 79.5908081,
    "label": "Gents WC Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h1h3-m",
    "floor": 0,
    "lat": 18.0015355,
    "lng": 79.5908081,
    "label": "Demo Room Cross",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h1h3-s",
    "floor": 0,
    "lat": 18.0014332,
    "lng": 79.5908081,
    "label": "Ladies WC Cross",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h1s-m",
    "floor": 0,
    "lat": 18.0014387,
    "lng": 79.5906636,
    "label": "Anatomy Cabins Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h3n-m",
    "floor": 0,
    "lat": 18.001648,
    "lng": 79.590945,
    "label": "Gents / Sweepers / Security Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h3e-n",
    "floor": 0,
    "lat": 18.0016196,
    "lng": 79.5910858,
    "label": "West Gallery Gate",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h3e-m",
    "floor": 0,
    "lat": 18.00142,
    "lng": 79.591026,
    "label": "West Gallery Corridor (Academic)",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h3e-s",
    "floor": 0,
    "lat": 18.001355,
    "lng": 79.591045,
    "label": "West Gallery Start (Principal)",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cw-h3s-m",
    "floor": 0,
    "lat": 18.0014025,
    "lng": 79.590928,
    "label": "Sargent South Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-foyer",
    "floor": 0,
    "lat": 18.001252,
    "lng": 79.591146,
    "label": "Central Main Foyer (Stairs)",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-foyer-w",
    "floor": 0,
    "lat": 18.001285,
    "lng": 79.591096,
    "label": "Foyer West Passage",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-h8e",
    "floor": 0,
    "lat": 18.0012912,
    "lng": 79.591287,
    "label": "East Gallery Corridor (Admin)",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-h4w",
    "floor": 0,
    "lat": 18.0016757,
    "lng": 79.5911642,
    "label": "AC Conf Hall Gallery",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-h4nw",
    "floor": 0,
    "lat": 18.0018096,
    "lng": 79.5912492,
    "label": "North Gallery NW",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-h4ne",
    "floor": 0,
    "lat": 18.0016621,
    "lng": 79.5915042,
    "label": "North Gallery NE",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-h4e",
    "floor": 0,
    "lat": 18.0015083,
    "lng": 79.5914315,
    "label": "VRDL Green Corridor S",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cc-h4em",
    "floor": 0,
    "lat": 18.0015807,
    "lng": 79.5914759,
    "label": "VRDL Green Corridor Mid",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-nw",
    "floor": 0,
    "lat": 18.0014151,
    "lng": 79.5914098,
    "label": "East Wing North Junction",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5ne1",
    "floor": 0,
    "lat": 18.0013636,
    "lng": 79.5914919,
    "label": "Biochemistry Corridor NW",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5ne2",
    "floor": 0,
    "lat": 18.0012912,
    "lng": 79.591542,
    "label": "Biochemistry Corridor Mid",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5ne3",
    "floor": 0,
    "lat": 18.0012279,
    "lng": 79.5915864,
    "label": "Biochemistry Corridor SE",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5h6",
    "floor": 0,
    "lat": 18.0011736,
    "lng": 79.5916128,
    "label": "H5/H6 NE Junction",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5h6m",
    "floor": 0,
    "lat": 18.0011166,
    "lng": 79.5914919,
    "label": "Biochem PG Cross",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5h6w",
    "floor": 0,
    "lat": 18.0010497,
    "lng": 79.591388,
    "label": "Ladies / Hematology Junction",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5s1",
    "floor": 0,
    "lat": 18.0012161,
    "lng": 79.5912615,
    "label": "Admin VP Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h5sw",
    "floor": 0,
    "lat": 18.0011284,
    "lng": 79.5913153,
    "label": "SW Corridor H5",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h6ne1",
    "floor": 0,
    "lat": 18.0011103,
    "lng": 79.5916553,
    "label": "East Stairs / Lab Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h6ne2",
    "floor": 0,
    "lat": 18.0010198,
    "lng": 79.5917215,
    "label": "Biochem Demo Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h6h7e",
    "floor": 0,
    "lat": 18.0009655,
    "lng": 79.5917432,
    "label": "H6/H7 NE Corner",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h6h7m",
    "floor": 0,
    "lat": 18.0009022,
    "lng": 79.591627,
    "label": "Physio Profs Cross",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h6h7w",
    "floor": 0,
    "lat": 18.0008389,
    "lng": 79.5915392,
    "label": "Physiology Entry Cross",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h6sw",
    "floor": 0,
    "lat": 18.0009384,
    "lng": 79.591457,
    "label": "Hematology SW Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h7ne",
    "floor": 0,
    "lat": 18.0008841,
    "lng": 79.5918065,
    "label": "UG Lab Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h7e",
    "floor": 0,
    "lat": 18.0008027,
    "lng": 79.5918471,
    "label": "Physiology Hall SE Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h7se",
    "floor": 0,
    "lat": 18.0006987,
    "lng": 79.5917262,
    "label": "SE Stairs Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h7s",
    "floor": 0,
    "lat": 18.000676,
    "lng": 79.5916619,
    "label": "SE Corner Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-cse-h7sw",
    "floor": 0,
    "lat": 18.0007602,
    "lng": 79.591592,
    "label": "Amphibian / Demo SW Corridor",
    "kind": "corridor"
  },
  {
    "id": "mb-g-room-west-exit",
    "floor": 0,
    "lat": 18.0014602,
    "lng": 79.5901937,
    "label": "West Exit (Anatomy)",
    "kind": "room"
  },
  {
    "id": "mb-g-door-west-exit",
    "floor": 0,
    "lat": 18.0014571,
    "lng": 79.5902223,
    "label": "Exit Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-anat-hall",
    "floor": 0,
    "lat": 18.0016017,
    "lng": 79.5902117,
    "label": "Anatomy Lecture Hall",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-hall",
    "floor": 0,
    "lat": 18.0015025,
    "lng": 79.5902297,
    "label": "Anat Lec Hall Door",
    "kind": "door"
  },
  {
    "id": "mb-g-door-anat-hall-2",
    "floor": 0,
    "lat": 18.0016852,
    "lng": 79.5902517,
    "label": "Anat Lec Hall Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-embalming",
    "floor": 0,
    "lat": 18.0017527,
    "lng": 79.5902298,
    "label": "Embalming Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-embalming",
    "floor": 0,
    "lat": 18.0017494,
    "lng": 79.5902594,
    "label": "Embalming Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-dissection",
    "floor": 0,
    "lat": 18.001737,
    "lng": 79.590468,
    "label": "Dissection Hall",
    "kind": "room"
  },
  {
    "id": "mb-g-door-dissection",
    "floor": 0,
    "lat": 18.001696,
    "lng": 79.590574,
    "label": "Dissection Hall Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-histology",
    "floor": 0,
    "lat": 18.001706,
    "lng": 79.590777,
    "label": "Histology Lab",
    "kind": "room"
  },
  {
    "id": "mb-g-door-histology",
    "floor": 0,
    "lat": 18.001672,
    "lng": 79.590819,
    "label": "Histology Lab Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-gents-west",
    "floor": 0,
    "lat": 18.001692,
    "lng": 79.59091,
    "label": "Gents Toilet (West Wing)",
    "kind": "room"
  },
  {
    "id": "mb-g-door-gents-west",
    "floor": 0,
    "lat": 18.001663,
    "lng": 79.590908,
    "label": "Gents WC Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-sweepers",
    "floor": 0,
    "lat": 18.001686,
    "lng": 79.590963,
    "label": "Sweepers Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-sweepers",
    "floor": 0,
    "lat": 18.001658,
    "lng": 79.590961,
    "label": "Sweepers Room Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-security",
    "floor": 0,
    "lat": 18.001683,
    "lng": 79.591025,
    "label": "Security Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-security",
    "floor": 0,
    "lat": 18.001662,
    "lng": 79.591026,
    "label": "Security Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-anat-demo",
    "floor": 0,
    "lat": 18.0014494,
    "lng": 79.5902954,
    "label": "Anatomy Demo Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-demo",
    "floor": 0,
    "lat": 18.0014755,
    "lng": 79.5902983,
    "label": "Anat Demo Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-anat-hod",
    "floor": 0,
    "lat": 18.001412,
    "lng": 79.590658,
    "label": "Anatomy HOD Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-hod",
    "floor": 0,
    "lat": 18.001438,
    "lng": 79.590661,
    "label": "Anat HOD Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-anat-museum",
    "floor": 0,
    "lat": 18.0014344,
    "lng": 79.5904395,
    "label": "Anatomy Museum",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-museum",
    "floor": 0,
    "lat": 18.0014605,
    "lng": 79.5904425,
    "label": "Anatomy Museum Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-anat-entry",
    "floor": 0,
    "lat": 18.0014194,
    "lng": 79.59054,
    "label": "Anatomy Wing Entry",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-entry",
    "floor": 0,
    "lat": 18.001441,
    "lng": 79.5905424,
    "label": "Entry Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-anat-profs",
    "floor": 0,
    "lat": 18.001396,
    "lng": 79.590804,
    "label": "Anatomy Professors Cabins",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-profs",
    "floor": 0,
    "lat": 18.001422,
    "lng": 79.590805,
    "label": "Anat Profs Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-ladies-west",
    "floor": 0,
    "lat": 18.001389,
    "lng": 79.59088,
    "label": "Ladies Toilet (West Wing)",
    "kind": "room"
  },
  {
    "id": "mb-g-door-ladies-west",
    "floor": 0,
    "lat": 18.001413,
    "lng": 79.590883,
    "label": "Ladies WC Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-sargent",
    "floor": 0,
    "lat": 18.001356,
    "lng": 79.590934,
    "label": "Sargent Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-sargent",
    "floor": 0,
    "lat": 18.001386,
    "lng": 79.590933,
    "label": "Sargent Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-principal",
    "floor": 0,
    "lat": 18.001292,
    "lng": 79.59102,
    "label": "Principal Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-principal",
    "floor": 0,
    "lat": 18.001323,
    "lng": 79.591021,
    "label": "Principal Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-inward",
    "floor": 0,
    "lat": 18.001268,
    "lng": 79.591065,
    "label": "Inward Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-inward",
    "floor": 0,
    "lat": 18.00126,
    "lng": 79.59109,
    "label": "Inward Office Door",
    "kind": "door"
  },
  {
    "id": "mb-g-stair-central",
    "floor": 0,
    "lat": 18.0012975,
    "lng": 79.5911708,
    "label": "Central Curved Stairs (Ground Floor)",
    "kind": "stair"
  },
  {
    "id": "mb-g-room-anat-office",
    "floor": 0,
    "lat": 18.0015722,
    "lng": 79.5904816,
    "label": "Anatomy Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-anat-office",
    "floor": 0,
    "lat": 18.0015702,
    "lng": 79.5905009,
    "label": "Anat Office Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-demo-room",
    "floor": 0,
    "lat": 18.0015315,
    "lng": 79.5907761,
    "label": "Demonstration Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-demo-room",
    "floor": 0,
    "lat": 18.0015291,
    "lng": 79.5907943,
    "label": "Demo Room Door",
    "kind": "door"
  },
  {
    "id": "mb-g-stair-anat",
    "floor": 0,
    "lat": 18.0016286,
    "lng": 79.5906664,
    "label": "Anatomy Mid-Stairs (Ground Floor)",
    "kind": "stair"
  },
  {
    "id": "mb-g-room-academic",
    "floor": 0,
    "lat": 18.001414,
    "lng": 79.591102,
    "label": "Academic Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-academic",
    "floor": 0,
    "lat": 18.001417,
    "lng": 79.591059,
    "label": "Academic West Door",
    "kind": "door"
  },
  {
    "id": "mb-g-door-academic-2",
    "floor": 0,
    "lat": 18.001353,
    "lng": 79.591082,
    "label": "Academic South Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-admin",
    "floor": 0,
    "lat": 18.001338,
    "lng": 79.5912739,
    "label": "Administration Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-admin",
    "floor": 0,
    "lat": 18.0013551,
    "lng": 79.5913063,
    "label": "Admin Office Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-ac-conf",
    "floor": 0,
    "lat": 18.0017574,
    "lng": 79.5911464,
    "label": "AC Conference Hall",
    "kind": "room"
  },
  {
    "id": "mb-g-door-ac-conf",
    "floor": 0,
    "lat": 18.0016889,
    "lng": 79.5911322,
    "label": "AC Conf Hall Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-vrdl",
    "floor": 0,
    "lat": 18.0015464,
    "lng": 79.591526,
    "label": "VRDL (Viral Research & Diagnostic Lab)",
    "kind": "room"
  },
  {
    "id": "mb-g-door-vrdl",
    "floor": 0,
    "lat": 18.001486,
    "lng": 79.5914566,
    "label": "VRDL Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-student-store",
    "floor": 0,
    "lat": 18.001772,
    "lng": 79.591335,
    "label": "Student Store",
    "kind": "room"
  },
  {
    "id": "mb-g-door-student-store",
    "floor": 0,
    "lat": 18.001818,
    "lng": 79.591287,
    "label": "Student Store Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-reading-room",
    "floor": 0,
    "lat": 18.001708,
    "lng": 79.591445,
    "label": "Reading Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-reading-room",
    "floor": 0,
    "lat": 18.001684,
    "lng": 79.591511,
    "label": "Reading Room Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-gents-east",
    "floor": 0,
    "lat": 18.0013299,
    "lng": 79.5915343,
    "label": "Gents Toilet (East Wing)",
    "kind": "room"
  },
  {
    "id": "mb-g-door-gents-east",
    "floor": 0,
    "lat": 18.0013146,
    "lng": 79.5915098,
    "label": "Gents WC (E) Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-biochem-hod",
    "floor": 0,
    "lat": 18.0012503,
    "lng": 79.5915884,
    "label": "Biochemistry HOD Office",
    "kind": "room"
  },
  {
    "id": "mb-g-door-biochem-hod",
    "floor": 0,
    "lat": 18.001235,
    "lng": 79.5915639,
    "label": "Biochem HOD Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-biochem-profs",
    "floor": 0,
    "lat": 18.0011651,
    "lng": 79.5916464,
    "label": "Biochem Professors Cabins",
    "kind": "room"
  },
  {
    "id": "mb-g-door-biochem-profs",
    "floor": 0,
    "lat": 18.0011498,
    "lng": 79.5916218,
    "label": "Biochem Profs Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-biochem-lab",
    "floor": 0,
    "lat": 18.0010665,
    "lng": 79.5917134,
    "label": "Biochemistry Lab",
    "kind": "room"
  },
  {
    "id": "mb-g-door-biochem-lab",
    "floor": 0,
    "lat": 18.0010347,
    "lng": 79.5917001,
    "label": "Biochem Lab Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-biochem-demo",
    "floor": 0,
    "lat": 18.0009623,
    "lng": 79.5917842,
    "label": "Biochemistry Demonstration Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-biochem-demo",
    "floor": 0,
    "lat": 18.000947,
    "lng": 79.5917597,
    "label": "Biochem Demo Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-biochem-ug",
    "floor": 0,
    "lat": 18.0008637,
    "lng": 79.5918512,
    "label": "Biochemistry UG Laboratory",
    "kind": "room"
  },
  {
    "id": "mb-g-door-biochem-ug",
    "floor": 0,
    "lat": 18.0008435,
    "lng": 79.5918301,
    "label": "Biochem UG Lab Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-admin-vp",
    "floor": 0,
    "lat": 18.00111,
    "lng": 79.5913112,
    "label": "Admin Vice Principal Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-admin-vp",
    "floor": 0,
    "lat": 18.0011242,
    "lng": 79.5913342,
    "label": "Admin VP Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-ladies-east",
    "floor": 0,
    "lat": 18.0010263,
    "lng": 79.5913674,
    "label": "Ladies Washroom (East Wing)",
    "kind": "room"
  },
  {
    "id": "mb-g-door-ladies-east",
    "floor": 0,
    "lat": 18.0010405,
    "lng": 79.5913904,
    "label": "Ladies WC (E) Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-hematology",
    "floor": 0,
    "lat": 18.0009159,
    "lng": 79.5914415,
    "label": "Hematology Lab",
    "kind": "room"
  },
  {
    "id": "mb-g-door-hematology",
    "floor": 0,
    "lat": 18.0009231,
    "lng": 79.5914692,
    "label": "Hematology Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-phys-entry",
    "floor": 0,
    "lat": 18.000818,
    "lng": 79.5915016,
    "label": "Physiology Wing Entry",
    "kind": "room"
  },
  {
    "id": "mb-g-door-phys-entry",
    "floor": 0,
    "lat": 18.0008297,
    "lng": 79.5915207,
    "label": "Entry Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-amphibian",
    "floor": 0,
    "lat": 18.000758,
    "lng": 79.5915475,
    "label": "Amphibian Lab",
    "kind": "room"
  },
  {
    "id": "mb-g-door-amphibian",
    "floor": 0,
    "lat": 18.0007722,
    "lng": 79.5915705,
    "label": "Amphibian Lab Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-phys-demo",
    "floor": 0,
    "lat": 18.00068,
    "lng": 79.5915998,
    "label": "Physiology Demonstration Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-phys-demo",
    "floor": 0,
    "lat": 18.0006942,
    "lng": 79.5916229,
    "label": "Phys Demo Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-se-stairs",
    "floor": 0,
    "lat": 18.0006045,
    "lng": 79.5916561,
    "label": "SE Corner Stairs",
    "kind": "room"
  },
  {
    "id": "mb-g-door-se-stairs",
    "floor": 0,
    "lat": 18.0006211,
    "lng": 79.5916832,
    "label": "Stairs Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-phys-hall",
    "floor": 0,
    "lat": 18.0006593,
    "lng": 79.5918053,
    "label": "Physiology Lecture Hall",
    "kind": "room"
  },
  {
    "id": "mb-g-door-phys-hall",
    "floor": 0,
    "lat": 18.0006716,
    "lng": 79.5917346,
    "label": "Phys Lec Hall Door",
    "kind": "door"
  },
  {
    "id": "mb-g-room-biochem-pg",
    "floor": 0,
    "lat": 18.0011174,
    "lng": 79.5914955,
    "label": "Biochem PG's Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-biochem-pg",
    "floor": 0,
    "lat": 18.0011316,
    "lng": 79.5914863,
    "label": "Biochem PGs Door",
    "kind": "door"
  },
  {
    "id": "mb-g-stair-east",
    "floor": 0,
    "lat": 18.0010804,
    "lng": 79.5916317,
    "label": "East Wing Mid-Stairs (Ground Floor)",
    "kind": "stair"
  },
  {
    "id": "mb-g-room-phys-profs",
    "floor": 0,
    "lat": 18.0009049,
    "lng": 79.5916481,
    "label": "Physio Professors Room",
    "kind": "room"
  },
  {
    "id": "mb-g-door-phys-profs",
    "floor": 0,
    "lat": 18.0009052,
    "lng": 79.5916142,
    "label": "Phys Profs Door",
    "kind": "door"
  },
  {
    "id": "mb-g-door-phys-profs-2",
    "floor": 0,
    "lat": 18.0009344,
    "lng": 79.5916623,
    "label": "Phys Profs Door",
    "kind": "door"
  }
];

export const MAIN_BLDG_NAV_EDGES: IndoorNavEdge[] = [
  {
    "from": "mb-g-ent-west",
    "to": "mb-g-cw-cap-s",
    "distanceMeters": 8.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-s",
    "to": "mb-g-cw-cap-m",
    "distanceMeters": 11.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-m",
    "to": "mb-g-cw-cap-n",
    "distanceMeters": 12.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-n",
    "to": "mb-g-cw-h2n-1",
    "distanceMeters": 12.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2n-1",
    "to": "mb-g-cw-h2h1-n",
    "distanceMeters": 17.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-s",
    "to": "mb-g-cw-h2s-m",
    "distanceMeters": 13.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2s-m",
    "to": "mb-g-cw-h2h1-s",
    "distanceMeters": 16.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2h1-n",
    "to": "mb-g-cw-h2h1-m",
    "distanceMeters": 12.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2h1-m",
    "to": "mb-g-cw-h2h1-s",
    "distanceMeters": 13.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-ent-anat",
    "to": "mb-g-cw-h2h1-s",
    "distanceMeters": 5.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2h1-n",
    "to": "mb-g-cw-h1n-m",
    "distanceMeters": 13.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1n-m",
    "to": "mb-g-cw-h1h3-n",
    "distanceMeters": 15.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2h1-s",
    "to": "mb-g-cw-h1s-m",
    "distanceMeters": 13.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1s-m",
    "to": "mb-g-cw-h1h3-s",
    "distanceMeters": 15.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-n",
    "to": "mb-g-cw-h1h3-m",
    "distanceMeters": 14.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-m",
    "to": "mb-g-cw-h1h3-s",
    "distanceMeters": 11.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-n",
    "to": "mb-g-cw-h3n-m",
    "distanceMeters": 13.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3n-m",
    "to": "mb-g-cw-h3e-n",
    "distanceMeters": 16.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-s",
    "to": "mb-g-cw-h3s-m",
    "distanceMeters": 13.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3s-m",
    "to": "mb-g-cw-h3e-s",
    "distanceMeters": 13.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3e-n",
    "to": "mb-g-cw-h3e-m",
    "distanceMeters": 22.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3e-m",
    "to": "mb-g-cw-h3e-s",
    "distanceMeters": 7.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-ent-main",
    "to": "mb-g-cc-foyer",
    "distanceMeters": 6.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-foyer",
    "to": "mb-g-cc-foyer-w",
    "distanceMeters": 6.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-foyer-w",
    "to": "mb-g-cw-h3e-s",
    "distanceMeters": 9.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3e-n",
    "to": "mb-g-cc-h4w",
    "distanceMeters": 10.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4w",
    "to": "mb-g-cc-h4nw",
    "distanceMeters": 17.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4nw",
    "to": "mb-g-ent-skill2",
    "distanceMeters": 5.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4ne",
    "to": "mb-g-ent-skill",
    "distanceMeters": 5.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-foyer",
    "to": "mb-g-cc-h8e",
    "distanceMeters": 15.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h8e",
    "to": "mb-g-cse-nw",
    "distanceMeters": 18.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-nw",
    "to": "mb-g-cc-h4e",
    "distanceMeters": 10.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4e",
    "to": "mb-g-cc-h4em",
    "distanceMeters": 9.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4em",
    "to": "mb-g-cc-h4ne",
    "distanceMeters": 9.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h8e",
    "to": "mb-g-cse-h5s1",
    "distanceMeters": 8.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-nw",
    "to": "mb-g-cse-h5ne1",
    "distanceMeters": 10.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5ne1",
    "to": "mb-g-cse-h5ne2",
    "distanceMeters": 9.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5ne2",
    "to": "mb-g-cse-h5ne3",
    "distanceMeters": 8.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5ne3",
    "to": "mb-g-cse-h5h6",
    "distanceMeters": 6.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h8e",
    "to": "mb-g-cse-h5s1",
    "distanceMeters": 8.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5s1",
    "to": "mb-g-cse-h5sw",
    "distanceMeters": 11.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5sw",
    "to": "mb-g-cse-h5h6w",
    "distanceMeters": 11.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5h6",
    "to": "mb-g-cse-h5h6m",
    "distanceMeters": 14.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5h6m",
    "to": "mb-g-cse-h5h6w",
    "distanceMeters": 13.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5h6",
    "to": "mb-g-cse-h6ne1",
    "distanceMeters": 8.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6ne1",
    "to": "mb-g-cse-h6ne2",
    "distanceMeters": 12.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6ne2",
    "to": "mb-g-cse-h6h7e",
    "distanceMeters": 6.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5h6w",
    "to": "mb-g-cse-h6sw",
    "distanceMeters": 14.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6sw",
    "to": "mb-g-cse-h6h7w",
    "distanceMeters": 14.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-ent-phys",
    "to": "mb-g-cse-h6h7w",
    "distanceMeters": 6.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6h7e",
    "to": "mb-g-cse-h6h7m",
    "distanceMeters": 14.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6h7m",
    "to": "mb-g-cse-h6h7w",
    "distanceMeters": 11.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6h7e",
    "to": "mb-g-cse-h7ne",
    "distanceMeters": 11.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7ne",
    "to": "mb-g-cse-h7e",
    "distanceMeters": 10.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7e",
    "to": "mb-g-cse-h7se",
    "distanceMeters": 17.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7se",
    "to": "mb-g-cse-h7s",
    "distanceMeters": 7.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7s",
    "to": "mb-g-cse-h7sw",
    "distanceMeters": 11.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7sw",
    "to": "mb-g-cse-h6h7w",
    "distanceMeters": 10.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-s",
    "to": "mb-g-door-west-exit",
    "distanceMeters": 4.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-west-exit",
    "to": "mb-g-room-west-exit",
    "distanceMeters": 3.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-s",
    "to": "mb-g-door-anat-hall",
    "distanceMeters": 2.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-hall",
    "to": "mb-g-room-anat-hall",
    "distanceMeters": 11.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-m",
    "to": "mb-g-door-anat-hall-2",
    "distanceMeters": 10.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-hall-2",
    "to": "mb-g-room-anat-hall",
    "distanceMeters": 10.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-cap-n",
    "to": "mb-g-door-embalming",
    "distanceMeters": 5.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-embalming",
    "to": "mb-g-room-embalming",
    "distanceMeters": 3.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-dissection",
    "to": "mb-g-room-dissection",
    "distanceMeters": 3.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-histology",
    "to": "mb-g-room-histology",
    "distanceMeters": 3.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-gents-west",
    "to": "mb-g-room-gents-west",
    "distanceMeters": 3.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3n-m",
    "to": "mb-g-door-security",
    "distanceMeters": 1.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-security",
    "to": "mb-g-room-security",
    "distanceMeters": 3.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2s-m",
    "to": "mb-g-door-anat-demo",
    "distanceMeters": 8.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-demo",
    "to": "mb-g-room-anat-demo",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-hod",
    "to": "mb-g-room-anat-hod",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2h1-s",
    "to": "mb-g-door-anat-entry",
    "distanceMeters": 2.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-entry",
    "to": "mb-g-room-anat-entry",
    "distanceMeters": 2.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-profs",
    "to": "mb-g-room-anat-profs",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-ladies-west",
    "to": "mb-g-room-ladies-west",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3s-m",
    "to": "mb-g-door-sargent",
    "distanceMeters": 1.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-sargent",
    "to": "mb-g-room-sargent",
    "distanceMeters": 3.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3e-s",
    "to": "mb-g-door-principal",
    "distanceMeters": 4.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-principal",
    "to": "mb-g-room-principal",
    "distanceMeters": 3.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-inward",
    "to": "mb-g-room-inward",
    "distanceMeters": 2.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-foyer",
    "to": "mb-g-stair-central",
    "distanceMeters": 5.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2h1-m",
    "to": "mb-g-door-anat-office",
    "distanceMeters": 3.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-office",
    "to": "mb-g-room-anat-office",
    "distanceMeters": 2.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-m",
    "to": "mb-g-door-demo-room",
    "distanceMeters": 1.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-demo-room",
    "to": "mb-g-room-demo-room",
    "distanceMeters": 1.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1n-m",
    "to": "mb-g-stair-anat",
    "distanceMeters": 5.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3e-m",
    "to": "mb-g-door-academic",
    "distanceMeters": 4.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-academic",
    "to": "mb-g-room-academic",
    "distanceMeters": 3.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h8e",
    "to": "mb-g-door-admin",
    "distanceMeters": 7.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-admin",
    "to": "mb-g-room-admin",
    "distanceMeters": 3.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4w",
    "to": "mb-g-door-ac-conf",
    "distanceMeters": 3.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-ac-conf",
    "to": "mb-g-room-ac-conf",
    "distanceMeters": 7.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4e",
    "to": "mb-g-door-vrdl",
    "distanceMeters": 3.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-vrdl",
    "to": "mb-g-room-vrdl",
    "distanceMeters": 9.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-student-store",
    "to": "mb-g-room-student-store",
    "distanceMeters": 7.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-reading-room",
    "to": "mb-g-room-reading-room",
    "distanceMeters": 7.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-nw",
    "to": "mb-g-door-gents-east",
    "distanceMeters": 15.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-gents-east",
    "to": "mb-g-room-gents-east",
    "distanceMeters": 3.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5ne1",
    "to": "mb-g-door-biochem-hod",
    "distanceMeters": 16.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-biochem-hod",
    "to": "mb-g-room-biochem-hod",
    "distanceMeters": 3.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5ne2",
    "to": "mb-g-door-biochem-profs",
    "distanceMeters": 17.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-biochem-profs",
    "to": "mb-g-room-biochem-profs",
    "distanceMeters": 3.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6ne1",
    "to": "mb-g-door-biochem-lab",
    "distanceMeters": 9.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-biochem-lab",
    "to": "mb-g-room-biochem-lab",
    "distanceMeters": 3.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6ne2",
    "to": "mb-g-door-biochem-demo",
    "distanceMeters": 9.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-biochem-demo",
    "to": "mb-g-room-biochem-demo",
    "distanceMeters": 3.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7ne",
    "to": "mb-g-door-biochem-ug",
    "distanceMeters": 5.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-biochem-ug",
    "to": "mb-g-room-biochem-ug",
    "distanceMeters": 3.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5s1",
    "to": "mb-g-door-admin-vp",
    "distanceMeters": 12.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-admin-vp",
    "to": "mb-g-room-admin-vp",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5sw",
    "to": "mb-g-door-ladies-east",
    "distanceMeters": 12.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-ladies-east",
    "to": "mb-g-room-ladies-east",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6sw",
    "to": "mb-g-door-hematology",
    "distanceMeters": 2.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-hematology",
    "to": "mb-g-room-hematology",
    "distanceMeters": 3.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6h7w",
    "to": "mb-g-door-phys-entry",
    "distanceMeters": 2.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-phys-entry",
    "to": "mb-g-room-phys-entry",
    "distanceMeters": 2.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7sw",
    "to": "mb-g-door-amphibian",
    "distanceMeters": 2.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-amphibian",
    "to": "mb-g-room-amphibian",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7sw",
    "to": "mb-g-door-phys-demo",
    "distanceMeters": 8.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-phys-demo",
    "to": "mb-g-room-phys-demo",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7s",
    "to": "mb-g-door-se-stairs",
    "distanceMeters": 6.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-se-stairs",
    "to": "mb-g-room-se-stairs",
    "distanceMeters": 3.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h7e",
    "to": "mb-g-door-phys-hall",
    "distanceMeters": 18.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-phys-hall",
    "to": "mb-g-room-phys-hall",
    "distanceMeters": 7.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h5h6m",
    "to": "mb-g-door-biochem-pg",
    "distanceMeters": 1.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-biochem-pg",
    "to": "mb-g-room-biochem-pg",
    "distanceMeters": 1.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6ne1",
    "to": "mb-g-stair-east",
    "distanceMeters": 4.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6h7m",
    "to": "mb-g-door-phys-profs",
    "distanceMeters": 1.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-phys-profs",
    "to": "mb-g-room-phys-profs",
    "distanceMeters": 3.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cse-h6h7m",
    "to": "mb-g-door-phys-profs-2",
    "distanceMeters": 5.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-phys-profs-2",
    "to": "mb-g-room-phys-profs",
    "distanceMeters": 3.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4nw",
    "to": "mb-g-door-student-store",
    "distanceMeters": 4.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-h4ne",
    "to": "mb-g-door-reading-room",
    "distanceMeters": 2.5,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-foyer-w",
    "to": "mb-g-door-inward",
    "distanceMeters": 2.8,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1n-m",
    "to": "mb-g-door-dissection",
    "distanceMeters": 9.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-n",
    "to": "mb-g-door-histology",
    "distanceMeters": 1.6,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3n-m",
    "to": "mb-g-door-gents-west",
    "distanceMeters": 4.2,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3n-m",
    "to": "mb-g-door-sweepers",
    "distanceMeters": 2.0,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-sweepers",
    "to": "mb-g-room-sweepers",
    "distanceMeters": 3.1,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h2s-m",
    "to": "mb-g-door-anat-museum",
    "distanceMeters": 7.4,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-anat-museum",
    "to": "mb-g-room-anat-museum",
    "distanceMeters": 2.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1s-m",
    "to": "mb-g-door-anat-hod",
    "distanceMeters": 0.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h1h3-s",
    "to": "mb-g-door-anat-profs",
    "distanceMeters": 1.3,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3s-m",
    "to": "mb-g-door-ladies-west",
    "distanceMeters": 4.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cw-h3e-s",
    "to": "mb-g-door-academic-2",
    "distanceMeters": 3.9,
    "kind": "walk"
  },
  {
    "from": "mb-g-cc-foyer-w",
    "to": "mb-g-door-academic-2",
    "distanceMeters": 7.7,
    "kind": "walk"
  },
  {
    "from": "mb-g-door-academic-2",
    "to": "mb-g-room-academic",
    "distanceMeters": 7.1,
    "kind": "walk"
  }
];

export const MAIN_BLDG_ROOM_POIS: IndoorRoomPoi[] = [
  {
    "id": "poi-mb-west-exit",
    "buildingId": "kmc-main-bldg",
    "name": "West Exit (Anatomy)",
    "shortLabel": "Exit",
    "floor": 0,
    "kind": "entrance",
    "lat": 18.0014602,
    "lng": 79.5901937,
    "nodeId": "mb-g-room-west-exit",
    "isDestination": true,
    "signageCue": "SW Vestibule opening West to Campus Path beside Anatomy Lecture Hall",
    "footprintPolygon": [
      [
        79.5901654,
        18.0014403
      ],
      [
        79.5901708,
        18.0014858
      ],
      [
        79.5902221,
        18.0014801
      ],
      [
        79.5902166,
        18.0014347
      ],
      [
        79.5901654,
        18.0014403
      ]
    ],
    "fillColor": "#235943"
  },
  {
    "id": "poi-mb-anat-hall",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Lecture Hall",
    "shortLabel": "Anat Lec Hall",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0016017,
    "lng": 79.5902117,
    "nodeId": "mb-g-room-anat-hall",
    "isDestination": true,
    "signageCue": "Far-West Anatomy Lecture Hall (SE vestibule door & NW corridor door)",
    "footprintPolygon": [
      [
        79.5901718,
        18.0014933
      ],
      [
        79.5901985,
        18.0017159
      ],
      [
        79.5902516,
        18.00171
      ],
      [
        79.5902249,
        18.0014875
      ],
      [
        79.5901718,
        18.0014933
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-embalming",
    "buildingId": "kmc-main-bldg",
    "name": "Embalming Room",
    "shortLabel": "Embalming",
    "floor": 0,
    "kind": "lab",
    "lat": 18.0017527,
    "lng": 79.5902298,
    "nodeId": "mb-g-room-embalming",
    "isDestination": true,
    "signageCue": "Far-NW Corner Bay beside Anatomy Lecture Hall (exterior door TBD)",
    "footprintPolygon": [
      [
        79.5901994,
        18.0017234
      ],
      [
        79.5902071,
        18.0017878
      ],
      [
        79.5902602,
        18.0017819
      ],
      [
        79.5902525,
        18.0017176
      ],
      [
        79.5901994,
        18.0017234
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-dissection",
    "buildingId": "kmc-main-bldg",
    "name": "Dissection Hall",
    "shortLabel": "Dissection Hall",
    "floor": 0,
    "kind": "hall",
    "lat": 18.001737,
    "lng": 79.590468,
    "nodeId": "mb-g-room-dissection",
    "isDestination": true,
    "signageCue": "North Anatomy Wing spanning east across expanded Dissection Hall (south corridor door)",
    "footprintPolygon": [
      [
        79.59027,
        18.001783
      ],
      [
        79.590671,
        18.001742
      ],
      [
        79.590665,
        18.001691
      ],
      [
        79.590265,
        18.001731
      ],
      [
        79.59027,
        18.001783
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-histology",
    "buildingId": "kmc-main-bldg",
    "name": "Histology Lab",
    "shortLabel": "Histology Lab",
    "floor": 0,
    "kind": "lab",
    "lat": 18.001706,
    "lng": 79.590777,
    "nodeId": "mb-g-room-histology",
    "isDestination": true,
    "signageCue": "North Corridor east of Dissection Hall (merged West Wing bay)",
    "footprintPolygon": [
      [
        79.590677,
        18.001742
      ],
      [
        79.590882,
        18.001721
      ],
      [
        79.590877,
        18.001669
      ],
      [
        79.590671,
        18.00169
      ],
      [
        79.590677,
        18.001742
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-gents-west",
    "buildingId": "kmc-main-bldg",
    "name": "Gents Toilet (West Wing)",
    "shortLabel": "Gents WC",
    "floor": 0,
    "kind": "washroom",
    "lat": 18.001692,
    "lng": 79.59091,
    "nodeId": "mb-g-room-gents-west",
    "isDestination": true,
    "signageCue": "North Corridor immediately east of Histology Lab (beside Sweepers Room)",
    "footprintPolygon": [
      [
        79.590888,
        18.00172
      ],
      [
        79.590937,
        18.001715
      ],
      [
        79.590931,
        18.001663
      ],
      [
        79.590883,
        18.001669
      ],
      [
        79.590888,
        18.00172
      ]
    ],
    "fillColor": "#354852"
  },
  {
    "id": "poi-mb-sweepers",
    "buildingId": "kmc-main-bldg",
    "name": "Sweepers Room",
    "shortLabel": "Sweepers Room",
    "floor": 0,
    "kind": "office",
    "lat": 18.001686,
    "lng": 79.590963,
    "nodeId": "mb-g-room-sweepers",
    "isDestination": true,
    "signageCue": "North Corridor between Gents Toilet and Security Room",
    "footprintPolygon": [
      [
        79.590941,
        18.001715
      ],
      [
        79.59099,
        18.00171
      ],
      [
        79.590985,
        18.001658
      ],
      [
        79.590936,
        18.001663
      ],
      [
        79.590941,
        18.001715
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-security",
    "buildingId": "kmc-main-bldg",
    "name": "Security Room",
    "shortLabel": "Security",
    "floor": 0,
    "kind": "office",
    "lat": 18.001683,
    "lng": 79.591025,
    "nodeId": "mb-g-room-security",
    "isDestination": true,
    "signageCue": "NE Corner Bay of North Corridor beside West Gallery & AC Conference Hall",
    "footprintPolygon": [
      [
        79.590996,
        18.00171
      ],
      [
        79.59101,
        18.001709
      ],
      [
        79.591056,
        18.001681
      ],
      [
        79.591062,
        18.001668
      ],
      [
        79.590991,
        18.00166
      ],
      [
        79.590996,
        18.00171
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-anat-demo",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Demo Room",
    "shortLabel": "Anat Demo",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0014494,
    "lng": 79.5902954,
    "nodeId": "mb-g-room-anat-demo",
    "isDestination": true,
    "signageCue": "South Anatomy Wing (north door; sealed SW wall to Exit vestibule)",
    "footprintPolygon": [
      [
        79.5902244,
        18.0014333
      ],
      [
        79.5903611,
        18.0014191
      ],
      [
        79.5903664,
        18.0014655
      ],
      [
        79.5902297,
        18.0014797
      ],
      [
        79.5902244,
        18.0014333
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-anat-hod",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy HOD Office",
    "shortLabel": "Anat HOD",
    "floor": 0,
    "kind": "office",
    "lat": 18.001412,
    "lng": 79.590658,
    "nodeId": "mb-g-room-anat-hod",
    "isDestination": true,
    "signageCue": "South Wing immediately east of Anatomy Wing Entry",
    "footprintPolygon": [
      [
        79.590569,
        18.001397
      ],
      [
        79.590741,
        18.00138
      ],
      [
        79.590747,
        18.001426
      ],
      [
        79.590574,
        18.001444
      ],
      [
        79.590569,
        18.001397
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-anat-museum",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Museum",
    "shortLabel": "Anat Museum",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0014344,
    "lng": 79.5904395,
    "nodeId": "mb-g-room-anat-museum",
    "isDestination": true,
    "signageCue": "South Anatomy Wing immediately west of Anatomy Wing Entry",
    "footprintPolygon": [
      [
        79.5903671,
        18.0014185
      ],
      [
        79.5905067,
        18.0014039
      ],
      [
        79.5905119,
        18.0014503
      ],
      [
        79.5903724,
        18.0014649
      ],
      [
        79.5903671,
        18.0014185
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-anat-entry",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Wing Entry",
    "shortLabel": "Entry",
    "floor": 0,
    "kind": "entrance",
    "lat": 18.0014194,
    "lng": 79.59054,
    "nodeId": "mb-g-room-anat-entry",
    "isDestination": true,
    "signageCue": "South Exterior Breach between HOD & Profs opening toward Central Roundabout North",
    "footprintPolygon": [
      [
        79.5905145,
        18.0014031
      ],
      [
        79.5905611,
        18.0013983
      ],
      [
        79.5905654,
        18.0014357
      ],
      [
        79.5905188,
        18.0014405
      ],
      [
        79.5905145,
        18.0014031
      ]
    ],
    "fillColor": "#235943"
  },
  {
    "id": "poi-mb-anat-profs",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Professors Cabins",
    "shortLabel": "Anat Profs",
    "floor": 0,
    "kind": "office",
    "lat": 18.001396,
    "lng": 79.590804,
    "nodeId": "mb-g-room-anat-profs",
    "isDestination": true,
    "signageCue": "South Wing east of Anatomy HOD Office beside Ladies Toilet",
    "footprintPolygon": [
      [
        79.590747,
        18.001379
      ],
      [
        79.590856,
        18.001368
      ],
      [
        79.590861,
        18.001414
      ],
      [
        79.590753,
        18.001425
      ],
      [
        79.590747,
        18.001379
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-ladies-west",
    "buildingId": "kmc-main-bldg",
    "name": "Ladies Toilet (West Wing)",
    "shortLabel": "Ladies WC",
    "floor": 0,
    "kind": "washroom",
    "lat": 18.001389,
    "lng": 79.59088,
    "nodeId": "mb-g-room-ladies-west",
    "isDestination": true,
    "signageCue": "South Wing flush between Anatomy Professors Cabins and Sargent Office",
    "footprintPolygon": [
      [
        79.59086,
        18.001367
      ],
      [
        79.590895,
        18.001364
      ],
      [
        79.5909,
        18.00141
      ],
      [
        79.590865,
        18.001414
      ],
      [
        79.59086,
        18.001367
      ]
    ],
    "fillColor": "#354852"
  },
  {
    "id": "poi-mb-sargent",
    "buildingId": "kmc-main-bldg",
    "name": "Sargent Office",
    "shortLabel": "Sargent",
    "floor": 0,
    "kind": "office",
    "lat": 18.001356,
    "lng": 79.590934,
    "nodeId": "mb-g-room-sargent",
    "isDestination": true,
    "signageCue": "South Corridor flush between Ladies Toilet and Principal Office",
    "footprintPolygon": [
      [
        79.590902,
        18.001348
      ],
      [
        79.590956,
        18.001313
      ],
      [
        79.590974,
        18.001354
      ],
      [
        79.590922,
        18.001392
      ],
      [
        79.590902,
        18.001348
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-principal",
    "buildingId": "kmc-main-bldg",
    "name": "Principal Office",
    "shortLabel": "Principal",
    "floor": 0,
    "kind": "office",
    "lat": 18.001292,
    "lng": 79.59102,
    "nodeId": "mb-g-room-principal",
    "isDestination": true,
    "signageCue": "Front Heritage Office opening North-West into West Corridor toward Academic Office & Skill Center",
    "footprintPolygon": [
      [
        79.590957,
        18.001311
      ],
      [
        79.591011,
        18.001281
      ],
      [
        79.590997,
        18.001261
      ],
      [
        79.59108,
        18.001209
      ],
      [
        79.591093,
        18.001235
      ],
      [
        79.591078,
        18.001246
      ],
      [
        79.591032,
        18.001275
      ],
      [
        79.591049,
        18.001301
      ],
      [
        79.590975,
        18.001354
      ],
      [
        79.590957,
        18.001311
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-main-entry",
    "buildingId": "kmc-main-bldg",
    "name": "Main Entrance",
    "shortLabel": "Main Entry",
    "floor": 0,
    "kind": "entrance",
    "lat": 18.001202,
    "lng": 79.591109,
    "nodeId": "mb-g-ent-main",
    "isDestination": true,
    "signageCue": "Main Heritage Front Portico Entrance aligned to Curved Main Stairs",
    "footprintPolygon": [
      [
        79.591089,
        18.001222
      ],
      [
        79.591134,
        18.001195
      ],
      [
        79.591122,
        18.001177
      ],
      [
        79.591077,
        18.001204
      ],
      [
        79.591089,
        18.001222
      ]
    ],
    "fillColor": "#235943"
  },
  {
    "id": "poi-mb-inward",
    "buildingId": "kmc-main-bldg",
    "name": "Inward Office",
    "shortLabel": "Inward Office",
    "floor": 0,
    "kind": "office",
    "lat": 18.001268,
    "lng": 79.591065,
    "nodeId": "mb-g-room-inward",
    "isDestination": true,
    "signageCue": "Front Foyer Desk immediately beside Main Entrance facing Stairs",
    "footprintPolygon": [
      [
        79.591034,
        18.001275
      ],
      [
        79.591077,
        18.001248
      ],
      [
        79.591092,
        18.001272
      ],
      [
        79.59105,
        18.001299
      ],
      [
        79.591034,
        18.001275
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-central-stairs",
    "buildingId": "kmc-main-bldg",
    "name": "Central Main Stairs",
    "shortLabel": "Stairs",
    "floor": 0,
    "kind": "stair",
    "lat": 18.0012975,
    "lng": 79.5911708,
    "nodeId": "mb-g-stair-central",
    "isDestination": false,
    "signageCue": "Curved double staircase inside central H8 foyer (Ground Floor)",
    "footprintPolygon": [
      [
        79.5911424,
        18.0013138
      ],
      [
        79.5911972,
        18.0013138
      ],
      [
        79.5911972,
        18.0012812
      ],
      [
        79.5911424,
        18.0012812
      ],
      [
        79.5911424,
        18.0013138
      ]
    ],
    "fillColor": "#634824"
  },
  {
    "id": "poi-mb-anat-office",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Office",
    "shortLabel": "Anat Office",
    "floor": 0,
    "kind": "office",
    "lat": 18.0015722,
    "lng": 79.5904816,
    "nodeId": "mb-g-room-anat-office",
    "isDestination": true,
    "signageCue": "Enclosed room on East wall of Courtyard H2 (door opens east)",
    "footprintPolygon": [
      [
        79.5904596,
        18.0015229
      ],
      [
        79.5904712,
        18.001625
      ],
      [
        79.5905037,
        18.0016216
      ],
      [
        79.5904921,
        18.0015195
      ],
      [
        79.5904596,
        18.0015229
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-demo-room",
    "buildingId": "kmc-main-bldg",
    "name": "Demonstration Room",
    "shortLabel": "Demo Room",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0015315,
    "lng": 79.5907761,
    "nodeId": "mb-g-room-demo-room",
    "isDestination": true,
    "signageCue": "Enclosed Demonstration Room on East wall of Courtyard H1 (door opens east)",
    "footprintPolygon": [
      [
        79.5907529,
        18.0014781
      ],
      [
        79.5907688,
        18.0015889
      ],
      [
        79.5907993,
        18.0015849
      ],
      [
        79.5907834,
        18.0014741
      ],
      [
        79.5907529,
        18.0014781
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-anat-stairs",
    "buildingId": "kmc-main-bldg",
    "name": "Anatomy Wing Stairs",
    "shortLabel": "Stairs",
    "floor": 0,
    "kind": "stair",
    "lat": 18.0016286,
    "lng": 79.5906664,
    "nodeId": "mb-g-stair-anat",
    "isDestination": false,
    "signageCue": "Stairwell inside top-left indent of H1 Courtyard (Ground Floor)",
    "footprintPolygon": [
      [
        79.5906322,
        18.0016448
      ],
      [
        79.5907059,
        18.0016376
      ],
      [
        79.5907024,
        18.0016052
      ],
      [
        79.5906288,
        18.0016124
      ],
      [
        79.5906322,
        18.0016448
      ]
    ],
    "fillColor": "#634824"
  },
  {
    "id": "poi-mb-academic",
    "buildingId": "kmc-main-bldg",
    "name": "Academic Office",
    "shortLabel": "Academic",
    "floor": 0,
    "kind": "office",
    "lat": 18.001414,
    "lng": 79.591102,
    "nodeId": "mb-g-room-academic",
    "isDestination": true,
    "signageCue": "Rectangular West Central Bridge beside H8 with dual doors into West Gallery & Main Foyer neck",
    "footprintPolygon": [
      [
        79.59105,
        18.001354
      ],
      [
        79.591112,
        18.001352
      ],
      [
        79.591178,
        18.001474
      ],
      [
        79.591068,
        18.001476
      ],
      [
        79.59105,
        18.001354
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-admin",
    "buildingId": "kmc-main-bldg",
    "name": "Administration Office",
    "shortLabel": "Admin Office",
    "floor": 0,
    "kind": "office",
    "lat": 18.001338,
    "lng": 79.5912739,
    "nodeId": "mb-g-room-admin",
    "isDestination": true,
    "signageCue": "East Central Bridge beside H8 (door opening into East Corridor)",
    "footprintPolygon": [
      [
        79.5912319,
        18.0013011
      ],
      [
        79.5912912,
        18.00139
      ],
      [
        79.5913159,
        18.0013748
      ],
      [
        79.5912566,
        18.001286
      ],
      [
        79.5912319,
        18.0013011
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-ac-conf",
    "buildingId": "kmc-main-bldg",
    "name": "AC Conference Hall",
    "shortLabel": "AC Conf Hall",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0017574,
    "lng": 79.5911464,
    "nodeId": "mb-g-room-ac-conf",
    "isDestination": true,
    "signageCue": "Left North Portico Wing (door at bottom-east SE corner into West Corridor)",
    "footprintPolygon": [
      [
        79.5910775,
        18.0016956
      ],
      [
        79.5911758,
        18.0018433
      ],
      [
        79.5912153,
        18.0018192
      ],
      [
        79.591117,
        18.0016715
      ],
      [
        79.5910775,
        18.0016956
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-vrdl",
    "buildingId": "kmc-main-bldg",
    "name": "VRDL (Viral Research & Diagnostic Lab)",
    "shortLabel": "VRDL",
    "floor": 0,
    "kind": "lab",
    "lat": 18.0015464,
    "lng": 79.591526,
    "nodeId": "mb-g-room-vrdl",
    "isDestination": true,
    "signageCue": "Right North Portico Wing (door at bottom-west SW corner opening to widened VRDL Corridor)",
    "footprintPolygon": [
      [
        79.5914818,
        18.0014417
      ],
      [
        79.5916065,
        18.001629
      ],
      [
        79.5915701,
        18.0016512
      ],
      [
        79.5914454,
        18.0014638
      ],
      [
        79.5914818,
        18.0014417
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-student-store",
    "buildingId": "kmc-main-bldg",
    "name": "Student Store",
    "shortLabel": "Student Store",
    "floor": 0,
    "kind": "office",
    "lat": 18.001772,
    "lng": 79.591335,
    "nodeId": "mb-g-room-student-store",
    "isDestination": true,
    "signageCue": "North Portico West Gallery Store behind Courtyard H4",
    "footprintPolygon": [
      [
        79.5913084,
        18.001849
      ],
      [
        79.591418,
        18.001788
      ],
      [
        79.591364,
        18.001696
      ],
      [
        79.591253,
        18.00176
      ],
      [
        79.5913084,
        18.001849
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-reading-room",
    "buildingId": "kmc-main-bldg",
    "name": "Reading Room",
    "shortLabel": "Reading Room",
    "floor": 0,
    "kind": "hall",
    "lat": 18.001708,
    "lng": 79.591445,
    "nodeId": "mb-g-room-reading-room",
    "isDestination": true,
    "signageCue": "North Portico East Gallery Reading Room behind Courtyard H4",
    "footprintPolygon": [
      [
        79.59142,
        18.001786
      ],
      [
        79.59153,
        18.001721
      ],
      [
        79.591479,
        18.00163
      ],
      [
        79.591367,
        18.001695
      ],
      [
        79.59142,
        18.001786
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-way-skill-nw",
    "buildingId": "kmc-main-bldg",
    "name": "Way to Skill Center (NW Exit)",
    "shortLabel": "To Skill Ctr (NW)",
    "floor": 0,
    "kind": "entrance",
    "lat": 18.0018512,
    "lng": 79.5912859,
    "nodeId": "mb-g-ent-skill2",
    "isDestination": true,
    "signageCue": "NW Portico Exit at AC Conference Hall Corridor -> Garden Path to Skill Center",
    "footprintPolygon": [
      [
        79.5912802,
        18.0018708
      ],
      [
        79.5913058,
        18.0018554
      ],
      [
        79.5912917,
        18.0018339
      ],
      [
        79.5912661,
        18.0018493
      ],
      [
        79.5912802,
        18.0018708
      ]
    ],
    "fillColor": "#235943"
  },
  {
    "id": "poi-mb-way-skill",
    "buildingId": "kmc-main-bldg",
    "name": "Way to Skill Center (NE Exit)",
    "shortLabel": "To Skill Center",
    "floor": 0,
    "kind": "entrance",
    "lat": 18.0017,
    "lng": 79.5915371,
    "nodeId": "mb-g-ent-skill",
    "isDestination": true,
    "signageCue": "NE Portico Exit at VRDL Corridor -> Main Block North Garden to Skill Center",
    "footprintPolygon": [
      [
        79.5915257,
        18.001723
      ],
      [
        79.5915553,
        18.0017052
      ],
      [
        79.5915412,
        18.0016838
      ],
      [
        79.5915116,
        18.0017016
      ],
      [
        79.5915257,
        18.001723
      ]
    ],
    "fillColor": "#235943"
  },
  {
    "id": "poi-mb-gents-east",
    "buildingId": "kmc-main-bldg",
    "name": "Gents Toilet (East Wing)",
    "shortLabel": "Gents WC (E)",
    "floor": 0,
    "kind": "washroom",
    "lat": 18.0013299,
    "lng": 79.5915343,
    "nodeId": "mb-g-room-gents-east",
    "isDestination": true,
    "signageCue": "Upper NE Strip immediately past VRDL junction",
    "footprintPolygon": [
      [
        79.5915322,
        18.0013791
      ],
      [
        79.5915804,
        18.0013082
      ],
      [
        79.5915364,
        18.0012807
      ],
      [
        79.5914882,
        18.0013517
      ],
      [
        79.5915322,
        18.0013791
      ]
    ],
    "fillColor": "#354852"
  },
  {
    "id": "poi-mb-biochem-hod",
    "buildingId": "kmc-main-bldg",
    "name": "Biochemistry HOD Office",
    "shortLabel": "Biochem HOD",
    "floor": 0,
    "kind": "office",
    "lat": 18.0012503,
    "lng": 79.5915884,
    "nodeId": "mb-g-room-biochem-hod",
    "isDestination": true,
    "signageCue": "NE Strip beside Gents Toilet",
    "footprintPolygon": [
      [
        79.5915837,
        18.0013033
      ],
      [
        79.5916371,
        18.0012248
      ],
      [
        79.5915931,
        18.0011973
      ],
      [
        79.5915397,
        18.0012759
      ],
      [
        79.5915837,
        18.0013033
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-biochem-profs",
    "buildingId": "kmc-main-bldg",
    "name": "Biochem Professors Cabins",
    "shortLabel": "Biochem Profs",
    "floor": 0,
    "kind": "office",
    "lat": 18.0011651,
    "lng": 79.5916464,
    "nodeId": "mb-g-room-biochem-profs",
    "isDestination": true,
    "signageCue": "NE Strip beside Biochemistry HOD Office",
    "footprintPolygon": [
      [
        79.5916404,
        18.0012199
      ],
      [
        79.5916964,
        18.0011376
      ],
      [
        79.5916524,
        18.0011102
      ],
      [
        79.5915964,
        18.0011925
      ],
      [
        79.5916404,
        18.0012199
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-biochem-lab",
    "buildingId": "kmc-main-bldg",
    "name": "Biochemistry Lab",
    "shortLabel": "Biochem Lab",
    "floor": 0,
    "kind": "lab",
    "lat": 18.0010665,
    "lng": 79.5917134,
    "nodeId": "mb-g-room-biochem-lab",
    "isDestination": true,
    "signageCue": "NE Strip central Biochemistry Laboratory (SW door)",
    "footprintPolygon": [
      [
        79.5916997,
        18.0011328
      ],
      [
        79.5917711,
        18.0010277
      ],
      [
        79.5917271,
        18.0010002
      ],
      [
        79.5916557,
        18.0011053
      ],
      [
        79.5916997,
        18.0011328
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-biochem-demo",
    "buildingId": "kmc-main-bldg",
    "name": "Biochemistry Demonstration Room",
    "shortLabel": "Biochem Demo",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0009623,
    "lng": 79.5917842,
    "nodeId": "mb-g-room-biochem-demo",
    "isDestination": true,
    "signageCue": "NE Strip between Biochemistry Lab bays",
    "footprintPolygon": [
      [
        79.5917744,
        18.0010228
      ],
      [
        79.5918381,
        18.0009291
      ],
      [
        79.5917941,
        18.0009017
      ],
      [
        79.5917304,
        18.0009954
      ],
      [
        79.5917744,
        18.0010228
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-biochem-ug",
    "buildingId": "kmc-main-bldg",
    "name": "Biochemistry UG Laboratory",
    "shortLabel": "Biochem UG Lab",
    "floor": 0,
    "kind": "lab",
    "lat": 18.0008637,
    "lng": 79.5918512,
    "nodeId": "mb-g-room-biochem-ug",
    "isDestination": true,
    "signageCue": "SE end of Biochemistry NE Strip before Physiology Lecture Hall",
    "footprintPolygon": [
      [
        79.5918414,
        18.0009243
      ],
      [
        79.5919051,
        18.0008306
      ],
      [
        79.5918611,
        18.0008031
      ],
      [
        79.5917974,
        18.0008968
      ],
      [
        79.5918414,
        18.0009243
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-admin-vp",
    "buildingId": "kmc-main-bldg",
    "name": "Admin Vice Principal Room",
    "shortLabel": "Admin VP",
    "floor": 0,
    "kind": "office",
    "lat": 18.00111,
    "lng": 79.5913112,
    "nodeId": "mb-g-room-admin-vp",
    "isDestination": true,
    "signageCue": "SW Wing immediately south-east of Main Entrance",
    "footprintPolygon": [
      [
        79.591263,
        18.0011387
      ],
      [
        79.5913184,
        18.001056
      ],
      [
        79.5913594,
        18.0010813
      ],
      [
        79.591304,
        18.0011639
      ],
      [
        79.591263,
        18.0011387
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-ladies-east",
    "buildingId": "kmc-main-bldg",
    "name": "Ladies Washroom (East Wing)",
    "shortLabel": "Ladies WC (E)",
    "floor": 0,
    "kind": "washroom",
    "lat": 18.0010263,
    "lng": 79.5913674,
    "nodeId": "mb-g-room-ladies-east",
    "isDestination": true,
    "signageCue": "SW Corridor beside Admin Vice Principal Room",
    "footprintPolygon": [
      [
        79.5913217,
        18.0010512
      ],
      [
        79.5913721,
        18.0009761
      ],
      [
        79.5914131,
        18.0010014
      ],
      [
        79.5913627,
        18.0010764
      ],
      [
        79.5913217,
        18.0010512
      ]
    ],
    "fillColor": "#354852"
  },
  {
    "id": "poi-mb-hematology",
    "buildingId": "kmc-main-bldg",
    "name": "Hematology Lab",
    "shortLabel": "Hematology",
    "floor": 0,
    "kind": "lab",
    "lat": 18.0009159,
    "lng": 79.5914415,
    "nodeId": "mb-g-room-hematology",
    "isDestination": true,
    "signageCue": "Physiology Wing Lab West of SW Entry",
    "footprintPolygon": [
      [
        79.5913753,
        18.0009713
      ],
      [
        79.5914666,
        18.0008354
      ],
      [
        79.5915076,
        18.0008606
      ],
      [
        79.5914163,
        18.0009965
      ],
      [
        79.5913753,
        18.0009713
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-phys-entry",
    "buildingId": "kmc-main-bldg",
    "name": "Physiology Wing Entry",
    "shortLabel": "Entry",
    "floor": 0,
    "kind": "entrance",
    "lat": 18.000818,
    "lng": 79.5915016,
    "nodeId": "mb-g-room-phys-entry",
    "isDestination": true,
    "signageCue": "South-East Exterior Breach connecting to Central Park Loop",
    "footprintPolygon": [
      [
        79.5914714,
        18.0008282
      ],
      [
        79.5914988,
        18.0007874
      ],
      [
        79.5915318,
        18.0008078
      ],
      [
        79.5915044,
        18.0008486
      ],
      [
        79.5914714,
        18.0008282
      ]
    ],
    "fillColor": "#235943"
  },
  {
    "id": "poi-mb-amphibian",
    "buildingId": "kmc-main-bldg",
    "name": "Amphibian Lab",
    "shortLabel": "Amphibian Lab",
    "floor": 0,
    "kind": "lab",
    "lat": 18.000758,
    "lng": 79.5915475,
    "nodeId": "mb-g-room-amphibian",
    "isDestination": true,
    "signageCue": "Physiology Wing Lab East of SW Entry (closer to SE Stairs)",
    "footprintPolygon": [
      [
        79.591503,
        18.000781
      ],
      [
        79.5915509,
        18.0007098
      ],
      [
        79.5915919,
        18.0007351
      ],
      [
        79.591544,
        18.0008063
      ],
      [
        79.591503,
        18.000781
      ]
    ],
    "fillColor": "#5c2c33"
  },
  {
    "id": "poi-mb-phys-demo",
    "buildingId": "kmc-main-bldg",
    "name": "Physiology Demonstration Room",
    "shortLabel": "Phys Demo",
    "floor": 0,
    "kind": "hall",
    "lat": 18.00068,
    "lng": 79.5915998,
    "nodeId": "mb-g-room-phys-demo",
    "isDestination": true,
    "signageCue": "SW Strip between Amphibian Lab and SE Corner Stairs",
    "footprintPolygon": [
      [
        79.5915541,
        18.0007049
      ],
      [
        79.5916045,
        18.0006299
      ],
      [
        79.5916455,
        18.0006552
      ],
      [
        79.5915951,
        18.0007302
      ],
      [
        79.5915541,
        18.0007049
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-se-stairs",
    "buildingId": "kmc-main-bldg",
    "name": "SE Corner Stairs",
    "shortLabel": "Stairs",
    "floor": 0,
    "kind": "stair",
    "lat": 18.0006045,
    "lng": 79.5916561,
    "nodeId": "mb-g-room-se-stairs",
    "isDestination": false,
    "signageCue": "South-East Corner Stairwell beside Physiology Lecture Hall (Ground Floor)",
    "footprintPolygon": [
      [
        79.5916078,
        18.000625
      ],
      [
        79.5916556,
        18.0005538
      ],
      [
        79.5917045,
        18.000584
      ],
      [
        79.5916567,
        18.0006552
      ],
      [
        79.5916078,
        18.000625
      ]
    ],
    "fillColor": "#634824"
  },
  {
    "id": "poi-mb-phys-hall",
    "buildingId": "kmc-main-bldg",
    "name": "Physiology Lecture Hall",
    "shortLabel": "Phys Lec Hall",
    "floor": 0,
    "kind": "hall",
    "lat": 18.0006593,
    "lng": 79.5918053,
    "nodeId": "mb-g-room-phys-hall",
    "isDestination": true,
    "signageCue": "Far South-East End Cap Hall (doorway beside SE Corner Stairs)",
    "footprintPolygon": [
      [
        79.5917623,
        18.0005816
      ],
      [
        79.5918969,
        18.0006631
      ],
      [
        79.5918482,
        18.000737
      ],
      [
        79.5917136,
        18.0006555
      ],
      [
        79.5917623,
        18.0005816
      ]
    ],
    "fillColor": "#264059"
  },
  {
    "id": "poi-mb-biochem-pg",
    "buildingId": "kmc-main-bldg",
    "name": "Biochem PG's Room",
    "shortLabel": "Biochem PGs",
    "floor": 0,
    "kind": "office",
    "lat": 18.0011174,
    "lng": 79.5914955,
    "nodeId": "mb-g-room-biochem-pg",
    "isDestination": true,
    "signageCue": "Enclosed room along NW side of Courtyard H6 (door opens NW)",
    "footprintPolygon": [
      [
        79.5914595,
        18.0010798
      ],
      [
        79.5915467,
        18.0011315
      ],
      [
        79.5915315,
        18.001155
      ],
      [
        79.5914443,
        18.0011034
      ],
      [
        79.5914595,
        18.0010798
      ]
    ],
    "fillColor": "#4f4332"
  },
  {
    "id": "poi-mb-east-stairs",
    "buildingId": "kmc-main-bldg",
    "name": "East Wing Mid-Stairs",
    "shortLabel": "Stairs",
    "floor": 0,
    "kind": "stair",
    "lat": 18.0010804,
    "lng": 79.5916317,
    "nodeId": "mb-g-stair-east",
    "isDestination": false,
    "signageCue": "Stairwell along NE notch of Courtyard H6 (Ground Floor)",
    "footprintPolygon": [
      [
        79.5916219,
        18.0011182
      ],
      [
        79.5916597,
        18.0010575
      ],
      [
        79.5916321,
        18.0010418
      ],
      [
        79.5915943,
        18.0011024
      ],
      [
        79.5916219,
        18.0011182
      ]
    ],
    "fillColor": "#634824"
  },
  {
    "id": "poi-mb-phys-profs",
    "buildingId": "kmc-main-bldg",
    "name": "Physio Professors Room",
    "shortLabel": "Phys Profs",
    "floor": 0,
    "kind": "office",
    "lat": 18.0009049,
    "lng": 79.5916481,
    "nodeId": "mb-g-room-phys-profs",
    "isDestination": true,
    "signageCue": "Enclosed strip along NW side of Courtyard H7 (2 doors into cross-corridor)",
    "footprintPolygon": [
      [
        79.5916043,
        18.0008608
      ],
      [
        79.5917085,
        18.000924
      ],
      [
        79.591692,
        18.000949
      ],
      [
        79.5915878,
        18.0008857
      ],
      [
        79.5916043,
        18.0008608
      ]
    ],
    "fillColor": "#4f4332"
  }
];

export const MAIN_BLDG_DESTINATIONS: IndoorRoomPoi[] = MAIN_BLDG_ROOM_POIS.filter(
  (p) => p.isDestination
);

export const MAIN_BLDG_GROUND_BLUEPRINT: IndoorFloorBlueprint = {
  floor: 0,
  code: 'G',
  title: 'Ground Floor',
  floorSlabPolygon: MAIN_BLDG_OUTER_RING,
  floorSlabHoles: MAIN_BLDG_COURTYARD_HOLES,
  wallPolygons: [
  {
    "coords": [
      [
        79.5910587,
        18.0016822
      ],
      [
        79.5911979,
        18.0018915
      ],
      [
        79.5912005,
        18.0018899
      ],
      [
        79.5910613,
        18.0016806
      ],
      [
        79.5910587,
        18.0016822
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5912,
        18.0018919
      ],
      [
        79.5912608,
        18.0018553
      ],
      [
        79.5912592,
        18.0018529
      ],
      [
        79.5911984,
        18.0018895
      ],
      [
        79.5912,
        18.0018919
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5912587,
        18.0018549
      ],
      [
        79.5912654,
        18.0018648
      ],
      [
        79.5912679,
        18.0018632
      ],
      [
        79.5912613,
        18.0018533
      ],
      [
        79.5912587,
        18.0018549
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5912751,
        18.0018766
      ],
      [
        79.5912823,
        18.0018723
      ],
      [
        79.5912807,
        18.0018698
      ],
      [
        79.5912735,
        18.0018742
      ],
      [
        79.5912751,
        18.0018766
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5913063,
        18.0018579
      ],
      [
        79.5915334,
        18.0017212
      ],
      [
        79.5915318,
        18.0017187
      ],
      [
        79.5913047,
        18.0018554
      ],
      [
        79.5913063,
        18.0018579
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5915574,
        18.0017067
      ],
      [
        79.5915687,
        18.0016999
      ],
      [
        79.5915671,
        18.0016975
      ],
      [
        79.5915558,
        18.0017043
      ],
      [
        79.5915574,
        18.0017067
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5915692,
        18.0016979
      ],
      [
        79.591554,
        18.001675
      ],
      [
        79.5915514,
        18.0016766
      ],
      [
        79.5915666,
        18.0016995
      ],
      [
        79.5915692,
        18.0016979
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5915535,
        18.001677
      ],
      [
        79.5916199,
        18.0016371
      ],
      [
        79.5916183,
        18.0016347
      ],
      [
        79.5915519,
        18.0016746
      ],
      [
        79.5915535,
        18.001677
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5916204,
        18.0016351
      ],
      [
        79.5914821,
        18.0014273
      ],
      [
        79.5914795,
        18.0014289
      ],
      [
        79.5916178,
        18.0016367
      ],
      [
        79.5916204,
        18.0016351
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5914817,
        18.0014293
      ],
      [
        79.5915294,
        18.0013977
      ],
      [
        79.5915276,
        18.0013953
      ],
      [
        79.5914799,
        18.0014269
      ],
      [
        79.5914817,
        18.0014293
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5915298,
        18.0013973
      ],
      [
        79.5919788,
        18.0007368
      ],
      [
        79.5919762,
        18.0007352
      ],
      [
        79.5915272,
        18.0013957
      ],
      [
        79.5915298,
        18.0013973
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5919783,
        18.0007348
      ],
      [
        79.591898,
        18.0006854
      ],
      [
        79.5918964,
        18.0006878
      ],
      [
        79.5919767,
        18.0007372
      ],
      [
        79.5919783,
        18.0007348
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5918985,
        18.0006874
      ],
      [
        79.5919099,
        18.0006705
      ],
      [
        79.5919073,
        18.0006689
      ],
      [
        79.5918959,
        18.0006858
      ],
      [
        79.5918985,
        18.0006874
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5919094,
        18.0006685
      ],
      [
        79.5917538,
        18.0005728
      ],
      [
        79.5917522,
        18.0005752
      ],
      [
        79.5919078,
        18.0006709
      ],
      [
        79.5919094,
        18.0006685
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5917517,
        18.0005732
      ],
      [
        79.5917395,
        18.0005911
      ],
      [
        79.5917421,
        18.0005927
      ],
      [
        79.5917543,
        18.0005748
      ],
      [
        79.5917517,
        18.0005732
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5917416,
        18.0005907
      ],
      [
        79.5916575,
        18.0005389
      ],
      [
        79.5916559,
        18.0005413
      ],
      [
        79.59174,
        18.0005931
      ],
      [
        79.5917416,
        18.0005907
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5916554,
        18.0005393
      ],
      [
        79.5914995,
        18.0007716
      ],
      [
        79.591502,
        18.0007732
      ],
      [
        79.591658,
        18.0005409
      ],
      [
        79.5916554,
        18.0005393
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5914791,
        18.0008021
      ],
      [
        79.5912492,
        18.0011444
      ],
      [
        79.5912518,
        18.001146
      ],
      [
        79.5914816,
        18.0008036
      ],
      [
        79.5914791,
        18.0008021
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5912497,
        18.001144
      ],
      [
        79.5911501,
        18.0012045
      ],
      [
        79.5911517,
        18.0012069
      ],
      [
        79.5912513,
        18.0011464
      ],
      [
        79.5912497,
        18.001144
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.591152,
        18.0012048
      ],
      [
        79.5911274,
        18.0011777
      ],
      [
        79.5911252,
        18.0011795
      ],
      [
        79.5911498,
        18.0012066
      ],
      [
        79.591152,
        18.0012048
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5909956,
        18.0012615
      ],
      [
        79.5910098,
        18.0012821
      ],
      [
        79.5910124,
        18.0012805
      ],
      [
        79.5909982,
        18.0012599
      ],
      [
        79.5909956,
        18.0012615
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910103,
        18.0012801
      ],
      [
        79.5908939,
        18.0013464
      ],
      [
        79.5908955,
        18.0013488
      ],
      [
        79.5910119,
        18.0012825
      ],
      [
        79.5910103,
        18.0012801
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5908934,
        18.0013484
      ],
      [
        79.590899,
        18.0013572
      ],
      [
        79.5909016,
        18.0013556
      ],
      [
        79.590896,
        18.0013468
      ],
      [
        79.5908934,
        18.0013484
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5905172,
        18.0013948
      ],
      [
        79.5901566,
        18.0014324
      ],
      [
        79.590157,
        18.0014352
      ],
      [
        79.5905175,
        18.0013977
      ],
      [
        79.5905172,
        18.0013948
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5901553,
        18.001434
      ],
      [
        79.5901583,
        18.0014608
      ],
      [
        79.5901613,
        18.0014605
      ],
      [
        79.5901583,
        18.0014336
      ],
      [
        79.5901553,
        18.001434
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.590161,
        18.0014842
      ],
      [
        79.5901664,
        18.001532
      ],
      [
        79.5901694,
        18.0015316
      ],
      [
        79.590164,
        18.0014838
      ],
      [
        79.590161,
        18.0014842
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5901677,
        18.0015304
      ],
      [
        79.5901407,
        18.0015332
      ],
      [
        79.5901411,
        18.001536
      ],
      [
        79.5901681,
        18.0015332
      ],
      [
        79.5901677,
        18.0015304
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5901394,
        18.0015348
      ],
      [
        79.5901588,
        18.0017057
      ],
      [
        79.5901618,
        18.0017053
      ],
      [
        79.5901424,
        18.0015344
      ],
      [
        79.5901394,
        18.0015348
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5901605,
        18.0017069
      ],
      [
        79.5901899,
        18.0017039
      ],
      [
        79.5901895,
        18.0017011
      ],
      [
        79.5901601,
        18.0017041
      ],
      [
        79.5901605,
        18.0017069
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5901882,
        18.0017027
      ],
      [
        79.5901989,
        18.0017968
      ],
      [
        79.5902019,
        18.0017964
      ],
      [
        79.5901912,
        18.0017023
      ],
      [
        79.5901882,
        18.0017027
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910106,
        18.0017159
      ],
      [
        79.5910609,
        18.0016826
      ],
      [
        79.5910591,
        18.0016802
      ],
      [
        79.5910088,
        18.0017135
      ],
      [
        79.5910106,
        18.0017159
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5905563,
        18.0014824
      ],
      [
        79.5905801,
        18.0016487
      ],
      [
        79.5905823,
        18.0016485
      ],
      [
        79.5905585,
        18.0014822
      ],
      [
        79.5905563,
        18.0014824
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5905814,
        18.0016497
      ],
      [
        79.5906321,
        18.0016432
      ],
      [
        79.5906317,
        18.001641
      ],
      [
        79.590581,
        18.0016475
      ],
      [
        79.5905814,
        18.0016497
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.590633,
        18.001642
      ],
      [
        79.5906283,
        18.0016096
      ],
      [
        79.5906261,
        18.0016098
      ],
      [
        79.5906308,
        18.0016422
      ],
      [
        79.590633,
        18.001642
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5906274,
        18.0016108
      ],
      [
        79.5907061,
        18.0016006
      ],
      [
        79.5907057,
        18.0015984
      ],
      [
        79.590627,
        18.0016086
      ],
      [
        79.5906274,
        18.0016108
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5907048,
        18.0015996
      ],
      [
        79.5907102,
        18.0016371
      ],
      [
        79.5907124,
        18.0016369
      ],
      [
        79.590707,
        18.0015994
      ],
      [
        79.5907048,
        18.0015996
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5907115,
        18.0016381
      ],
      [
        79.5907689,
        18.0016307
      ],
      [
        79.5907685,
        18.0016285
      ],
      [
        79.5907111,
        18.0016359
      ],
      [
        79.5907115,
        18.0016381
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5907698,
        18.0016295
      ],
      [
        79.5907452,
        18.001458
      ],
      [
        79.590743,
        18.0014582
      ],
      [
        79.5907676,
        18.0016297
      ],
      [
        79.5907698,
        18.0016295
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5907439,
        18.001457
      ],
      [
        79.5905572,
        18.0014812
      ],
      [
        79.5905576,
        18.0014834
      ],
      [
        79.5907443,
        18.0014592
      ],
      [
        79.5907439,
        18.001457
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5904503,
        18.0015027
      ],
      [
        79.5904684,
        18.001662
      ],
      [
        79.5904706,
        18.0016618
      ],
      [
        79.5904525,
        18.0015025
      ],
      [
        79.5904503,
        18.0015027
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5902933,
        18.00168
      ],
      [
        79.5902752,
        18.0015208
      ],
      [
        79.590273,
        18.001521
      ],
      [
        79.5902911,
        18.0016802
      ],
      [
        79.5902933,
        18.00168
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5902742,
        18.001522
      ],
      [
        79.5904515,
        18.0015037
      ],
      [
        79.5904513,
        18.0015015
      ],
      [
        79.590274,
        18.0015198
      ],
      [
        79.5902742,
        18.001522
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.590972,
        18.0016139
      ],
      [
        79.5908599,
        18.0016224
      ],
      [
        79.5908601,
        18.0016246
      ],
      [
        79.5909722,
        18.0016161
      ],
      [
        79.590972,
        18.0016139
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5908611,
        18.0016234
      ],
      [
        79.5908372,
        18.001459
      ],
      [
        79.590835,
        18.0014592
      ],
      [
        79.5908589,
        18.0016236
      ],
      [
        79.5908611,
        18.0016234
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5908361,
        18.0014602
      ],
      [
        79.5909135,
        18.0014593
      ],
      [
        79.5909135,
        18.0014571
      ],
      [
        79.5908361,
        18.001458
      ],
      [
        79.5908361,
        18.0014602
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5909141,
        18.0014591
      ],
      [
        79.5909809,
        18.0014168
      ],
      [
        79.5909797,
        18.001415
      ],
      [
        79.5909129,
        18.0014573
      ],
      [
        79.5909141,
        18.0014591
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5909793,
        18.0014165
      ],
      [
        79.591072,
        18.0015542
      ],
      [
        79.591074,
        18.001553
      ],
      [
        79.5909813,
        18.0014153
      ],
      [
        79.5909793,
        18.0014165
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5910724,
        18.0015527
      ],
      [
        79.5909715,
        18.0016141
      ],
      [
        79.5909727,
        18.0016159
      ],
      [
        79.5910736,
        18.0015545
      ],
      [
        79.5910724,
        18.0015527
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5913915,
        18.0014911
      ],
      [
        79.5914794,
        18.001629
      ],
      [
        79.5914814,
        18.0016278
      ],
      [
        79.5913935,
        18.0014899
      ],
      [
        79.5913915,
        18.0014911
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5914798,
        18.0016275
      ],
      [
        79.5912472,
        18.0017617
      ],
      [
        79.5912484,
        18.0017635
      ],
      [
        79.591481,
        18.0016293
      ],
      [
        79.5914798,
        18.0016275
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912488,
        18.001762
      ],
      [
        79.5911609,
        18.0016241
      ],
      [
        79.5911589,
        18.0016253
      ],
      [
        79.5912468,
        18.0017632
      ],
      [
        79.5912488,
        18.001762
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911605,
        18.0016256
      ],
      [
        79.5913931,
        18.0014914
      ],
      [
        79.5913919,
        18.0014896
      ],
      [
        79.5911593,
        18.0016238
      ],
      [
        79.5911605,
        18.0016256
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5914888,
        18.0013094
      ],
      [
        79.5913926,
        18.0013648
      ],
      [
        79.5913938,
        18.0013666
      ],
      [
        79.59149,
        18.0013112
      ],
      [
        79.5914888,
        18.0013094
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5913941,
        18.0013651
      ],
      [
        79.5912951,
        18.0012285
      ],
      [
        79.5912933,
        18.0012297
      ],
      [
        79.5913923,
        18.0013663
      ],
      [
        79.5913941,
        18.0013651
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912947,
        18.0012301
      ],
      [
        79.5913635,
        18.0011962
      ],
      [
        79.5913625,
        18.0011942
      ],
      [
        79.5912937,
        18.0012281
      ],
      [
        79.5912947,
        18.0012301
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.591364,
        18.0011957
      ],
      [
        79.5914036,
        18.0011294
      ],
      [
        79.5914016,
        18.0011284
      ],
      [
        79.591362,
        18.0011947
      ],
      [
        79.591364,
        18.0011957
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.591402,
        18.0011298
      ],
      [
        79.5915499,
        18.0012132
      ],
      [
        79.5915511,
        18.0012114
      ],
      [
        79.5914032,
        18.001128
      ],
      [
        79.591402,
        18.0011298
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5915495,
        18.0012117
      ],
      [
        79.5914884,
        18.0013097
      ],
      [
        79.5914904,
        18.0013109
      ],
      [
        79.5915515,
        18.0012129
      ],
      [
        79.5915495,
        18.0012117
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5914433,
        18.0010649
      ],
      [
        79.5915931,
        18.0011536
      ],
      [
        79.5915943,
        18.0011518
      ],
      [
        79.5914445,
        18.0010631
      ],
      [
        79.5914433,
        18.0010649
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5915947,
        18.0011533
      ],
      [
        79.5916217,
        18.001112
      ],
      [
        79.5916197,
        18.0011108
      ],
      [
        79.5915927,
        18.0011521
      ],
      [
        79.5915947,
        18.0011533
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5916213,
        18.0011105
      ],
      [
        79.5915921,
        18.0010932
      ],
      [
        79.5915909,
        18.001095
      ],
      [
        79.5916201,
        18.0011123
      ],
      [
        79.5916213,
        18.0011105
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5915925,
        18.0010947
      ],
      [
        79.5916345,
        18.0010307
      ],
      [
        79.5916325,
        18.0010295
      ],
      [
        79.5915905,
        18.0010935
      ],
      [
        79.5915925,
        18.0010947
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5916329,
        18.001031
      ],
      [
        79.5916667,
        18.001051
      ],
      [
        79.5916679,
        18.0010492
      ],
      [
        79.5916341,
        18.0010292
      ],
      [
        79.5916329,
        18.001031
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5916683,
        18.0010507
      ],
      [
        79.591699,
        18.0010039
      ],
      [
        79.591697,
        18.0010027
      ],
      [
        79.5916663,
        18.0010495
      ],
      [
        79.5916683,
        18.0010507
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5916986,
        18.0010024
      ],
      [
        79.5915442,
        18.0009109
      ],
      [
        79.591543,
        18.0009127
      ],
      [
        79.5916974,
        18.0010042
      ],
      [
        79.5916986,
        18.0010024
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5915426,
        18.0009112
      ],
      [
        79.5914429,
        18.0010634
      ],
      [
        79.5914449,
        18.0010646
      ],
      [
        79.5915446,
        18.0009124
      ],
      [
        79.5915426,
        18.0009112
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5916762,
        18.0007181
      ],
      [
        79.5918192,
        18.0008048
      ],
      [
        79.5918204,
        18.000803
      ],
      [
        79.5916774,
        18.0007163
      ],
      [
        79.5916762,
        18.0007181
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5918188,
        18.0008033
      ],
      [
        79.5917325,
        18.000932
      ],
      [
        79.5917345,
        18.0009332
      ],
      [
        79.5918208,
        18.0008045
      ],
      [
        79.5918188,
        18.0008033
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5917341,
        18.0009317
      ],
      [
        79.5915911,
        18.0008449
      ],
      [
        79.5915899,
        18.0008467
      ],
      [
        79.5917329,
        18.0009335
      ],
      [
        79.5917341,
        18.0009317
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5915915,
        18.0008464
      ],
      [
        79.5916778,
        18.0007178
      ],
      [
        79.5916758,
        18.0007166
      ],
      [
        79.5915895,
        18.0008452
      ],
      [
        79.5915915,
        18.0008464
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911133,
        18.001352
      ],
      [
        79.5911103,
        18.0013538
      ],
      [
        79.5911115,
        18.0013556
      ],
      [
        79.5911145,
        18.0013538
      ],
      [
        79.5911133,
        18.001352
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911099,
        18.0013553
      ],
      [
        79.5911905,
        18.001476
      ],
      [
        79.5911925,
        18.0014748
      ],
      [
        79.5911119,
        18.0013541
      ],
      [
        79.5911099,
        18.0013553
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911921,
        18.0014763
      ],
      [
        79.5912992,
        18.0014116
      ],
      [
        79.591298,
        18.0014098
      ],
      [
        79.5911909,
        18.0014745
      ],
      [
        79.5911921,
        18.0014763
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912996,
        18.0014101
      ],
      [
        79.5912191,
        18.0012894
      ],
      [
        79.5912171,
        18.0012906
      ],
      [
        79.5912976,
        18.0014113
      ],
      [
        79.5912996,
        18.0014101
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912175,
        18.0012891
      ],
      [
        79.5912144,
        18.001291
      ],
      [
        79.5912156,
        18.0012928
      ],
      [
        79.5912187,
        18.0012909
      ],
      [
        79.5912175,
        18.0012891
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.591214,
        18.0012924
      ],
      [
        79.5912213,
        18.0013071
      ],
      [
        79.5912233,
        18.0013061
      ],
      [
        79.591216,
        18.0012914
      ],
      [
        79.591214,
        18.0012924
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912212,
        18.0013068
      ],
      [
        79.5912237,
        18.0013201
      ],
      [
        79.5912259,
        18.0013197
      ],
      [
        79.5912234,
        18.0013064
      ],
      [
        79.5912212,
        18.0013068
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912237,
        18.0013199
      ],
      [
        79.5912232,
        18.0013316
      ],
      [
        79.5912254,
        18.0013316
      ],
      [
        79.5912259,
        18.0013199
      ],
      [
        79.5912237,
        18.0013199
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912232,
        18.0013313
      ],
      [
        79.591218,
        18.0013476
      ],
      [
        79.5912202,
        18.0013482
      ],
      [
        79.5912254,
        18.0013319
      ],
      [
        79.5912232,
        18.0013313
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912181,
        18.0013473
      ],
      [
        79.5912108,
        18.0013584
      ],
      [
        79.5912128,
        18.0013596
      ],
      [
        79.5912201,
        18.0013485
      ],
      [
        79.5912181,
        18.0013473
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.591211,
        18.0013582
      ],
      [
        79.5911998,
        18.0013684
      ],
      [
        79.5912014,
        18.00137
      ],
      [
        79.5912126,
        18.0013598
      ],
      [
        79.591211,
        18.0013582
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5912,
        18.0013683
      ],
      [
        79.5911877,
        18.001375
      ],
      [
        79.5911889,
        18.0013768
      ],
      [
        79.5912012,
        18.0013701
      ],
      [
        79.5912,
        18.0013683
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.591188,
        18.0013749
      ],
      [
        79.5911744,
        18.0013786
      ],
      [
        79.591175,
        18.0013806
      ],
      [
        79.5911886,
        18.0013769
      ],
      [
        79.591188,
        18.0013749
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911746,
        18.0013785
      ],
      [
        79.5911628,
        18.0013792
      ],
      [
        79.591163,
        18.0013814
      ],
      [
        79.5911748,
        18.0013807
      ],
      [
        79.5911746,
        18.0013785
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911631,
        18.0013792
      ],
      [
        79.5911468,
        18.0013764
      ],
      [
        79.5911464,
        18.0013786
      ],
      [
        79.5911627,
        18.0013814
      ],
      [
        79.5911631,
        18.0013792
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5911471,
        18.0013765
      ],
      [
        79.5911307,
        18.0013687
      ],
      [
        79.5911297,
        18.0013707
      ],
      [
        79.5911461,
        18.0013785
      ],
      [
        79.5911471,
        18.0013765
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.591131,
        18.001369
      ],
      [
        79.5911147,
        18.0013522
      ],
      [
        79.5911131,
        18.0013536
      ],
      [
        79.5911294,
        18.0013704
      ],
      [
        79.591131,
        18.001369
      ]
    ],
    "color": "#827a6e",
    "height": 2.25
  },
  {
    "coords": [
      [
        79.5901683,
        18.00149
      ],
      [
        79.5902255,
        18.0014837
      ],
      [
        79.5902253,
        18.0014817
      ],
      [
        79.5901681,
        18.001488
      ],
      [
        79.5901683,
        18.00149
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902181,
        18.0014316
      ],
      [
        79.5902201,
        18.0014478
      ],
      [
        79.5902223,
        18.0014475
      ],
      [
        79.5902204,
        18.0014313
      ],
      [
        79.5902181,
        18.0014316
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902224,
        18.0014666
      ],
      [
        79.5902243,
        18.0014828
      ],
      [
        79.5902266,
        18.0014826
      ],
      [
        79.5902246,
        18.0014664
      ],
      [
        79.5902224,
        18.0014666
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5901685,
        18.0014918
      ],
      [
        79.5902276,
        18.0014853
      ],
      [
        79.5902274,
        18.0014833
      ],
      [
        79.5901683,
        18.0014898
      ],
      [
        79.5901685,
        18.0014918
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590196,
        18.0017201
      ],
      [
        79.5902551,
        18.0017135
      ],
      [
        79.5902548,
        18.0017116
      ],
      [
        79.5901957,
        18.0017181
      ],
      [
        79.590196,
        18.0017201
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902264,
        18.0014844
      ],
      [
        79.5902275,
        18.0014932
      ],
      [
        79.5902297,
        18.001493
      ],
      [
        79.5902286,
        18.0014842
      ],
      [
        79.5902264,
        18.0014844
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902297,
        18.0015121
      ],
      [
        79.5902494,
        18.0016759
      ],
      [
        79.5902517,
        18.0016756
      ],
      [
        79.590232,
        18.0015119
      ],
      [
        79.5902297,
        18.0015121
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902517,
        18.0016947
      ],
      [
        79.5902538,
        18.0017127
      ],
      [
        79.5902561,
        18.0017124
      ],
      [
        79.5902539,
        18.0016945
      ],
      [
        79.5902517,
        18.0016947
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5901962,
        18.0017219
      ],
      [
        79.5902553,
        18.0017153
      ],
      [
        79.5902551,
        18.0017134
      ],
      [
        79.5901959,
        18.0017199
      ],
      [
        79.5901962,
        18.0017219
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590254,
        18.0017145
      ],
      [
        79.5902571,
        18.0017401
      ],
      [
        79.5902594,
        18.0017398
      ],
      [
        79.5902563,
        18.0017142
      ],
      [
        79.590254,
        18.0017145
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.59022,
        18.0014309
      ],
      [
        79.5902259,
        18.001483
      ],
      [
        79.590228,
        18.0014828
      ],
      [
        79.5902221,
        18.0014306
      ],
      [
        79.59022,
        18.0014309
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5903628,
        18.001416
      ],
      [
        79.5903687,
        18.0014682
      ],
      [
        79.5903707,
        18.0014679
      ],
      [
        79.5903648,
        18.0014158
      ],
      [
        79.5903628,
        18.001416
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902271,
        18.001484
      ],
      [
        79.5902886,
        18.0014776
      ],
      [
        79.5902884,
        18.0014754
      ],
      [
        79.5902269,
        18.0014818
      ],
      [
        79.5902271,
        18.001484
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5903083,
        18.0014755
      ],
      [
        79.5903698,
        18.0014691
      ],
      [
        79.5903696,
        18.001467
      ],
      [
        79.5903081,
        18.0014734
      ],
      [
        79.5903083,
        18.0014755
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5903628,
        18.001416
      ],
      [
        79.5903687,
        18.0014682
      ],
      [
        79.5903707,
        18.0014679
      ],
      [
        79.5903648,
        18.0014158
      ],
      [
        79.5903628,
        18.001416
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905083,
        18.0014008
      ],
      [
        79.5905142,
        18.001453
      ],
      [
        79.5905163,
        18.0014528
      ],
      [
        79.5905104,
        18.0014006
      ],
      [
        79.5905083,
        18.0014008
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5903698,
        18.0014691
      ],
      [
        79.5904327,
        18.0014626
      ],
      [
        79.5904325,
        18.0014604
      ],
      [
        79.5903696,
        18.001467
      ],
      [
        79.5903698,
        18.0014691
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5904525,
        18.0014605
      ],
      [
        79.5905154,
        18.001454
      ],
      [
        79.5905151,
        18.0014518
      ],
      [
        79.5904522,
        18.0014584
      ],
      [
        79.5904525,
        18.0014605
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905102,
        18.0014007
      ],
      [
        79.5905151,
        18.0014438
      ],
      [
        79.5905171,
        18.0014436
      ],
      [
        79.5905123,
        18.0014004
      ],
      [
        79.5905102,
        18.0014007
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905628,
        18.0013952
      ],
      [
        79.5905677,
        18.0014383
      ],
      [
        79.5905697,
        18.0014381
      ],
      [
        79.5905648,
        18.001395
      ],
      [
        79.5905628,
        18.0013952
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905162,
        18.0014448
      ],
      [
        79.5905327,
        18.0014431
      ],
      [
        79.5905324,
        18.0014409
      ],
      [
        79.590516,
        18.0014426
      ],
      [
        79.5905162,
        18.0014448
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905524,
        18.001441
      ],
      [
        79.5905688,
        18.0014393
      ],
      [
        79.5905686,
        18.0014372
      ],
      [
        79.5905521,
        18.0014389
      ],
      [
        79.5905524,
        18.001441
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905646,
        18.001395
      ],
      [
        79.5905706,
        18.0014471
      ],
      [
        79.5905726,
        18.0014469
      ],
      [
        79.5905667,
        18.0013948
      ],
      [
        79.5905646,
        18.001395
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905717,
        18.0014481
      ],
      [
        79.5906511,
        18.0014399
      ],
      [
        79.5906508,
        18.0014377
      ],
      [
        79.5905715,
        18.001446
      ],
      [
        79.5905717,
        18.0014481
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5906708,
        18.0014378
      ],
      [
        79.5907501,
        18.0014295
      ],
      [
        79.5907499,
        18.0014274
      ],
      [
        79.5906705,
        18.0014356
      ],
      [
        79.5906708,
        18.0014378
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5904564,
        18.0015213
      ],
      [
        79.5904949,
        18.0015173
      ],
      [
        79.5904946,
        18.0015153
      ],
      [
        79.5904561,
        18.0015193
      ],
      [
        79.5904564,
        18.0015213
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5904686,
        18.0016292
      ],
      [
        79.5905071,
        18.0016252
      ],
      [
        79.5905069,
        18.0016232
      ],
      [
        79.5904684,
        18.0016272
      ],
      [
        79.5904686,
        18.0016292
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5904936,
        18.0015164
      ],
      [
        79.5904987,
        18.0015609
      ],
      [
        79.5905009,
        18.0015607
      ],
      [
        79.5904959,
        18.0015162
      ],
      [
        79.5904936,
        18.0015164
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905008,
        18.0015798
      ],
      [
        79.5905059,
        18.0016243
      ],
      [
        79.5905081,
        18.0016241
      ],
      [
        79.5905031,
        18.0015796
      ],
      [
        79.5905008,
        18.0015798
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5907496,
        18.0014766
      ],
      [
        79.5907861,
        18.0014718
      ],
      [
        79.5907858,
        18.0014699
      ],
      [
        79.5907493,
        18.0014747
      ],
      [
        79.5907496,
        18.0014766
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5907663,
        18.0015932
      ],
      [
        79.5908028,
        18.0015883
      ],
      [
        79.5908025,
        18.0015864
      ],
      [
        79.590766,
        18.0015912
      ],
      [
        79.5907663,
        18.0015932
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5907849,
        18.001471
      ],
      [
        79.5907919,
        18.0015198
      ],
      [
        79.5907941,
        18.0015196
      ],
      [
        79.5907871,
        18.0014707
      ],
      [
        79.5907849,
        18.001471
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5907946,
        18.0015387
      ],
      [
        79.5908016,
        18.0015875
      ],
      [
        79.5908038,
        18.0015872
      ],
      [
        79.5907968,
        18.0015384
      ],
      [
        79.5907946,
        18.0015387
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5912283,
        18.0013011
      ],
      [
        79.5912581,
        18.0012828
      ],
      [
        79.591257,
        18.0012811
      ],
      [
        79.5912272,
        18.0012994
      ],
      [
        79.5912283,
        18.0013011
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5912908,
        18.0013948
      ],
      [
        79.5913207,
        18.0013766
      ],
      [
        79.5913195,
        18.0013749
      ],
      [
        79.5912897,
        18.0013932
      ],
      [
        79.5912908,
        18.0013948
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5912566,
        18.0012825
      ],
      [
        79.5913001,
        18.0013477
      ],
      [
        79.591302,
        18.0013465
      ],
      [
        79.5912585,
        18.0012814
      ],
      [
        79.5912566,
        18.0012825
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913107,
        18.0013637
      ],
      [
        79.5913192,
        18.0013763
      ],
      [
        79.5913211,
        18.0013751
      ],
      [
        79.5913126,
        18.0013625
      ],
      [
        79.5913107,
        18.0013637
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5911514,
        18.0014775
      ],
      [
        79.5911588,
        18.0016248
      ],
      [
        79.591161,
        18.0016246
      ],
      [
        79.5911536,
        18.0014774
      ],
      [
        79.5911514,
        18.0014775
      ]
    ],
    "color": "#c9bca4",
    "height": 2.95
  },
  {
    "coords": [
      [
        79.5913191,
        18.0013763
      ],
      [
        79.5913915,
        18.0014911
      ],
      [
        79.5913935,
        18.0014899
      ],
      [
        79.5913211,
        18.0013752
      ],
      [
        79.5913191,
        18.0013763
      ]
    ],
    "color": "#c9bca4",
    "height": 2.95
  },
  {
    "coords": [
      [
        79.5912892,
        18.0013945
      ],
      [
        79.5912976,
        18.0014112
      ],
      [
        79.5912996,
        18.0014102
      ],
      [
        79.5912913,
        18.0013935
      ],
      [
        79.5912892,
        18.0013945
      ]
    ],
    "color": "#c9bca4",
    "height": 2.95
  },
  {
    "coords": [
      [
        79.5910739,
        18.0016956
      ],
      [
        79.5911185,
        18.0016683
      ],
      [
        79.5911174,
        18.0016667
      ],
      [
        79.5910728,
        18.0016939
      ],
      [
        79.5910739,
        18.0016956
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5911754,
        18.0018482
      ],
      [
        79.59122,
        18.0018209
      ],
      [
        79.5912189,
        18.0018193
      ],
      [
        79.5911743,
        18.0018465
      ],
      [
        79.5911754,
        18.0018482
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591117,
        18.0016681
      ],
      [
        79.5911259,
        18.0016814
      ],
      [
        79.5911278,
        18.0016803
      ],
      [
        79.5911189,
        18.0016669
      ],
      [
        79.591117,
        18.0016681
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5911365,
        18.0016975
      ],
      [
        79.5912185,
        18.0018207
      ],
      [
        79.5912204,
        18.0018195
      ],
      [
        79.5911384,
        18.0016963
      ],
      [
        79.5911365,
        18.0016975
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914821,
        18.0014368
      ],
      [
        79.5914407,
        18.0014621
      ],
      [
        79.5914418,
        18.0014638
      ],
      [
        79.5914832,
        18.0014385
      ],
      [
        79.5914821,
        18.0014368
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916101,
        18.0016291
      ],
      [
        79.5915687,
        18.0016544
      ],
      [
        79.5915698,
        18.001656
      ],
      [
        79.5916112,
        18.0016308
      ],
      [
        79.5916101,
        18.0016291
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914403,
        18.0014635
      ],
      [
        79.5914503,
        18.0014786
      ],
      [
        79.5914523,
        18.0014774
      ],
      [
        79.5914422,
        18.0014624
      ],
      [
        79.5914403,
        18.0014635
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591461,
        18.0014946
      ],
      [
        79.5915683,
        18.0016558
      ],
      [
        79.5915702,
        18.0016546
      ],
      [
        79.5914629,
        18.0014935
      ],
      [
        79.591461,
        18.0014946
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915336,
        18.0013823
      ],
      [
        79.5914846,
        18.0013517
      ],
      [
        79.5914834,
        18.0013534
      ],
      [
        79.5915325,
        18.001384
      ],
      [
        79.5915336,
        18.0013823
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915852,
        18.0013065
      ],
      [
        79.5915361,
        18.0012759
      ],
      [
        79.591535,
        18.0012776
      ],
      [
        79.591584,
        18.0013082
      ],
      [
        79.5915852,
        18.0013065
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914849,
        18.0013531
      ],
      [
        79.5915053,
        18.0013232
      ],
      [
        79.5915034,
        18.001322
      ],
      [
        79.591483,
        18.001352
      ],
      [
        79.5914849,
        18.0013531
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915161,
        18.0013073
      ],
      [
        79.5915365,
        18.0012773
      ],
      [
        79.5915346,
        18.0012761
      ],
      [
        79.5915142,
        18.0013061
      ],
      [
        79.5915161,
        18.0013073
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915852,
        18.0013065
      ],
      [
        79.5915361,
        18.0012759
      ],
      [
        79.591535,
        18.0012776
      ],
      [
        79.591584,
        18.0013082
      ],
      [
        79.5915852,
        18.0013065
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916419,
        18.0012231
      ],
      [
        79.5915928,
        18.0011925
      ],
      [
        79.5915916,
        18.0011942
      ],
      [
        79.5916407,
        18.0012248
      ],
      [
        79.5916419,
        18.0012231
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915365,
        18.0012773
      ],
      [
        79.5915594,
        18.0012436
      ],
      [
        79.5915575,
        18.0012424
      ],
      [
        79.5915346,
        18.0012761
      ],
      [
        79.5915365,
        18.0012773
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915702,
        18.0012277
      ],
      [
        79.5915932,
        18.0011939
      ],
      [
        79.5915913,
        18.0011928
      ],
      [
        79.5915683,
        18.0012265
      ],
      [
        79.5915702,
        18.0012277
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916419,
        18.0012231
      ],
      [
        79.5915928,
        18.0011925
      ],
      [
        79.5915916,
        18.0011942
      ],
      [
        79.5916407,
        18.0012248
      ],
      [
        79.5916419,
        18.0012231
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917011,
        18.0011359
      ],
      [
        79.591652,
        18.0011053
      ],
      [
        79.5916509,
        18.001107
      ],
      [
        79.5917,
        18.0011376
      ],
      [
        79.5917011,
        18.0011359
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915932,
        18.0011939
      ],
      [
        79.5916174,
        18.0011583
      ],
      [
        79.5916155,
        18.0011571
      ],
      [
        79.5915913,
        18.0011928
      ],
      [
        79.5915932,
        18.0011939
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916282,
        18.0011424
      ],
      [
        79.5916524,
        18.0011068
      ],
      [
        79.5916505,
        18.0011056
      ],
      [
        79.5916263,
        18.0011412
      ],
      [
        79.5916282,
        18.0011424
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917011,
        18.0011359
      ],
      [
        79.591652,
        18.0011053
      ],
      [
        79.5916509,
        18.001107
      ],
      [
        79.5917,
        18.0011376
      ],
      [
        79.5917011,
        18.0011359
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917759,
        18.001026
      ],
      [
        79.5917268,
        18.0009954
      ],
      [
        79.5917256,
        18.0009971
      ],
      [
        79.5917747,
        18.0010277
      ],
      [
        79.5917759,
        18.001026
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916524,
        18.0011068
      ],
      [
        79.5916956,
        18.0010433
      ],
      [
        79.5916937,
        18.0010421
      ],
      [
        79.5916505,
        18.0011056
      ],
      [
        79.5916524,
        18.0011068
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917064,
        18.0010273
      ],
      [
        79.5917272,
        18.0009968
      ],
      [
        79.5917253,
        18.0009956
      ],
      [
        79.5917045,
        18.0010262
      ],
      [
        79.5917064,
        18.0010273
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917759,
        18.001026
      ],
      [
        79.5917268,
        18.0009954
      ],
      [
        79.5917256,
        18.0009971
      ],
      [
        79.5917747,
        18.0010277
      ],
      [
        79.5917759,
        18.001026
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5918429,
        18.0009274
      ],
      [
        79.5917938,
        18.0008968
      ],
      [
        79.5917926,
        18.0008985
      ],
      [
        79.5918417,
        18.0009291
      ],
      [
        79.5918429,
        18.0009274
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917272,
        18.0009968
      ],
      [
        79.5917552,
        18.0009555
      ],
      [
        79.5917533,
        18.0009543
      ],
      [
        79.5917253,
        18.0009956
      ],
      [
        79.5917272,
        18.0009968
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917661,
        18.0009396
      ],
      [
        79.5917942,
        18.0008983
      ],
      [
        79.5917923,
        18.0008971
      ],
      [
        79.5917642,
        18.0009384
      ],
      [
        79.5917661,
        18.0009396
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5918429,
        18.0009274
      ],
      [
        79.5917938,
        18.0008968
      ],
      [
        79.5917926,
        18.0008985
      ],
      [
        79.5918417,
        18.0009291
      ],
      [
        79.5918429,
        18.0009274
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5919098,
        18.0008289
      ],
      [
        79.5918608,
        18.0007983
      ],
      [
        79.5918596,
        18.0008
      ],
      [
        79.5919087,
        18.0008306
      ],
      [
        79.5919098,
        18.0008289
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917942,
        18.0008983
      ],
      [
        79.5918256,
        18.000852
      ],
      [
        79.5918237,
        18.0008508
      ],
      [
        79.5917923,
        18.0008971
      ],
      [
        79.5917942,
        18.0008983
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5918364,
        18.0008361
      ],
      [
        79.5918612,
        18.0007997
      ],
      [
        79.5918593,
        18.0007985
      ],
      [
        79.5918345,
        18.0008349
      ],
      [
        79.5918364,
        18.0008361
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5912582,
        18.0011404
      ],
      [
        79.5913043,
        18.0011688
      ],
      [
        79.5913054,
        18.0011671
      ],
      [
        79.5912593,
        18.0011387
      ],
      [
        79.5912582,
        18.0011404
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591317,
        18.0010529
      ],
      [
        79.591363,
        18.0010813
      ],
      [
        79.5913642,
        18.0010796
      ],
      [
        79.5913181,
        18.0010512
      ],
      [
        79.591317,
        18.0010529
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913058,
        18.0011685
      ],
      [
        79.5913298,
        18.0011327
      ],
      [
        79.5913279,
        18.0011316
      ],
      [
        79.5913039,
        18.0011673
      ],
      [
        79.5913058,
        18.0011685
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913406,
        18.0011168
      ],
      [
        79.5913646,
        18.001081
      ],
      [
        79.5913627,
        18.0010798
      ],
      [
        79.5913386,
        18.0011156
      ],
      [
        79.5913406,
        18.0011168
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591317,
        18.0010529
      ],
      [
        79.591363,
        18.0010813
      ],
      [
        79.5913642,
        18.0010796
      ],
      [
        79.5913181,
        18.0010512
      ],
      [
        79.591317,
        18.0010529
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913706,
        18.000973
      ],
      [
        79.5914167,
        18.0010014
      ],
      [
        79.5914178,
        18.0009997
      ],
      [
        79.5913717,
        18.0009713
      ],
      [
        79.5913706,
        18.000973
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913646,
        18.001081
      ],
      [
        79.591386,
        18.001049
      ],
      [
        79.5913841,
        18.0010479
      ],
      [
        79.5913627,
        18.0010798
      ],
      [
        79.5913646,
        18.001081
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913967,
        18.0010331
      ],
      [
        79.5914182,
        18.0010011
      ],
      [
        79.5914163,
        18.0009999
      ],
      [
        79.5913948,
        18.0010319
      ],
      [
        79.5913967,
        18.0010331
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5913706,
        18.000973
      ],
      [
        79.5914167,
        18.0010014
      ],
      [
        79.5914178,
        18.0009997
      ],
      [
        79.5913717,
        18.0009713
      ],
      [
        79.5913706,
        18.000973
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914651,
        18.0008322
      ],
      [
        79.5915112,
        18.0008606
      ],
      [
        79.5915123,
        18.0008589
      ],
      [
        79.5914662,
        18.0008305
      ],
      [
        79.5914651,
        18.0008322
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914182,
        18.0010011
      ],
      [
        79.5914648,
        18.0009317
      ],
      [
        79.5914629,
        18.0009305
      ],
      [
        79.5914163,
        18.0009999
      ],
      [
        79.5914182,
        18.0010011
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914755,
        18.0009157
      ],
      [
        79.5915127,
        18.0008603
      ],
      [
        79.5915108,
        18.0008592
      ],
      [
        79.5914736,
        18.0009145
      ],
      [
        79.5914755,
        18.0009157
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914666,
        18.0008299
      ],
      [
        79.5915048,
        18.0008534
      ],
      [
        79.5915059,
        18.0008517
      ],
      [
        79.5914678,
        18.0008282
      ],
      [
        79.5914666,
        18.0008299
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914973,
        18.0007843
      ],
      [
        79.5915354,
        18.0008077
      ],
      [
        79.5915365,
        18.0008061
      ],
      [
        79.5914984,
        18.0007826
      ],
      [
        79.5914973,
        18.0007843
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915063,
        18.0008532
      ],
      [
        79.5915163,
        18.0008383
      ],
      [
        79.5915143,
        18.0008371
      ],
      [
        79.5915044,
        18.000852
      ],
      [
        79.5915063,
        18.0008532
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591527,
        18.0008223
      ],
      [
        79.5915369,
        18.0008075
      ],
      [
        79.591535,
        18.0008063
      ],
      [
        79.5915251,
        18.0008212
      ],
      [
        79.591527,
        18.0008223
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914983,
        18.0007827
      ],
      [
        79.5915444,
        18.0008111
      ],
      [
        79.5915455,
        18.0008094
      ],
      [
        79.5914994,
        18.0007811
      ],
      [
        79.5914983,
        18.0007827
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915494,
        18.0007066
      ],
      [
        79.5915955,
        18.000735
      ],
      [
        79.5915966,
        18.0007333
      ],
      [
        79.5915505,
        18.000705
      ],
      [
        79.5915494,
        18.0007066
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915459,
        18.0008109
      ],
      [
        79.5915661,
        18.0007808
      ],
      [
        79.5915642,
        18.0007796
      ],
      [
        79.591544,
        18.0008097
      ],
      [
        79.5915459,
        18.0008109
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915768,
        18.0007648
      ],
      [
        79.591597,
        18.0007348
      ],
      [
        79.5915951,
        18.0007336
      ],
      [
        79.5915749,
        18.0007637
      ],
      [
        79.5915768,
        18.0007648
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5915494,
        18.0007066
      ],
      [
        79.5915955,
        18.000735
      ],
      [
        79.5915966,
        18.0007333
      ],
      [
        79.5915505,
        18.000705
      ],
      [
        79.5915494,
        18.0007066
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591603,
        18.0006267
      ],
      [
        79.5916491,
        18.0006551
      ],
      [
        79.5916502,
        18.0006534
      ],
      [
        79.5916041,
        18.0006251
      ],
      [
        79.591603,
        18.0006267
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591597,
        18.0007348
      ],
      [
        79.5916184,
        18.0007028
      ],
      [
        79.5916165,
        18.0007016
      ],
      [
        79.5915951,
        18.0007336
      ],
      [
        79.591597,
        18.0007348
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916292,
        18.0006868
      ],
      [
        79.5916506,
        18.0006549
      ],
      [
        79.5916487,
        18.0006537
      ],
      [
        79.5916273,
        18.0006857
      ],
      [
        79.5916292,
        18.0006868
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591603,
        18.0006267
      ],
      [
        79.5916571,
        18.00066
      ],
      [
        79.5916582,
        18.0006583
      ],
      [
        79.5916041,
        18.0006251
      ],
      [
        79.591603,
        18.0006267
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916541,
        18.0005507
      ],
      [
        79.5917081,
        18.0005839
      ],
      [
        79.5917093,
        18.0005822
      ],
      [
        79.5916552,
        18.000549
      ],
      [
        79.5916541,
        18.0005507
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916586,
        18.0006598
      ],
      [
        79.5916787,
        18.0006297
      ],
      [
        79.5916768,
        18.0006285
      ],
      [
        79.5916567,
        18.0006586
      ],
      [
        79.5916586,
        18.0006598
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916895,
        18.0006137
      ],
      [
        79.5917096,
        18.0005837
      ],
      [
        79.5917077,
        18.0005825
      ],
      [
        79.5916876,
        18.0006126
      ],
      [
        79.5916895,
        18.0006137
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917605,
        18.0005771
      ],
      [
        79.5917085,
        18.0006558
      ],
      [
        79.5917103,
        18.0006569
      ],
      [
        79.5917623,
        18.0005781
      ],
      [
        79.5917605,
        18.0005771
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5919002,
        18.0006617
      ],
      [
        79.5918483,
        18.0007404
      ],
      [
        79.59185,
        18.0007415
      ],
      [
        79.591902,
        18.0006627
      ],
      [
        79.5919002,
        18.0006617
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917088,
        18.0006573
      ],
      [
        79.5917256,
        18.0006674
      ],
      [
        79.5917268,
        18.0006656
      ],
      [
        79.59171,
        18.0006555
      ],
      [
        79.5917088,
        18.0006573
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917423,
        18.0006776
      ],
      [
        79.5918485,
        18.0007419
      ],
      [
        79.5918497,
        18.0007401
      ],
      [
        79.5917436,
        18.0006758
      ],
      [
        79.5917423,
        18.0006776
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914576,
        18.0010753
      ],
      [
        79.5914392,
        18.0011038
      ],
      [
        79.591441,
        18.0011048
      ],
      [
        79.5914594,
        18.0010763
      ],
      [
        79.5914576,
        18.0010753
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.59155,
        18.00113
      ],
      [
        79.5915316,
        18.0011585
      ],
      [
        79.5915334,
        18.0011595
      ],
      [
        79.5915518,
        18.0011311
      ],
      [
        79.59155,
        18.00113
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914395,
        18.0011052
      ],
      [
        79.5914773,
        18.0011276
      ],
      [
        79.5914785,
        18.0011257
      ],
      [
        79.5914407,
        18.0011034
      ],
      [
        79.5914395,
        18.0011052
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5914941,
        18.0011376
      ],
      [
        79.5915319,
        18.0011599
      ],
      [
        79.5915331,
        18.0011581
      ],
      [
        79.5914953,
        18.0011357
      ],
      [
        79.5914941,
        18.0011376
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916025,
        18.0008563
      ],
      [
        79.5915827,
        18.0008861
      ],
      [
        79.5915845,
        18.0008871
      ],
      [
        79.5916042,
        18.0008573
      ],
      [
        79.5916025,
        18.0008563
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5917118,
        18.0009226
      ],
      [
        79.591692,
        18.0009524
      ],
      [
        79.5916938,
        18.0009535
      ],
      [
        79.5917135,
        18.0009237
      ],
      [
        79.5917118,
        18.0009226
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591583,
        18.0008875
      ],
      [
        79.5916052,
        18.000901
      ],
      [
        79.5916065,
        18.0008992
      ],
      [
        79.5915842,
        18.0008857
      ],
      [
        79.591583,
        18.0008875
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591622,
        18.0009112
      ],
      [
        79.5916533,
        18.0009302
      ],
      [
        79.5916546,
        18.0009284
      ],
      [
        79.5916232,
        18.0009094
      ],
      [
        79.591622,
        18.0009112
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5916701,
        18.0009404
      ],
      [
        79.5916923,
        18.0009539
      ],
      [
        79.5916935,
        18.000952
      ],
      [
        79.5916713,
        18.0009385
      ],
      [
        79.5916701,
        18.0009404
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591064,
        18.0016654
      ],
      [
        79.5910765,
        18.001696
      ],
      [
        79.5910785,
        18.0016952
      ],
      [
        79.591066,
        18.0016646
      ],
      [
        79.591064,
        18.0016654
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5913093,
        18.0018501
      ],
      [
        79.5912969,
        18.0018305
      ],
      [
        79.5912951,
        18.0018315
      ],
      [
        79.5913075,
        18.0018511
      ],
      [
        79.5913093,
        18.0018501
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5912789,
        18.0018015
      ],
      [
        79.5912529,
        18.0017595
      ],
      [
        79.5912511,
        18.0017605
      ],
      [
        79.5912771,
        18.0018025
      ],
      [
        79.5912789,
        18.0018015
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5914209,
        18.0017885
      ],
      [
        79.5913644,
        18.0016941
      ],
      [
        79.5913626,
        18.0016951
      ],
      [
        79.5914191,
        18.0017895
      ],
      [
        79.5914209,
        18.0017885
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5915329,
        18.0017205
      ],
      [
        79.5915199,
        18.0016985
      ],
      [
        79.5915181,
        18.0016995
      ],
      [
        79.5915311,
        18.0017215
      ],
      [
        79.5915329,
        18.0017205
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5915029,
        18.0016696
      ],
      [
        79.5914807,
        18.0016271
      ],
      [
        79.5914789,
        18.0016279
      ],
      [
        79.5915011,
        18.0016704
      ],
      [
        79.5915029,
        18.0016696
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5911262,
        18.0011791
      ],
      [
        79.5911352,
        18.0011896
      ],
      [
        79.5911368,
        18.0011884
      ],
      [
        79.5911278,
        18.0011779
      ],
      [
        79.5911262,
        18.0011791
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910864,
        18.0012002
      ],
      [
        79.5909955,
        18.0012587
      ],
      [
        79.5909967,
        18.0012603
      ],
      [
        79.5910876,
        18.0012018
      ],
      [
        79.5910864,
        18.0012002
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5909026,
        18.0014142
      ],
      [
        79.5909247,
        18.0013947
      ],
      [
        79.5909233,
        18.0013933
      ],
      [
        79.5909012,
        18.0014128
      ],
      [
        79.5909026,
        18.0014142
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5909426,
        18.0013798
      ],
      [
        79.5909746,
        18.0013568
      ],
      [
        79.5909734,
        18.0013552
      ],
      [
        79.5909414,
        18.0013782
      ],
      [
        79.5909426,
        18.0013798
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.590975,
        18.0013556
      ],
      [
        79.590957,
        18.0013116
      ],
      [
        79.590955,
        18.0013124
      ],
      [
        79.590973,
        18.0013564
      ],
      [
        79.590975,
        18.0013556
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5909746,
        18.0013568
      ],
      [
        79.5910106,
        18.0013318
      ],
      [
        79.5910094,
        18.0013302
      ],
      [
        79.5909734,
        18.0013552
      ],
      [
        79.5909746,
        18.0013568
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910326,
        18.0013158
      ],
      [
        79.5910506,
        18.0013028
      ],
      [
        79.5910494,
        18.0013012
      ],
      [
        79.5910314,
        18.0013142
      ],
      [
        79.5910326,
        18.0013158
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910509,
        18.0013015
      ],
      [
        79.5910339,
        18.0012745
      ],
      [
        79.5910321,
        18.0012755
      ],
      [
        79.5910491,
        18.0013025
      ],
      [
        79.5910509,
        18.0013015
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910336,
        18.0012758
      ],
      [
        79.5910786,
        18.0012468
      ],
      [
        79.5910774,
        18.0012452
      ],
      [
        79.5910324,
        18.0012742
      ],
      [
        79.5910336,
        18.0012758
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910506,
        18.0013028
      ],
      [
        79.5910936,
        18.0012738
      ],
      [
        79.5910924,
        18.0012722
      ],
      [
        79.5910494,
        18.0013012
      ],
      [
        79.5910506,
        18.0013028
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910771,
        18.0012466
      ],
      [
        79.5910841,
        18.0012566
      ],
      [
        79.5910859,
        18.0012554
      ],
      [
        79.5910789,
        18.0012454
      ],
      [
        79.5910771,
        18.0012466
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.590673,
        18.0017459
      ],
      [
        79.590673,
        18.0016884
      ],
      [
        79.590671,
        18.0016884
      ],
      [
        79.590671,
        18.0017459
      ],
      [
        79.590673,
        18.0017459
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590883,
        18.0017246
      ],
      [
        79.590883,
        18.0016671
      ],
      [
        79.590881,
        18.0016671
      ],
      [
        79.590881,
        18.0017246
      ],
      [
        79.590883,
        18.0017246
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590938,
        18.0017191
      ],
      [
        79.590938,
        18.0016616
      ],
      [
        79.590936,
        18.0016616
      ],
      [
        79.590936,
        18.0017191
      ],
      [
        79.590938,
        18.0017191
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590991,
        18.0017137
      ],
      [
        79.590991,
        18.0016562
      ],
      [
        79.590989,
        18.0016562
      ],
      [
        79.590989,
        18.0017137
      ],
      [
        79.590991,
        18.0017137
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5902651,
        18.0017306
      ],
      [
        79.5905621,
        18.0017005
      ],
      [
        79.5905619,
        18.0016985
      ],
      [
        79.5902649,
        18.0017286
      ],
      [
        79.5902651,
        18.0017306
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5905861,
        18.0016981
      ],
      [
        79.5906721,
        18.0016894
      ],
      [
        79.5906719,
        18.0016874
      ],
      [
        79.5905859,
        18.0016961
      ],
      [
        79.5905861,
        18.0016981
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5906721,
        18.0016894
      ],
      [
        79.5908061,
        18.0016758
      ],
      [
        79.5908059,
        18.0016738
      ],
      [
        79.5906719,
        18.0016874
      ],
      [
        79.5906721,
        18.0016894
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5908321,
        18.0016732
      ],
      [
        79.5908821,
        18.0016681
      ],
      [
        79.5908819,
        18.0016661
      ],
      [
        79.5908319,
        18.0016712
      ],
      [
        79.5908321,
        18.0016732
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5908821,
        18.0016681
      ],
      [
        79.5908981,
        18.0016665
      ],
      [
        79.5908979,
        18.0016645
      ],
      [
        79.5908819,
        18.0016661
      ],
      [
        79.5908821,
        18.0016681
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5909181,
        18.0016645
      ],
      [
        79.5909371,
        18.0016626
      ],
      [
        79.5909369,
        18.0016606
      ],
      [
        79.5909179,
        18.0016625
      ],
      [
        79.5909181,
        18.0016645
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5909371,
        18.0016626
      ],
      [
        79.5909511,
        18.0016611
      ],
      [
        79.5909509,
        18.0016591
      ],
      [
        79.5909369,
        18.0016606
      ],
      [
        79.5909371,
        18.0016626
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5909711,
        18.0016591
      ],
      [
        79.5909901,
        18.0016572
      ],
      [
        79.5909899,
        18.0016552
      ],
      [
        79.5909709,
        18.0016571
      ],
      [
        79.5909711,
        18.0016591
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5909889,
        18.001657
      ],
      [
        79.5910159,
        18.00166
      ],
      [
        79.5910161,
        18.001658
      ],
      [
        79.5909891,
        18.001655
      ],
      [
        79.5909889,
        18.001657
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5910359,
        18.001663
      ],
      [
        79.5910649,
        18.001666
      ],
      [
        79.5910651,
        18.001664
      ],
      [
        79.5910361,
        18.001661
      ],
      [
        79.5910359,
        18.001663
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.590743,
        18.0013794
      ],
      [
        79.590749,
        18.0014252
      ],
      [
        79.590751,
        18.0014249
      ],
      [
        79.590745,
        18.0013791
      ],
      [
        79.590743,
        18.0013794
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590857,
        18.0013675
      ],
      [
        79.590863,
        18.0014133
      ],
      [
        79.590865,
        18.001413
      ],
      [
        79.590859,
        18.0013673
      ],
      [
        79.590857,
        18.0013675
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.590896,
        18.0013641
      ],
      [
        79.590901,
        18.0014121
      ],
      [
        79.590903,
        18.0014119
      ],
      [
        79.590898,
        18.0013639
      ],
      [
        79.590896,
        18.0013641
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5907501,
        18.001426
      ],
      [
        79.5907941,
        18.0014215
      ],
      [
        79.5907939,
        18.0014195
      ],
      [
        79.5907499,
        18.001424
      ],
      [
        79.5907501,
        18.001426
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5908161,
        18.0014192
      ],
      [
        79.5908641,
        18.0014142
      ],
      [
        79.5908639,
        18.0014122
      ],
      [
        79.5908159,
        18.0014172
      ],
      [
        79.5908161,
        18.0014192
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5908641,
        18.0014142
      ],
      [
        79.5908731,
        18.0014132
      ],
      [
        79.5908729,
        18.0014112
      ],
      [
        79.5908639,
        18.0014122
      ],
      [
        79.5908641,
        18.0014142
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.5908931,
        18.0014112
      ],
      [
        79.5909021,
        18.0014102
      ],
      [
        79.5909019,
        18.0014082
      ],
      [
        79.5908929,
        18.0014092
      ],
      [
        79.5908931,
        18.0014112
      ]
    ],
    "color": "#c9bca4",
    "height": 2.85
  },
  {
    "coords": [
      [
        79.591068,
        18.001477
      ],
      [
        79.59118,
        18.001476
      ],
      [
        79.59118,
        18.001474
      ],
      [
        79.591068,
        18.001475
      ],
      [
        79.591068,
        18.001477
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.591069,
        18.0014758
      ],
      [
        79.591061,
        18.0014278
      ],
      [
        79.591059,
        18.0014282
      ],
      [
        79.591067,
        18.0014762
      ],
      [
        79.591069,
        18.0014758
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.591057,
        18.0014059
      ],
      [
        79.591051,
        18.0013539
      ],
      [
        79.591049,
        18.0013541
      ],
      [
        79.591055,
        18.0014061
      ],
      [
        79.591057,
        18.0014059
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.59105,
        18.001355
      ],
      [
        79.591072,
        18.001354
      ],
      [
        79.591072,
        18.001352
      ],
      [
        79.59105,
        18.001353
      ],
      [
        79.59105,
        18.001355
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.591092,
        18.001353
      ],
      [
        79.591112,
        18.001353
      ],
      [
        79.591112,
        18.001351
      ],
      [
        79.591092,
        18.001351
      ],
      [
        79.591092,
        18.001353
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.591083,
        18.0012072
      ],
      [
        79.591092,
        18.0012462
      ],
      [
        79.591094,
        18.0012458
      ],
      [
        79.591085,
        18.0012068
      ],
      [
        79.591083,
        18.0012072
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  },
  {
    "coords": [
      [
        79.5902006,
        18.001798
      ],
      [
        79.5910099,
        18.0017161
      ],
      [
        79.5910095,
        18.0017133
      ],
      [
        79.5902002,
        18.0017952
      ],
      [
        79.5902006,
        18.001798
      ]
    ],
    "color": "#e5dac5",
    "height": 3.15
  }
],
  corridorLines: [
  [
    [
      79.5901714,
      18.0014721
    ],
    [
      79.5902451,
      18.0014875
    ]
  ],
  [
    [
      79.5902451,
      18.0014875
    ],
    [
      79.5902413,
      18.0015897
    ]
  ],
  [
    [
      79.5902413,
      18.0015897
    ],
    [
      79.5902508,
      18.0017046
    ]
  ],
  [
    [
      79.5902508,
      18.0017046
    ],
    [
      79.5903707,
      18.0017046
    ]
  ],
  [
    [
      79.5903707,
      18.0017046
    ],
    [
      79.5905313,
      18.0016892
    ]
  ],
  [
    [
      79.5902451,
      18.0014875
    ],
    [
      79.5903755,
      18.0014785
    ]
  ],
  [
    [
      79.5903755,
      18.0014785
    ],
    [
      79.5905342,
      18.0014604
    ]
  ],
  [
    [
      79.5905313,
      18.0016892
    ],
    [
      79.5905313,
      18.0015807
    ]
  ],
  [
    [
      79.5905313,
      18.0015807
    ],
    [
      79.5905342,
      18.0014604
    ]
  ],
  [
    [
      79.5905371,
      18.0014141
    ],
    [
      79.5905342,
      18.0014604
    ]
  ],
  [
    [
      79.5905313,
      18.0016892
    ],
    [
      79.5906588,
      18.0016775
    ]
  ],
  [
    [
      79.5906588,
      18.0016775
    ],
    [
      79.5908081,
      18.0016621
    ]
  ],
  [
    [
      79.5905342,
      18.0014604
    ],
    [
      79.5906636,
      18.0014387
    ]
  ],
  [
    [
      79.5906636,
      18.0014387
    ],
    [
      79.5908081,
      18.0014332
    ]
  ],
  [
    [
      79.5908081,
      18.0016621
    ],
    [
      79.5908081,
      18.0015355
    ]
  ],
  [
    [
      79.5908081,
      18.0015355
    ],
    [
      79.5908081,
      18.0014332
    ]
  ],
  [
    [
      79.5908081,
      18.0016621
    ],
    [
      79.590945,
      18.001648
    ]
  ],
  [
    [
      79.590945,
      18.001648
    ],
    [
      79.5910858,
      18.0016196
    ]
  ],
  [
    [
      79.5908081,
      18.0014332
    ],
    [
      79.590928,
      18.0014025
    ]
  ],
  [
    [
      79.590928,
      18.0014025
    ],
    [
      79.591045,
      18.001355
    ]
  ],
  [
    [
      79.5910858,
      18.0016196
    ],
    [
      79.591026,
      18.00142
    ]
  ],
  [
    [
      79.591026,
      18.00142
    ],
    [
      79.591045,
      18.001355
    ]
  ],
  [
    [
      79.591109,
      18.001202
    ],
    [
      79.591146,
      18.001252
    ]
  ],
  [
    [
      79.591146,
      18.001252
    ],
    [
      79.591096,
      18.001285
    ]
  ],
  [
    [
      79.591096,
      18.001285
    ],
    [
      79.591045,
      18.001355
    ]
  ],
  [
    [
      79.5910858,
      18.0016196
    ],
    [
      79.5911642,
      18.0016757
    ]
  ],
  [
    [
      79.5911642,
      18.0016757
    ],
    [
      79.5912492,
      18.0018096
    ]
  ],
  [
    [
      79.5912492,
      18.0018096
    ],
    [
      79.5912859,
      18.0018503
    ]
  ],
  [
    [
      79.5915042,
      18.0016621
    ],
    [
      79.5915371,
      18.0016991
    ]
  ],
  [
    [
      79.591146,
      18.001252
    ],
    [
      79.591287,
      18.0012912
    ]
  ],
  [
    [
      79.591287,
      18.0012912
    ],
    [
      79.5914098,
      18.0014151
    ]
  ],
  [
    [
      79.5914098,
      18.0014151
    ],
    [
      79.5914315,
      18.0015083
    ]
  ],
  [
    [
      79.5914315,
      18.0015083
    ],
    [
      79.5914759,
      18.0015807
    ]
  ],
  [
    [
      79.5914759,
      18.0015807
    ],
    [
      79.5915042,
      18.0016621
    ]
  ],
  [
    [
      79.591287,
      18.0012912
    ],
    [
      79.5912615,
      18.0012161
    ]
  ],
  [
    [
      79.5914098,
      18.0014151
    ],
    [
      79.5914919,
      18.0013636
    ]
  ],
  [
    [
      79.5914919,
      18.0013636
    ],
    [
      79.591542,
      18.0012912
    ]
  ],
  [
    [
      79.591542,
      18.0012912
    ],
    [
      79.5915864,
      18.0012279
    ]
  ],
  [
    [
      79.5915864,
      18.0012279
    ],
    [
      79.5916128,
      18.0011736
    ]
  ],
  [
    [
      79.591287,
      18.0012912
    ],
    [
      79.5912615,
      18.0012161
    ]
  ],
  [
    [
      79.5912615,
      18.0012161
    ],
    [
      79.5913153,
      18.0011284
    ]
  ],
  [
    [
      79.5913153,
      18.0011284
    ],
    [
      79.591388,
      18.0010497
    ]
  ],
  [
    [
      79.5916128,
      18.0011736
    ],
    [
      79.5914919,
      18.0011166
    ]
  ],
  [
    [
      79.5914919,
      18.0011166
    ],
    [
      79.591388,
      18.0010497
    ]
  ],
  [
    [
      79.5916128,
      18.0011736
    ],
    [
      79.5916553,
      18.0011103
    ]
  ],
  [
    [
      79.5916553,
      18.0011103
    ],
    [
      79.5917215,
      18.0010198
    ]
  ],
  [
    [
      79.5917215,
      18.0010198
    ],
    [
      79.5917432,
      18.0009655
    ]
  ],
  [
    [
      79.591388,
      18.0010497
    ],
    [
      79.591457,
      18.0009384
    ]
  ],
  [
    [
      79.591457,
      18.0009384
    ],
    [
      79.5915392,
      18.0008389
    ]
  ],
  [
    [
      79.5915014,
      18.0007964
    ],
    [
      79.5915392,
      18.0008389
    ]
  ],
  [
    [
      79.5917432,
      18.0009655
    ],
    [
      79.591627,
      18.0009022
    ]
  ],
  [
    [
      79.591627,
      18.0009022
    ],
    [
      79.5915392,
      18.0008389
    ]
  ],
  [
    [
      79.5917432,
      18.0009655
    ],
    [
      79.5918065,
      18.0008841
    ]
  ],
  [
    [
      79.5918065,
      18.0008841
    ],
    [
      79.5918471,
      18.0008027
    ]
  ],
  [
    [
      79.5918471,
      18.0008027
    ],
    [
      79.5917262,
      18.0006987
    ]
  ],
  [
    [
      79.5917262,
      18.0006987
    ],
    [
      79.5916619,
      18.000676
    ]
  ],
  [
    [
      79.5916619,
      18.000676
    ],
    [
      79.591592,
      18.0007602
    ]
  ],
  [
    [
      79.591592,
      18.0007602
    ],
    [
      79.5915392,
      18.0008389
    ]
  ],
  [
    [
      79.591146,
      18.001252
    ],
    [
      79.5911708,
      18.0012975
    ]
  ],
  [
    [
      79.5906588,
      18.0016775
    ],
    [
      79.5906664,
      18.0016286
    ]
  ],
  [
    [
      79.5916553,
      18.0011103
    ],
    [
      79.5916317,
      18.0010804
    ]
  ]
],
  barrierLines: [],
};

export function isPointInsidePolygon(
  lng: number,
  lat: number,
  ring: ReadonlyArray<readonly [number, number]>
): boolean {
  let inside = false;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    if ((y1 > lat) !== (y2 > lat) && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1 || 1e-12) + x1) {
      inside = !inside;
    }
  }
  return inside;
}

export function isPointNearMainBldg(lat: number, lng: number): boolean {
  return (
    isPointInsidePolygon(lng, lat, MAIN_BLDG_OUTER_RING) &&
    !MAIN_BLDG_COURTYARD_HOLES.some((hole) => isPointInsidePolygon(lng, lat, hole))
  );
}
