// Génère les icônes PNG à partir du dessin SVG (outil de développement, non nécessaire en production).
// Usage : node tools/make-icons.js   (nécessite Playwright)
const { chromium } = require('playwright');
const path = require('path');

const flower = (r) => [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="${-r * 0.42}" rx="${r * 0.27}" ry="${r * 0.42}" fill="#FFF6F2" opacity=".93" transform="rotate(${a})"/>`).join('') + `<circle r="${r * 0.2}" fill="#F2D27A"/>`;
const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3D9DD"/><stop offset="1" stop-color="#C9707F"/></linearGradient></defs>
  <rect width="${size}" height="${size}" fill="url(#g)"/>
  <g transform="translate(${size / 2},${size / 2})">${flower(size * (pad ? 0.26 : 0.34))}</g></svg>`;

(async () => {
  const out = path.join(__dirname, '..', 'assets', 'icons');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jobs = [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, false], ['favicon-32.png', 32, false]];
  for (const [name, size, pad] of jobs) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0">${svg(size, pad)}</body></html>`);
    await page.screenshot({ path: path.join(out, name), clip: { x: 0, y: 0, width: size, height: size } });
  }
  await browser.close();
  console.log('Icônes générées dans', out);
})();
