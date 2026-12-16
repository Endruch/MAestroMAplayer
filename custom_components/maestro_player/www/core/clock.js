const MINUTE = 60000;
const LAG = 50;

const formats = new WeakMap();

const timeLanguage = (locale) => (locale?.time_format === 'system' ? undefined : locale?.language);

const twelveHour = (locale) => ({ 12: true, 24: false }[locale?.time_format]
  ?? new Intl.DateTimeFormat(timeLanguage(locale), { hour: 'numeric' }).resolvedOptions().hour12);

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const buildFormats = (locale, zone) => {
  const timeZone = locale?.time_zone === 'server' ? zone : undefined;
  const hour = twelveHour(locale) ? { hour: 'numeric', hourCycle: 'h12' } : { hour: '2-digit', hourCycle: 'h23' };
  return {
    zone,
    time: new Intl.DateTimeFormat(timeLanguage(locale), { ...hour, minute: '2-digit', numberingSystem: 'latn', timeZone }),
    date: new Intl.DateTimeFormat(locale?.language, { weekday: 'long', day: 'numeric', month: 'long', timeZone }),
  };
};

export function clockText(hass, now = new Date()) {
  const key = hass.locale || hass;
  const zone = hass.config?.time_zone;
  let format = formats.get(key);
  if (format?.zone !== zone) {
    format = buildFormats(hass.locale, zone);
    formats.set(key, format);
  }
  const part = Object.fromEntries(format.time.formatToParts(now).map((x) => [x.type, x.value]));
  return { time: `${part.hour}:${part.minute}`, period: part.dayPeriod || '', date: capital(format.date.format(now)) };
}

export class MinuteTimer {
  constructor(paint) { this._paint = paint; }

  start() {
    if (this._timer) return;
    this._paint();
    this._timer = setTimeout(() => { this._timer = null; this.start(); }, MINUTE - (Date.now() % MINUTE) + LAG);
  }

  stop() {
    clearTimeout(this._timer);
    this._timer = null;
  }
}
