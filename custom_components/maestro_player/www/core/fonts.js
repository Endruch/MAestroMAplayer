const loaded = new Set();

export const loadFonts = (fonts) => {
  for (const [family, url] of Object.entries(fonts)) {
    if (loaded.has(family)) continue;
    loaded.add(family);
    const face = new FontFace(family, `url("${url}")`, { display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => {});
  }
};
