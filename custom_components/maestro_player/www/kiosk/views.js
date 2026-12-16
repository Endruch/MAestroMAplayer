const VIEWS = ['info', 'library', 'playlist'];
const SLOTS = ['right_top', 'right_bottom'];

export const viewsOf = ({ info }) => (info ? VIEWS : VIEWS.slice(1));

const pick = (value, views) => {
  const names = [].concat(value === 'media' ? ['library', 'playlist'] : value);
  return views.filter((name) => names.includes(name));
};

const without = (names, taken, views) => {
  const left = names.filter((name) => !taken.includes(name));
  return left.length ? left : views.filter((name) => !taken.includes(name));
};

export function readViews(config) {
  const views = viewsOf(config);
  const top = pick(config.right_top, views);
  if (!top.length) top.push(views[0]);
  const left = views.includes(config.left) ? config.left : views[0];
  if (top.length === views.length) return { left, right_top: top.slice(0, -1), right_bottom: top.slice(-1) };
  return { left, right_top: top, right_bottom: without(pick(config.right_bottom, views), top, views) };
}

export function changeViews(before, after) {
  const views = viewsOf(before);
  const key = SLOTS.find((slot) => String(pick(after[slot], views)) !== String(before[slot]));
  if (!key) return null;
  const names = pick(after[key], views);
  if (!names.length) return null;
  const other = SLOTS.find((slot) => slot !== key);
  if (names.length === views.length) return { [key]: before[other], [other]: before[key] };
  return { [key]: names, [other]: without(before[other], names, views) };
}

export function arrange({ info, left, right_top, right_bottom }, alone) {
  if (!alone) return { right: [right_top, right_bottom] };
  if (!info) return { left: 'cover', right: [right_top, right_bottom] };
  return { left, right: [...right_top, ...right_bottom].filter((name) => name !== left).map((name) => [name]) };
}
