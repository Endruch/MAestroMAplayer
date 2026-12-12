import { svg, esc } from '../core/maestro-core.js';

export const startOption = (type) => (['radio', 'playlist'].includes(type) ? undefined : 'replace');

export const TAG = 'maestro-player-card';

export const SPEAKERS_SVG = '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M11 2h9a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm4.5 3.4a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 1 0 0-3.4Zm0 6a3.9 3.9 0 1 0 0 7.8a3.9 3.9 0 1 0 0-7.8Z"/><circle cx="15.5" cy="15.3" r="1.5"/><path d="M7.5 5H4.5A1.5 1.5 0 0 0 3 6.5v11A1.5 1.5 0 0 0 4.5 19h3v-2H5V7h2.5Z"/></svg>';

export const SEARCH_P = 'M9.5 3a6.5 6.5 0 0 1 5.16 10.45l5.2 5.2-1.42 1.41-5.2-5.2A6.5 6.5 0 1 1 9.5 3Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z';

export const CLOSE_P = 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z';

export const PLUS_P = 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z';

export const CHECK_P = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';

export const NEXT_UP_P = 'M3 6h12v2H3zm0 4h12v2H3zm0 4h8v2H3zm13-1v8l6-4z';

export const ADD_END_P = 'M3 6h12v2H3zm0 4h12v2H3zm0 4h8v2H3zm14 0v-3h2v3h3v2h-3v3h-2v-3h-3v-2z';

export const GRIP_P = 'M9 5h2v2H9zm4 0h2v2h-2zM9 11h2v2H9zm4 0h2v2h-2zM9 17h2v2H9zm4 0h2v2h-2z';

export const HEART_P = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

export const HEART_OUT_P = 'M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z';

export const PLAY_NEXT_SVG = '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.5v11l8.5-5.5z"/><path d="M14.5 5.2a6.6 6.6 0 0 1 5.6 9.2"/><path d="M21.2 11.6l-1.1 2.9-2.9-1.1"/></g></svg>';

export const MORE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 9v6M9 12h6M8.4 7.6a6.2 6.2 0 0 0 0 8.8M15.6 7.6a6.2 6.2 0 0 1 0 8.8M5.3 4.8a10 10 0 0 0 0 14.4M18.7 4.8a10 10 0 0 1 0 14.4"/></svg>';

export const QUEUE_SVG = '<svg viewBox="0 0 24 24"><path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/></svg>';

export const LIBRARY_SVG = '<svg viewBox="0 0 24 24"><path d="M4.1 4h2v16h-2zM8.1 4h2v16h-2zM12.4 4.6l1.9-.6 5.5 15.4-1.9.6z"/></svg>';

export const EQ_SVG = '<svg viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 3v18M12 3v18M19 3v18"/></g><rect x="2" y="13" width="6" height="3.4" rx="1.2"/><rect x="9" y="6" width="6" height="3.4" rx="1.2"/><rect x="16" y="15" width="6" height="3.4" rx="1.2"/></svg>';

export const TEXT = {
  nothing: 'Nothing playing', unavailable: 'Player unavailable', sources: 'Sources',
  favorites: 'Favorites', recent: 'Recent', frequent: 'Most played',
  playlist: 'Playlists', album: 'Albums', track: 'Tracks', artist: 'Artists', radio: 'Radio', podcast: 'Podcasts', audiobook: 'Audiobooks',
  loading: 'Loading…', empty: 'Nothing here yet', error: 'Could not load', back: 'Back', close: 'Close', search: 'Search', clear: 'Clear', searching: 'Searching…', noResults: 'Nothing found', addQueue: 'Add to queue', added: 'Added', playNext: 'Play next', addEnd: 'Add to end of queue', addFolder: 'Add whole folder', playNow: 'Play now', all: 'All', library: 'Library', queue: 'Queue', queueEmpty: 'The queue is empty', drag: 'Drag to reorder', remove: 'Remove from queue', 
  one: { artist: 'Artist', album: 'Album', playlist: 'Playlist', radio: 'Radio', podcast: 'Podcast', audiobook: 'Audiobook' }, folder: 'Folder', playFolder: 'Play folder',
  noPlayers: 'No Music Assistant players found', auto: 'Auto', manual: 'Manual', autoHint: 'Auto picks the equalizer preset from the genre of each track. Moving a slider or changing the equalizer elsewhere switches to Manual', playHere: 'Control this room from the card', notFound: 'Entity not found',
  noMa: 'Music Assistant is not installed', noMaHint: 'This card needs the Music Assistant integration',
  reset: 'Reset', custom: 'Custom', on: 'ON', off: 'OFF',
  connecting: 'Connecting to Music Assistant…',
  applying: 'Applying…',
  dynamic: 'Shuffle and repeat are not available in radio mode',
  othersPlaying: 'Music is playing in other rooms',
  unlink: 'Grouped with other players. Tap to leave the group',
  favorite: 'Mark/unmark as a favorite',
  collapse: 'Collapse', expand: 'Expand', more: 'More', addFav: 'Add to favorites', removeFav: 'Remove from favorites', dsp: 'Equalizer',
  noPower: 'did not switch on',
  play: 'Play', pause: 'Pause', next: 'Next', previous: 'Previous', shuffle: 'Shuffle', repeat: 'Repeat', repeatAll: 'Repeat all', repeatOne: 'Repeat one', mute: 'Mute', unmute: 'Unmute', volume: 'Volume', seek: 'Position', multiroom: 'Multiroom', power: 'Power',
  info: 'Track info', noInfo: 'No lyrics or descriptions for this track', lyrics: 'Lyrics', aboutArtist: 'Artist', aboutAlbum: 'Album', aboutTrack: 'Track',
  cantGroup: '{a} and {b} can\'t be grouped: Music Assistant only syncs players of the same type (e.g. AirPlay with AirPlay).',
};

export const MA_ICON = {
  heart: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  shuffleOff: '<path d="M21 17l-18 0"/><path d="M18 4l3 3l-3 3"/><path d="M18 20l3 -3l-3 -3"/><path d="M21 7l-18 0"/>',
  shuffleOn: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>',
  prev: '<path d="M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"/><path d="M3 20V4"/>',
  next: '<path d="M21 4v16"/><path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  pause: '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  repeatOff: '<path d="M4 12v-3c0 -1.336 .873 -2.468 2.08 -2.856m3.92 -.144h10m-3 -3l3 3l-3 3"/><path d="M20 12v3a3 3 0 0 1 -.133 .886m-1.99 1.984a3 3 0 0 1 -.877 .13h-13m3 3l-3 -3l3 -3"/><path d="M3 3l18 18"/>',
  repeat: '<path d="M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3"/><path d="M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3"/>',
  repeatOne: '<path d="M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3"/><path d="M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3"/><path d="M11 11l1 -1v4"/>',
};

export const maSvg = (k) => `<svg viewBox="0 0 24 24">${MA_ICON[k]}</svg>`;

export const FOLDER_P = 'M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z';

export const BACK_P = 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z';

export const PLAY_TYPES = ['track', 'album', 'artist', 'playlist', 'radio', 'podcast', 'audiobook'];

export const PROV = 'prov:';

export const TABS = {
  favorites: { types: ['playlist', 'album', 'track', 'artist', 'radio'], favorite: true, each: 25 },
  recent: { history: 'recent' },
  frequent: { history: 'frequent' },
  playlist: { types: ['playlist'] },
  artist: { types: ['artist'] },
  album: { types: ['album'] },
  track: { types: ['track'] },
  radio: { types: ['radio'] },
  podcast: { types: ['podcast'] },
  audiobook: { types: ['audiobook'] },
};

export const hasMedia = (st) => !!(st && ['playing', 'paused', 'buffering', 'idle', 'on'].includes(st.state)
  && (st.attributes.media_title || st.attributes.media_content_id));

export const bgStyle = (u) => (u ? `style="background-image:url(${esc(JSON.stringify(String(u)))})"` : '');

export const isStream = (a) => /:\/\/radio\//.test(a?.media_content_id || '');

export const mediaDuration = (a) => (isStream(a) ? 0 : +a.media_duration || 0);

export const livePosition = (st) => {
  const a = st.attributes;
  let p = +a.media_position || 0;
  if (st.state === 'playing' && a.media_position_updated_at) p += (Date.now() - new Date(a.media_position_updated_at).getTime()) / 1000;
  const d = +a.media_duration || 0;
  return d ? Math.min(p, d) : p;
};

export const assetUrl = (hass, u) => (!u ? null : u.startsWith('/') && hass?.hassUrl ? hass.hassUrl(u) : u);

export const fmt = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};

export const ALL_TABS = ['favorites', 'recent', 'frequent', 'playlist', 'artist', 'album', 'track', 'radio', 'podcast', 'audiobook'];

export const DEFAULT_TABS = ['favorites', 'recent', 'frequent', 'playlist', 'artist', 'album', 'track', 'radio'];

export const PLAYER_ITEMS = ['volume', 'mute', 'info', 'source_name', 'artist', 'seek', 'spectrum', 'time', 'previous', 'next', 'shuffle', 'repeat', 'favorite'];

export const MODES = { dsp: ['hidden', 'button', 'section'], library: ['hidden', 'button', 'section'], queue: ['hidden', 'library', 'section'] };

const LEGACY_ITEM = { info: 'show_info', source_name: 'show_source_name', spectrum: 'show_spectrum', previous: 'show_previous' };

const pick = (...v) => v.find((x) => x !== undefined);

const BLUR_MAX = 24;

const blurPx = (s) => Math.round(BLUR_MAX * (Math.min(100, Math.max(0, s)) / 100) ** 2 * 10) / 10;

const blurStrength = (px) => Math.round(Math.min(1, Math.sqrt(Math.max(0, px) / BLUR_MAX)) * 100);

const panelMode = (mode, list, show, inline, fallback) => (list.includes(mode) ? mode : inline ? 'section' : show === false ? 'hidden' : fallback);

export function readConfig(c) {
  const p = c.player || {}, d = c.dsp || {}, l = c.library || {}, q = c.queue || {}, m = c.multiroom || {}, w = c.power || {}, a = c.appearance || {};
  const player = Object.fromEntries(PLAYER_ITEMS.map((k) => [k, pick(p[k], c[LEGACY_ITEM[k]], true) !== false]));
  const shade = Array.isArray(c.shade) ? c.shade : [];
  const top = pick(c.shade_top, shade[0]), bottom = pick(c.shade_bottom, shade[1]);
  const fixed = a.overlay !== undefined && a.overlay !== null && a.overlay !== 'auto';
  const powerEntity = pick(w.entity, c.power_entity);
  return {
    entity: c.entity,
    player,
    power: { enabled: pick(w.enabled, c.show_power, !!powerEntity) !== false && !!powerEntity, entity: powerEntity },
    dsp: { mode: panelMode(d.mode, MODES.dsp, c.show_eq, c.dsp_inline, 'button'), collapsible: d.collapsible !== false },
    library: {
      mode: panelMode(l.mode, MODES.library, c.show_source, c.library_inline, 'button'), collapsible: l.collapsible !== false,
      tabs: Array.isArray(l.tabs) ? l.tabs : Array.isArray(c.source_tabs) ? c.source_tabs : undefined,
      auto_sources: l.tabs === undefined && c.source_tabs === undefined && c.provider_tabs !== false,
      limit: Number(pick(l.limit, c.library_limit)) || 50,
    },
    queue: { mode: panelMode(q.mode, MODES.queue, c.show_queue, c.queue_inline, 'library'), collapsible: q.collapsible !== false },
    multiroom: {
      enabled: pick(m.enabled, c.show_multiroom) !== false,
      players: pick(m.players, c.players) || [],
      sync_volume: pick(m.sync_volume, c.sync_group_volume) !== false,
      power: { ...(pick(m.power, c.power_entities) || {}) },
    },
    appearance: {
      theme: pick(a.theme, c.theme), artwork: pick(a.artwork, c.artwork) !== false,
      blur: a.blur !== undefined ? Number(a.blur) || 0 : c.blur !== undefined ? blurStrength(Number(c.blur) || 0) : 30,
      shade: a.overlay !== undefined ? (fixed ? [Number(a.overlay), Number(a.overlay)] : []) : [top, bottom].map((x) => (x === undefined ? x : Number(x))),
    },
  };
}

export function flatConfig(r) {
  const s = r.appearance;
  return {
    entity: r.entity, player: r.player,
    show_power: r.power.enabled, power_entity: r.power.enabled ? r.power.entity : undefined, power_entities: r.multiroom.power,
    show_eq: r.dsp.mode === 'button', dsp_inline: r.dsp.mode === 'section', dsp_collapsible: r.dsp.collapsible,
    show_source: r.library.mode === 'button', library_inline: r.library.mode === 'section', library_collapsible: r.library.collapsible,
    source_tabs: r.library.tabs || DEFAULT_TABS, auto_sources: r.library.auto_sources, library_limit: r.library.limit,
    show_queue: r.queue.mode === 'library', queue_inline: r.queue.mode === 'section', queue_collapsible: r.queue.collapsible,
    show_multiroom: r.multiroom.enabled, players: r.multiroom.players, sync_group_volume: r.multiroom.sync_volume,
    theme: s.theme, artwork: s.artwork, blur: blurPx(s.blur),
    shade_top: s.shade[0], shade_bottom: s.shade[1],
  };
}
