/* Regenerates PNG icons and the social card from the SVG sources.
   Needs Playwright with Chromium:  node scripts/make-assets.js */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");

(async () => {
  const browser = await chromium.launch();
  const render = async (html, w, h, out) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.setContent(html);
    await page.screenshot({ path: path.join(root, out), omitBackground: false });
    await page.close();
  };
  const svg = (f) => fs.readFileSync(path.join(root, "icons", f), "utf8");
  const wrap = (inner, w, h) => `<head><style>body{margin:0;width:${w}px;height:${h}px;overflow:hidden}</style></head><body>${inner.replace("<svg ", `<svg width="${w}" height="${h}" `)}</body>`;
  await render(wrap(svg("icon.svg"), 192, 192), 192, 192, "icons/icon-192.png");
  await render(wrap(svg("icon.svg"), 512, 512), 512, 512, "icons/icon-512.png");
  await render(wrap(svg("maskable.svg"), 512, 512), 512, 512, "icons/maskable-512.png");
  await render(wrap(svg("maskable.svg"), 180, 180), 180, 180, "icons/apple-touch-icon.png");
  await render(`<head><style>
    body{margin:0;width:1200px;height:630px;background:#efe6d6;font-family:Georgia,serif;color:#1e2430;display:flex;align-items:center;padding:0 90px;box-sizing:border-box;gap:60px}
    .mark{width:240px;height:240px;flex:none}
    .kicker{font:700 26px Helvetica,Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#0c6b62}
    h1{font-size:120px;font-weight:700;letter-spacing:-.02em;line-height:1.05;margin:0}
    p{font:32px Helvetica,Arial,sans-serif;color:#5d6672;margin-top:18px;max-width:700px;line-height:1.35}
    </style></head><body>
    <div class="mark">${svg("icon.svg").replace("<svg ", '<svg width="240" height="240" ')}</div>
    <div><div class="kicker">Exam study planner</div>
    <h1>StudyRescue</h1>
    <p>Weak topics first. Spaced revision. A burnout meter that warns you before the plan breaks.</p></div></body>`, 1200, 630, "og.png");
  await browser.close();
})();
