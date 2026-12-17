const BASE = new URL('./assets/', import.meta.url).href;

export const asset = (name) => BASE + name;

export const image = (name) => `url("${BASE}${name}.webp")`;
