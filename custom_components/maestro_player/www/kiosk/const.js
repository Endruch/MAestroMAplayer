export const TAG = 'maestro-kiosk';

export const SKINS = ['cassette'];

export const ORIENTATIONS = ['auto', 'portrait', 'landscape'];

export const MODES = ['panel', 'fullscreen'];

export const DEFAULTS = { skin: 'cassette', orientation: 'auto', mode: 'panel', screensaver_timeout: 5 };

export const TEXT = {
  title: 'MAestro Kiosk',
  entity: 'Player',
  skin: 'Skin',
  orientation: 'Orientation',
  mode: 'Display mode',
  cassette: 'Cassette',
  auto: 'Auto',
  portrait: 'Portrait',
  landscape: 'Landscape',
  panel: 'Dashboard view',
  fullscreen: 'Full screen',
  weather: 'Weather',
  power_entity: 'Power entity',
  screensaver_timeout: 'Screensaver after (0 = never)',
  minutes: 'min',
  powerOff: 'Turn off and show the clock',
  volumeUp: 'Volume up',
  volumeDown: 'Volume down',
};

const OPTIONS = { orientation: ORIENTATIONS, mode: MODES };

export function readConfig(config) {
  if (!config?.entity) throw new Error('Please define "entity" (a Music Assistant media_player)');
  const out = { ...DEFAULTS, ...config };
  if (!SKINS.includes(out.skin)) out.skin = DEFAULTS.skin;
  for (const [key, values] of Object.entries(OPTIONS)) {
    if (!values.includes(out[key])) throw new Error(`Invalid "${key}": use ${values.join(', ')}`);
  }
  out.screensaver_timeout = Number(out.screensaver_timeout);
  if (!(out.screensaver_timeout >= 0)) throw new Error('Invalid "screensaver_timeout": use minutes, 0 to disable');
  return out;
}
