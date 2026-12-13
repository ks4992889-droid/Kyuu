export const TRACKS = [
  {
    id: 'neon_city',
    name: 'NEON CITY',
    subtitle: 'Cyber-Metropolis Wet Expressway',
    lengthLabel: '3.1 KM',
    roadHalfWidth: 10.5,
    lapsDefault: 2,
    defaultTime: 'night',
    skyTop: '#040814',
    skyBottom: '#131d36',
    fogColor: '#0a1020',
    fogDensity: 0.0020,
    asphaltColor: '#111620',
    asphaltRoughness: 0.20,
    asphaltMetalness: 0.34,
    accentPrimary: '#00e5ff',
    accentSecondary: '#9d4edd',
    ambientIntensity: 1.0,
    sunColor: '#98c1ff',
    sunIntensity: 1.2,
    environmentType: 'city',
    controlPoints: [
      [0, 0, 0],
      [0, 0, -140],
      [25, 2, -280],
      [115, 6, -380],
      [250, 9, -410],
      [390, 5, -360],
      [475, 0, -245],
      [485, 0, -90],
      [415, 3, 45],
      [300, 10, 125],
      [175, 11, 185],
      [60, 5, 175],
      [-5, 0, 105]
    ],
    tunnels: [
      { startT: 0.14, endT: 0.23 },
      { startT: 0.62, endT: 0.70 }
    ],
    bridges: [
      { startT: 0.30, endT: 0.42 },
      { startT: 0.74, endT: 0.85 }
    ],
    ramps: [
      { t: 0.08, offset: 0, length: 16, height: 2.35 },
      { t: 0.49, offset: -3.0, length: 17, height: 2.6 },
      { t: 0.89, offset: 2.8, length: 16, height: 2.45 }
    ]
  },
  {
    id: 'mountain_highway',
    name: 'MOUNTAIN HIGHWAY',
    subtitle: 'Alpine Ridge & Sunset Canyon Pass',
    lengthLabel: '3.4 KM',
    roadHalfWidth: 10.5,
    lapsDefault: 2,
    defaultTime: 'sunset',
    skyTop: '#16233d',
    skyBottom: '#ea7b3a',
    fogColor: '#342c3e',
    fogDensity: 0.00145,
    asphaltColor: '#22262e',
    asphaltRoughness: 0.54,
    asphaltMetalness: 0.10,
    accentPrimary: '#38bdf8',
    accentSecondary: '#f59e0b',
    ambientIntensity: 1.12,
    sunColor: '#ffc999',
    sunIntensity: 1.85,
    environmentType: 'mountain',
    controlPoints: [
      [0, 0, 0],
      [0, 3, -155],
      [45, 14, -305],
      [155, 26, -405],
      [310, 32, -415],
      [445, 24, -320],
      [505, 11, -170],
      [460, 2, -20],
      [345, 8, 95],
      [215, 18, 175],
      [95, 12, 200],
      [-5, 3, 120]
    ],
    tunnels: [
      { startT: 0.25, endT: 0.35 }
    ],
    bridges: [
      { startT: 0.54, endT: 0.66 },
      { startT: 0.80, endT: 0.89 }
    ],
    ramps: [
      { t: 0.11, offset: 2.5, length: 16, height: 2.4 },
      { t: 0.46, offset: 0, length: 18, height: 2.8 },
      { t: 0.92, offset: -2.5, length: 16, height: 2.4 }
    ]
  },
  {
    id: 'night_circuit',
    name: 'NIGHT CIRCUIT',
    subtitle: 'Floodlit Grand Prix Speedway',
    lengthLabel: '3.6 KM',
    roadHalfWidth: 11.2,
    lapsDefault: 2,
    defaultTime: 'night',
    skyTop: '#050a18',
    skyBottom: '#172544',
    fogColor: '#0c1428',
    fogDensity: 0.0016,
    asphaltColor: '#161a24',
    asphaltRoughness: 0.34,
    asphaltMetalness: 0.18,
    accentPrimary: '#00e5ff',
    accentSecondary: '#ef4444',
    ambientIntensity: 1.15,
    sunColor: '#cbd5e1',
    sunIntensity: 1.45,
    environmentType: 'circuit',
    controlPoints: [
      [0, 0, 0],
      [0, 0, -180],
      [40, 2, -340],
      [175, 4, -430],
      [350, 2, -410],
      [480, 0, -290],
      [510, 0, -120],
      [420, 4, 25],
      [295, 6, 85],
      [210, 2, 165],
      [95, 0, 190],
      [-5, 0, 120]
    ],
    tunnels: [],
    bridges: [
      { startT: 0.33, endT: 0.44 }
    ],
    ramps: [
      { t: 0.16, offset: -2.8, length: 16, height: 2.1 },
      { t: 0.68, offset: 2.8, length: 17, height: 2.3 }
    ]
  },
  {
    id: 'futuristic_tunnel',
    name: 'FUTURISTIC TUNNEL',
    subtitle: 'Hyper-Loop Neon Conduit & Skybridge',
    lengthLabel: '3.2 KM',
    roadHalfWidth: 10.6,
    lapsDefault: 2,
    defaultTime: 'night',
    skyTop: '#040814',
    skyBottom: '#16203d',
    fogColor: '#091022',
    fogDensity: 0.0018,
    asphaltColor: '#0f1522',
    asphaltRoughness: 0.15,
    asphaltMetalness: 0.44,
    accentPrimary: '#00e5ff',
    accentSecondary: '#a855f7',
    ambientIntensity: 1.08,
    sunColor: '#a5f3fc',
    sunIntensity: 1.25,
    environmentType: 'tunnel',
    controlPoints: [
      [0, 0, 0],
      [0, -2, -165],
      [55, -5, -315],
      [185, -3, -405],
      [345, 3, -395],
      [465, 9, -280],
      [495, 6, -120],
      [425, 0, 35],
      [300, -4, 130],
      [165, -2, 185],
      [45, 0, 155],
      [-5, 0, 95]
    ],
    tunnels: [
      { startT: 0.05, endT: 0.36 },
      { startT: 0.48, endT: 0.78 },
      { startT: 0.86, endT: 0.96 }
    ],
    bridges: [
      { startT: 0.37, endT: 0.47 }
    ],
    ramps: [
      { t: 0.22, offset: 0, length: 16, height: 2.2 },
      { t: 0.62, offset: -2.6, length: 17, height: 2.4 },
      { t: 0.90, offset: 2.6, length: 16, height: 2.2 }
    ]
  },
  {
    id: 'coastal_highway',
    name: 'COASTAL HIGHWAY',
    subtitle: 'Sunset Oceanfront Expressway',
    lengthLabel: '3.3 KM',
    roadHalfWidth: 10.8,
    lapsDefault: 2,
    defaultTime: 'sunset',
    skyTop: '#182442',
    skyBottom: '#f97316',
    fogColor: '#3a3450',
    fogDensity: 0.0014,
    asphaltColor: '#1f232c',
    asphaltRoughness: 0.44,
    asphaltMetalness: 0.14,
    accentPrimary: '#00e5ff',
    accentSecondary: '#fb923c',
    ambientIntensity: 1.12,
    sunColor: '#ffb26b',
    sunIntensity: 1.85,
    environmentType: 'coastal',
    controlPoints: [
      [0, 2, 0],
      [15, 2, -165],
      [80, 5, -315],
      [205, 9, -410],
      [365, 8, -420],
      [495, 4, -325],
      [530, 2, -165],
      [470, 5, -15],
      [365, 11, 105],
      [225, 10, 175],
      [90, 6, 170],
      [-10, 2, 105]
    ],
    tunnels: [
      { startT: 0.71, endT: 0.79 }
    ],
    bridges: [
      { startT: 0.22, endT: 0.36 },
      { startT: 0.48, endT: 0.59 }
    ],
    ramps: [
      { t: 0.09, offset: 0, length: 17, height: 2.5 },
      { t: 0.42, offset: -3.2, length: 18, height: 2.7 },
      { t: 0.87, offset: 3.0, length: 16, height: 2.45 }
    ]
  }
];

export function getTrackById(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}
