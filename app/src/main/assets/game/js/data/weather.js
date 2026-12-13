export const TIME_MODES = [
  { id: 'auto', name: 'TRACK DEFAULT' },
  { id: 'day', name: 'DAYLIGHT' },
  { id: 'sunset', name: 'GOLDEN SUNSET' },
  { id: 'night', name: 'MIDNIGHT' }
];

export const WEATHER_MODES = [
  { id: 'clear', name: 'CLEAR DRY' },
  { id: 'rain', name: 'STORM RAIN' }
];

/**
 * Resolves coherent PBR lighting, sky dome, exponential fog, and wet asphalt surface
 * parameters for any track combined with Time of Day and Weather settings.
 */
export function resolveEnvironmentLighting(trackDef, timeMode = 'auto', weatherMode = 'clear') {
  const isRain = weatherMode === 'rain';
  const effectiveTime =
    timeMode !== 'auto'
      ? timeMode
      : trackDef.defaultTime || (trackDef.environmentType === 'mountain' || trackDef.environmentType === 'coastal' ? 'sunset' : 'night');

  let skyTop = trackDef.skyTop;
  let skyBottom = trackDef.skyBottom;
  let fogColor = trackDef.fogColor;
  let fogDensity = trackDef.fogDensity;
  let sunColor = trackDef.sunColor;
  let sunIntensity = trackDef.sunIntensity;
  let ambientIntensity = trackDef.ambientIntensity;
  let sunPosition = [140, 210, 120];
  let groundLightColor = 0x101828;
  let skyLightColor = 0xdbeafe;

  if (effectiveTime === 'day') {
    skyTop = '#1e4b8f';
    skyBottom = '#93c5fd';
    fogColor = isRain ? '#475569' : '#7ea8d8';
    fogDensity = isRain ? 0.0028 : 0.00105;
    sunColor = isRain ? '#cbd5e1' : '#fff7e6';
    sunIntensity = isRain ? 1.15 : 2.35;
    ambientIntensity = isRain ? 1.1 : 1.35;
    sunPosition = [160, 260, 90];
    skyLightColor = 0xe0f2fe;
    groundLightColor = 0x1f2937;
  } else if (effectiveTime === 'sunset') {
    skyTop = '#182442';
    skyBottom = '#f97316';
    fogColor = isRain ? '#332d44' : '#4a3548';
    fogDensity = isRain ? 0.0026 : 0.00145;
    sunColor = isRain ? '#e2a47c' : '#ffad66';
    sunIntensity = isRain ? 1.1 : 2.05;
    ambientIntensity = isRain ? 0.95 : 1.18;
    sunPosition = [-190, 75, -150];
    skyLightColor = 0xffcf9e;
    groundLightColor = 0x1a1426;
  } else {
    // night
    skyTop = '#040814';
    skyBottom = trackDef.environmentType === 'circuit' ? '#16213e' : '#131d36';
    fogColor = isRain ? '#09111f' : '#0b1224';
    fogDensity = isRain ? 0.0028 : 0.00185;
    sunColor = '#93c5fd';
    sunIntensity = isRain ? 0.85 : 1.25;
    ambientIntensity = isRain ? 0.88 : 1.02;
    sunPosition = [110, 190, 130];
    skyLightColor = 0x9ec5ff;
    groundLightColor = 0x0b101d;
  }

  // Rain dampens sun contrast slightly, deepens atmospheric haze, and turns asphalt mirror-slick
  const isNaturallyWet = trackDef.environmentType === 'city' || trackDef.environmentType === 'tunnel';
  const asphaltRoughness = isRain ? 0.09 : isNaturallyWet ? Math.min(0.22, trackDef.asphaltRoughness) : trackDef.asphaltRoughness;
  const asphaltMetalness = isRain ? 0.54 : isNaturallyWet ? Math.max(0.32, trackDef.asphaltMetalness) : trackDef.asphaltMetalness;
  const envMapIntensity = isRain ? 1.85 : isNaturallyWet ? 1.35 : 0.95;

  return {
    effectiveTime,
    isRain,
    rainIntensity: isRain ? 1.0 : 0.0,
    skyTop,
    skyBottom,
    fogColor,
    fogDensity,
    sunColor,
    sunIntensity,
    ambientIntensity,
    sunPosition,
    skyLightColor,
    groundLightColor,
    asphaltRoughness,
    asphaltMetalness,
    envMapIntensity
  };
}
