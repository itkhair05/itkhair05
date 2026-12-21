import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const README_PATH = path.join(ROOT_DIR, 'README.md');
const PORT = Number(process.env.PORT || 4173);

function extractCardsHtmlForTheme(readmeHtml, mode) {
  // Rewrite <picture> elements to directly show the chosen theme SVG so light and dark
  // can be previewed side-by-side or toggled regardless of OS theme.
  return readmeHtml.replace(
    /<picture>[\s\S]*?<img\s+alt="([^"]*)"\s+src="([^"]*)"\s+width="([^"]*)"\s*\/><\/picture>/g,
    (_m, alt, lightSrc, width) => {
      const src = mode === 'dark' ? lightSrc.replace(/-light\.svg$/, '-dark.svg') : lightSrc;
      return `<img alt="${alt}" src="/${src}" width="${width}" />`;
    }
  );
}

async function renderPreviewPage() {
  const readme = await fs.readFile(README_PATH, 'utf8');
  const lightHtml = extractCardsHtmlForTheme(readme, 'light');
  const darkHtml = extractCardsHtmlForTheme(readme, 'dark');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>itkhair05 — GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #161b22;
      color: #e6edf3;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 24px;
      background: #0d1117;
      border-bottom: 1px solid #30363d;
      flex-wrap: wrap;
    }
    .toolbar h1 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.2px;
    }
    .controls {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    button {
      background: #21262d;
      color: #e6edf3;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 13px;
      cursor: pointer;
    }
    button:hover { background: #30363d; }
    button.active {
      background: #e1141a;
      border-color: #ff5a5e;
      color: #fff;
    }
    .stage {
      display: flex;
      flex-direction: column;
      gap: 28px;
      padding: 28px 20px 64px;
      align-items: center;
    }
    .pane {
      width: 100%;
      max-width: 960px;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid #30363d;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
    }
    .pane-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 18px;
      font-size: 12px;
      font-weight: 600;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .pane.light { background: #ffffff; color: #1f2328; border-color: #d0d7de; }
    .pane.light .pane-head { background: #f6f8fa; border-bottom: 1px solid #d0d7de; color: #57606a; }
    .pane.dark { background: #0d1117; color: #e6edf3; border-color: #30363d; }
    .pane.dark .pane-head { background: #161b22; border-bottom: 1px solid #30363d; color: #8b949e; }

    /* Authentic GitHub profile README container width (896px inner width) */
    .gh-readme {
      max-width: 896px;
      margin: 0 auto;
      padding: 28px 24px 36px;
    }
    .gh-readme p {
      margin: 0 0 10px 0;
      line-height: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1.5%;
    }
    .gh-readme p > img,
    .gh-readme p > a {
      display: inline-block;
      line-height: 0;
    }
    .gh-readme p > a {
      text-decoration: none;
    }
    /* Match README width attributes cleanly */
    .gh-readme img[width="100%"] { width: 100%; height: auto; }
    .gh-readme img[width="49%"] { width: 49%; height: auto; }
    .gh-readme a:has(> img[width="49%"]) { width: 49%; }
    .gh-readme a:has(> img[width="49%"]) > img { width: 100%; height: auto; }
    .gh-readme a:has(> img[width="23%"]) { width: 23.8%; }
    .gh-readme a:has(> img[width="23%"]) > img { width: 100%; height: auto; }

    .hidden { display: none !important; }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>itkhair05 / README.md — GitHub Profile Preview (896px README width)</h1>
    <div class="controls">
      <button id="btn-both" class="active" onclick="setMode('both')">Light + Dark</button>
      <button id="btn-light" onclick="setMode('light')">Light Only</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark Only</button>
      <button onclick="replay()">Replay Animations</button>
    </div>
  </div>

  <main class="stage">
    <section id="pane-light" class="pane light">
      <div class="pane-head">
        <span>itkhair05 / README.md</span>
        <span>Light theme · 896px GitHub README width</span>
      </div>
      <div class="gh-readme">${lightHtml}</div>
    </section>

    <section id="pane-dark" class="pane dark">
      <div class="pane-head">
        <span>itkhair05 / README.md</span>
        <span>Dark theme · 896px GitHub README width</span>
      </div>
      <div class="gh-readme">${darkHtml}</div>
    </section>
  </main>

  <script>
    function setMode(mode) {
      document.getElementById('pane-light').classList.toggle('hidden', mode === 'dark');
      document.getElementById('pane-dark').classList.toggle('hidden', mode === 'light');
      for (const id of ['both', 'light', 'dark']) {
        document.getElementById('btn-' + id).classList.toggle('active', id === mode);
      }
    }
    function replay() {
      const stamp = Date.now();
      document.querySelectorAll('.gh-readme img').forEach((img) => {
        const base = img.getAttribute('src').split('?')[0];
        img.setAttribute('src', base + '?t=' + stamp);
      });
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = new URL(req.url || '/', `http://localhost:${PORT}`).pathname;
    if (urlPath === '/' || urlPath === '/index.html') {
      const html = await renderPreviewPage();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const safeName = path.basename(urlPath);
      const filePath = path.join(ROOT_DIR, 'profile', 'cards', safeName);
      const svg = await fs.readFile(filePath);
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(svg);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://localhost:${PORT}`);
});
