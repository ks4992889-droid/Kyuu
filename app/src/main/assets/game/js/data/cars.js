export const PAINT_COLORS = [
  { id: 'cyan_pulse', name: 'Electric Cyan', hex: '#00c8ff' },
  { id: 'obsidian', name: 'Obsidian Black', hex: '#141923' },
  { id: 'silver_alloy', name: 'Liquid Silver', hex: '#c8d2e0' },
  { id: 'neon_violet', name: 'Neon Violet', hex: '#7b2cbf' },
  { id: 'crimson_gt', name: 'Apex Crimson', hex: '#d90429' },
  { id: 'solar_gold', name: 'Solar Amber', hex: '#ffb703' },
  { id: 'arctic_white', name: 'Glacier White', hex: '#edf2f4' },
  { id: 'emerald_rs', name: 'Track Emerald', hex: '#06d6a0' },
  { id: 'cobalt_spec', name: 'Cobalt Blue', hex: '#2563eb' },
  { id: 'graphite', name: 'Gunmetal Grey', hex: '#495057' }
];

export const PAINT_FINISHES = [
  { id: 'metallic', name: 'Metallic', metalness: 0.85, roughness: 0.18, clearcoat: 0.9 },
  { id: 'gloss', name: 'Gloss', metalness: 0.35, roughness: 0.1, clearcoat: 1.0 },
  { id: 'matte', name: 'Matte', metalness: 0.25, roughness: 0.62, clearcoat: 0.05 }
];

export const RIM_STYLES = [
  { id: 'turbine_alloy', name: 'Turbine X-Blade' },
  { id: 'five_spoke', name: '5-Spoke Blade' },
  { id: 'mesh_gt', name: '10-Spoke GT' },
  { id: 'turbofan', name: 'Aero Turbofan' },
  { id: 'deep_dish', name: 'Deep-Dish Drift' }
];

export const SPOILER_STYLES = [
  { id: 'stock', name: 'Factory Aero' },
  { id: 'street', name: 'Street Lip' },
  { id: 'gt_wing', name: 'GT Carbon Wing' },
  { id: 'swan_neck', name: 'Dual Swan-Neck' }
];

export const DECAL_STYLES = [
  { id: 'none', name: 'Clean' },
  { id: 'twin_stripe', name: 'Center Twin' },
  { id: 'side_slash', name: 'Aero Slash' },
  { id: 'apex_livery', name: 'Apex Works' }
];

export const UPGRADE_KEYS = [
  { id: 'engine', name: 'Engine', desc: '+Top Speed & Power' },
  { id: 'turbo', name: 'Turbo', desc: '+Acceleration Surge' },
  { id: 'nitro', name: 'Nitro', desc: '+Boost Force & Capacity' },
  { id: 'handling', name: 'Handling', desc: '+Turn Response & Stability' },
  { id: 'brakes', name: 'Brakes', desc: '+Stopping Bite' },
  { id: 'tyres', name: 'Tyres', desc: '+Corner Grip & Drift Control' }
];

export const CARS = [
  {
    id: 'neon_x_one',
    name: 'NEON X-ONE',
    carClass: 'FLAGSHIP HYPERCAR',
    desc: 'Wide, low liquid-silver flagship hypercar with electric-blue C-blades, dihedral butterfly doors, quad titanium exhausts, and active carbon aero.',
    price: 0,
    unlockedByDefault: true,
    defaultColor: '#c8d2e0',
    defaultSpoiler: 'swan_neck',
    defaultRims: 'turbine_alloy',
    bodyStyle: 'xone',
    exhaustCount: 4,
    soundProfile: { baseHz: 60, maxHz: 295, wave: 'sawtooth', harmonic: 1.85, turbo: 1.25 },
    dimensions: { length: 4.74, width: 2.12, height: 1.07, wheelRadius: 0.37, wheelWidth: 0.31 },
    stats: {
      topSpeedKmh: 348,
      accel: 0.84,
      handling: 0.83,
      braking: 0.84,
      grip: 0.84,
      driftFactor: 0.80,
      nitroPower: 0.85,
      weightKg: 1320
    }
  },
  {
    id: 'kuro_s15',
    name: 'KURO S15 SPEC',
    carClass: 'A-CLASS DRIFT COUPE',
    desc: 'Widebody Japanese drift machine with deep-dish rims and razor-sharp slide balance.',
    price: 2200,
    unlockedByDefault: false,
    defaultColor: '#7b2cbf',
    defaultSpoiler: 'gt_wing',
    defaultRims: 'deep_dish',
    bodyStyle: 's15',
    exhaustCount: 2,
    soundProfile: { baseHz: 62, maxHz: 268, wave: 'sawtooth', harmonic: 2.0, turbo: 1.25 },
    dimensions: { length: 4.46, width: 1.98, height: 1.22, wheelRadius: 0.35, wheelWidth: 0.27 },
    stats: {
      topSpeedKmh: 298,
      accel: 0.74,
      handling: 0.84,
      braking: 0.75,
      grip: 0.71,
      driftFactor: 0.96,
      nitroPower: 0.74,
      weightKg: 1290
    }
  },
  {
    id: 'titan_v8',
    name: 'TITAN V8 APEX',
    carClass: 'S-CLASS MUSCLE SUPERCAR',
    desc: 'Broad-shouldered V8 powerhouse with massive rear tyres and relentless launch torque.',
    price: 3800,
    unlockedByDefault: false,
    defaultColor: '#d90429',
    defaultSpoiler: 'street',
    defaultRims: 'five_spoke',
    bodyStyle: 'titan',
    exhaustCount: 4,
    soundProfile: { baseHz: 42, maxHz: 190, wave: 'square', harmonic: 1.25, turbo: 0.65 },
    dimensions: { length: 4.72, width: 2.08, height: 1.24, wheelRadius: 0.38, wheelWidth: 0.32 },
    stats: {
      topSpeedKmh: 330,
      accel: 0.87,
      handling: 0.70,
      braking: 0.74,
      grip: 0.73,
      driftFactor: 0.83,
      nitroPower: 0.80,
      weightKg: 1620
    }
  },
  {
    id: 'sovereign_v12',
    name: 'SOVEREIGN V12 GT',
    carClass: 'S-CLASS GRAND TOURER',
    desc: 'Sculpted luxury V12 grand tourer combining long-geared velocity with effortless poise.',
    price: 5500,
    unlockedByDefault: false,
    defaultColor: '#c8d2e0',
    defaultSpoiler: 'stock',
    defaultRims: 'mesh_gt',
    bodyStyle: 'sovereign',
    exhaustCount: 4,
    soundProfile: { baseHz: 52, maxHz: 285, wave: 'sawtooth', harmonic: 1.75, turbo: 0.8 },
    dimensions: { length: 4.78, width: 2.02, height: 1.20, wheelRadius: 0.37, wheelWidth: 0.28 },
    stats: {
      topSpeedKmh: 352,
      accel: 0.82,
      handling: 0.78,
      braking: 0.80,
      grip: 0.81,
      driftFactor: 0.72,
      nitroPower: 0.82,
      weightKg: 1580
    }
  },
  {
    id: 'solaris_v10',
    name: 'SOLARIS V10',
    carClass: 'S+ HYPER SUPERCAR',
    desc: 'Mid-engine wedge supercar with signature wraparound lightbar and balanced corner bite.',
    price: 7500,
    unlockedByDefault: false,
    defaultColor: '#ffb703',
    defaultSpoiler: 'street',
    defaultRims: 'mesh_gt',
    bodyStyle: 'solaris',
    exhaustCount: 2,
    soundProfile: { baseHz: 68, maxHz: 310, wave: 'sawtooth', harmonic: 2.2, turbo: 0.9 },
    dimensions: { length: 4.52, width: 2.04, height: 1.13, wheelRadius: 0.36, wheelWidth: 0.29 },
    stats: {
      topSpeedKmh: 362,
      accel: 0.89,
      handling: 0.86,
      braking: 0.85,
      grip: 0.86,
      driftFactor: 0.80,
      nitroPower: 0.85,
      weightKg: 1380
    }
  },
  {
    id: 'apex_gt3r',
    name: 'APEX GT3-R',
    carClass: 'R-CLASS TRACK RACER',
    desc: 'Full homologated endurance GT3 racer with swan-neck wing, dive planes, and razor steering.',
    price: 9800,
    unlockedByDefault: false,
    defaultColor: '#06d6a0',
    defaultSpoiler: 'swan_neck',
    defaultRims: 'turbofan',
    bodyStyle: 'gt3',
    exhaustCount: 2,
    soundProfile: { baseHz: 66, maxHz: 300, wave: 'sawtooth', harmonic: 1.9, turbo: 1.1 },
    dimensions: { length: 4.62, width: 2.08, height: 1.15, wheelRadius: 0.36, wheelWidth: 0.31 },
    stats: {
      topSpeedKmh: 368,
      accel: 0.88,
      handling: 0.95,
      braking: 0.95,
      grip: 0.95,
      driftFactor: 0.75,
      nitroPower: 0.86,
      weightKg: 1245
    }
  },
  {
    id: 'valkyrie_xzero',
    name: 'VALKYRIE X-ZERO',
    carClass: 'X-CLASS HYPERCAR',
    desc: 'Futuristic active-aero hypercar engineered around extreme nitro velocity and split-canopy downforce.',
    price: 13500,
    unlockedByDefault: false,
    defaultColor: '#2563eb',
    defaultSpoiler: 'swan_neck',
    defaultRims: 'turbofan',
    bodyStyle: 'valkyrie',
    exhaustCount: 3,
    soundProfile: { baseHz: 76, maxHz: 345, wave: 'triangle', harmonic: 2.5, turbo: 1.45 },
    dimensions: { length: 4.66, width: 2.06, height: 1.08, wheelRadius: 0.37, wheelWidth: 0.30 },
    stats: {
      topSpeedKmh: 405,
      accel: 0.95,
      handling: 0.90,
      braking: 0.91,
      grip: 0.90,
      driftFactor: 0.82,
      nitroPower: 0.99,
      weightKg: 1190
    }
  },
  {
    id: 'phantom_lmp1',
    name: 'PHANTOM LMP-1',
    carClass: 'PROTOTYPE CLASS',
    desc: 'Closed-cockpit Le Mans prototype with central shark fin, ground-effect tunnels, and unmatched high-speed grip.',
    price: 17500,
    unlockedByDefault: false,
    defaultColor: '#141923',
    defaultSpoiler: 'swan_neck',
    defaultRims: 'turbofan',
    bodyStyle: 'lmp1',
    exhaustCount: 2,
    soundProfile: { baseHz: 72, maxHz: 335, wave: 'sawtooth', harmonic: 2.35, turbo: 1.35 },
    dimensions: { length: 4.74, width: 2.05, height: 1.04, wheelRadius: 0.36, wheelWidth: 0.32 },
    stats: {
      topSpeedKmh: 418,
      accel: 0.96,
      handling: 0.97,
      braking: 0.98,
      grip: 0.99,
      driftFactor: 0.70,
      nitroPower: 0.94,
      weightKg: 980
    }
  }
];

export function getCarById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

export function computeEffectiveCarStats(car, upgradeLevels = {}) {
  const lvl = (k) => Math.max(0, Math.min(5, upgradeLevels[k] || 0));
  const topSpeedKmh = Math.round(car.stats.topSpeedKmh + lvl('engine') * 9 + lvl('nitro') * 3);
  const accel = Math.min(1.08, car.stats.accel + lvl('turbo') * 0.035 + lvl('engine') * 0.015);
  const handling = Math.min(1.08, car.stats.handling + lvl('handling') * 0.032);
  const braking = Math.min(1.08, car.stats.braking + lvl('brakes') * 0.038);
  const grip = Math.min(1.08, car.stats.grip + lvl('tyres') * 0.034);
  const nitroPower = Math.min(1.12, car.stats.nitroPower + lvl('nitro') * 0.04);
  const driftFactor = Math.min(1.05, car.stats.driftFactor + lvl('tyres') * 0.015 + lvl('handling') * 0.012);
  const pr = Math.round(
    topSpeedKmh * 1.15 +
    accel * 150 +
    handling * 130 +
    grip * 120 +
    nitroPower * 110
  );
  return {
    topSpeedKmh,
    accel,
    handling,
    braking,
    grip,
    driftFactor,
    nitroPower,
    weightKg: car.stats.weightKg,
    pr
  };
}
