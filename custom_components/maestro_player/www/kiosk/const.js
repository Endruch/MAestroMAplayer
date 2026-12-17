import { readViews } from './views.js';

export const TAG = 'maestro-kiosk';

export const SKINS = ['cassette', 'reel'];

export const ORIENTATIONS = ['auto', 'portrait', 'landscape'];

export const MODES = ['panel', 'fullscreen'];

export const WEATHER_ITEMS = ['icon', 'temperature', 'condition', 'high_low', 'humidity', 'wind', 'forecast'];

export const SETTINGS_P = 'M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54a7.4 7.4 0 0 0-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58a6.6 6.6 0 0 0 0 1.88l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54a7 7 0 0 0 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.47.47 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z';

export const DEFAULTS = { skin: 'cassette', orientation: 'auto', mode: 'panel', info: true, left: 'info', right_top: ['info'], right_bottom: ['library', 'playlist'], screensaver: true, screensaver_timeout: 5, screensaver_date: true, weather_show: ['icon', 'temperature', 'condition'] };

export const TEXT = {
  title: 'MAestro Kiosk',
  entity: 'Player',
  skin: 'Skin',
  orientation: 'Orientation',
  mode: 'Display mode',
  h_orientation: 'Auto follows the shape of the screen and turns with the tablet.',
  h_mode: 'Full screen covers the Home Assistant menus, hold the logo to show or hide them. Applies to the player and the screensaver.',
  cassette: 'Cassette',
  reel: 'Reel-to-reel',
  auto: 'Auto',
  portrait: 'Portrait',
  landscape: 'Landscape',
  panel: 'Dashboard view',
  fullscreen: 'Full screen',
  sections: 'Sections',
  right_top: 'Right side, top section',
  right_bottom: 'Right side, bottom section',
  left: 'Left side without multiroom',
  h_left: 'Shown in place of the room list when there is only one player or multiroom is off. The other two views take the right side, one per section.',
  h_right_top: 'Several views in one section are switched with tabs. A view belongs to one section: picking it in the other one moves it. Picking the only view of the other section swaps the two.',
  info: 'Info',
  library: 'Library',
  playlist: 'Playlist',
  saver: 'Screensaver',
  screensaver: 'Screensaver',
  h_screensaver: 'Black screen with the clock, weather and playing rooms. Touch it to return to the player.',
  screensaver_date: 'Date under the clock',
  h_screensaver_date: 'Time and date format follow the Home Assistant profile.',
  weather: 'Weather entity (empty = first available)',
  weather_show: 'Weather details',
  icon: 'Icon',
  temperature: 'Temperature',
  condition: 'Condition',
  high_low: 'High and low of the day',
  humidity: 'Humidity',
  wind: 'Wind',
  forecast: '5-day forecast',
  enlarge: 'Enlarge',
  h_power_enabled: 'While the device is off the screensaver is shown and only power and rooms work.',
  h_multiroom_players: 'Empty = all Music Assistant players.',
  screensaver_timeout: 'Turn on after inactivity',
  h_screensaver_timeout: 'Not while music is playing. Also switches the power entity off, like the power button. 0 = only when the player is switched off.',
  settings: 'Player settings',
  yamlOnly: 'This dashboard is configured in YAML',
  minutes: 'min',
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
  Object.assign(out, readViews(out));
  if (!Array.isArray(out.weather_show)) throw new Error(`Invalid "weather_show": use a list of ${WEATHER_ITEMS.join(', ')}`);
  out.screensaver_timeout = Number(out.screensaver_timeout);
  if (!(out.screensaver_timeout >= 0)) throw new Error('Invalid "screensaver_timeout": use minutes, 0 to disable');
  return out;
}
