export const assetsOf = (url) => {
  const base = new URL('./assets/', url).href;
  return { asset: (name) => base + name, image: (name) => `url("${base}${name}.webp")` };
};
