const DAYS = 5;
const DAILY = 1;
const TWICE_DAILY = 4;

const element = (tag, name, text) => {
  const el = document.createElement(tag);
  if (name) el.className = name;
  if (text != null) el.textContent = text;
  return el;
};

const degrees = (v) => `${Math.round(v)}°`;

const icon = (hass, stateObj, name) => Object.assign(element('ha-state-icon', name), { hass, stateObj });

export const weatherEntity = (hass, id) => id || Object.keys(hass.states).find((x) => x.startsWith('weather.'));

export class WeatherView {
  constructor(card, root) {
    this._card = card;
    this._root = root;
  }

  open() {
    this._forecast = [];
    this._state = null;
    const { _hass: hass, _kiosk: config } = this._card;
    const id = weatherEntity(hass, config.weather);
    const features = hass.states[id]?.attributes.supported_features || 0;
    const type = features & DAILY ? 'daily' : features & TWICE_DAILY ? 'twice_daily' : null;
    this.sync();
    if (!type || !config.weather_show.some((x) => x === 'high_low' || x === 'forecast')) return;
    const sub = (this._sub = { off: null });
    hass.connection.subscribeMessage((event) => {
      if (this._sub !== sub) return;
      this._forecast = (event.forecast || []).filter((x) => x.is_daytime !== false);
      this._paint();
    }, { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: id }).then((off) => {
      if (this._sub === sub) sub.off = off; else off();
    }).catch(() => {});
  }

  close() {
    const sub = this._sub;
    this._sub = null;
    sub?.off?.()?.catch?.(() => {});
  }

  sync() {
    const { _hass: hass, _kiosk: config } = this._card;
    const state = hass.states[weatherEntity(hass, config.weather)];
    if (state === this._state) return;
    this._state = state;
    this._paint();
  }

  _paint() {
    const { _hass: hass, _kiosk: config } = this._card;
    const st = this._state;
    const on = (name) => config.weather_show.includes(name);
    this._root.replaceChildren();
    if (!st || ['unavailable', 'unknown'].includes(st.state)) return;
    const now = element('div', 'sv-now');
    if (on('icon')) now.append(icon(hass, st, 'sv-icon'));
    if (on('temperature') && st.attributes.temperature != null) now.append(element('div', 'sv-temp', degrees(st.attributes.temperature)));
    const facts = this._facts(hass, st, on);
    if (facts.childElementCount) now.append(facts);
    if (now.childElementCount) this._root.append(now);
    if (on('forecast') && this._forecast.length) this._root.append(this._days(hass, st));
  }

  _facts(hass, st, on) {
    const box = element('div', 'sv-facts');
    const value = (name) => hass.formatEntityAttributeValue?.(st, name) ?? String(st.attributes[name]);
    const label = (name) => hass.formatEntityAttributeName?.(st, name) ?? name;
    if (on('condition')) box.append(element('div', 'sv-sky', hass.formatEntityState?.(st) ?? st.state));
    const today = this._forecast[0];
    if (on('high_low') && today) box.append(element('div', '', [today.temperature, today.templow].filter((x) => x != null).map(degrees).join(' / ')));
    for (const [option, name] of [['humidity', 'humidity'], ['wind', 'wind_speed']]) {
      if (on(option) && st.attributes[name] != null) box.append(element('div', '', `${label(name)} ${value(name)}`));
    }
    return box;
  }

  _days(hass, st) {
    const weekday = new Intl.DateTimeFormat(hass.locale?.language, { weekday: 'short' });
    const row = element('div', 'sv-days');
    row.append(...this._forecast.slice(0, DAYS).map((day) => {
      const cell = element('div');
      cell.append(element('div', '', weekday.format(new Date(day.datetime))), icon(hass, { ...st, state: day.condition, attributes: {} }));
      cell.append(element('div', '', degrees(day.temperature)));
      if (day.templow != null) cell.append(element('div', 'sv-low', degrees(day.templow)));
      return cell;
    }));
    return row;
  }
}
