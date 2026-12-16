import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const configPath = path.join(__dirname, "config.json");
const dataPath = path.join(__dirname, "data", "github.json");
const cardsDir = path.join(__dirname, "cards");
const readmePath = path.join(repoRoot, "README.md");

const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

const fontRegularBuf = fs.readFileSync(
  path.join(repoRoot, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff")
);
const fontBoldBuf = fs.readFileSync(
  path.join(repoRoot, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff")
);

// Exact Notion colour specification
const THEMES = {
  light: {
    mode: "light",
    card: "#FBF3EC",
    tileBg: "#F5E9E2",
    border: "#EAD3CC",
    text: "#1E0B0C",
    secondary: "#7A5E5A",
    accent: "#E1141A",
    squares: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
    // 7 portrait shades from lightest skin highlight -> darkest hair/shadow on light card
    portraitShades: [
      "#F7D4CE",
      "#F4B1A8",
      "#EE8479",
      "#E64848",
      "#D9181E",
      "#AD0E13",
      "#78080C",
    ],
    langShades: ["#9A0B10", "#E1141A", "#F0544F", "#F08A80", "#F5B0A8", "#D9A7A0"],
  },
  dark: {
    mode: "dark",
    card: "#140A0B",
    tileBg: "#1B0E10",
    border: "#2E1A1C",
    text: "#FBF3EC",
    secondary: "#A98F8B",
    accent: "#E1141A",
    squares: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"],
    // 7 portrait shades flipped for dark mode: darkest hair/shadow -> brightest facial highlight
    portraitShades: [
      "#3D0B0E",
      "#5E0E13",
      "#8A1117",
      "#B81319",
      "#E1141A",
      "#FF474C",
      "#FF7D80",
    ],
    langShades: ["#FF5A5E", "#E1141A", "#B81319", "#8A1117", "#5A0D12", "#472325"],
  },
};

// 5x7 Pixel Font for Header Name
const PIXEL_FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10011", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  " ": ["000", "000", "000", "000", "000", "000", "000"],
};

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortHash(input) {
  return crypto.createHash("sha1").update(String(input)).digest("hex").slice(0, 7);
}

function seededRand(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fontCache = new Map();
async function buildFontCss(usedText) {
  const uniqueChars = Array.from(new Set((usedText + " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789→·:/-_@.|()").split("")))
    .sort()
    .join("");
  if (fontCache.has(uniqueChars)) return fontCache.get(uniqueChars);

  const regSub = await subsetFont(fontRegularBuf, uniqueChars, { targetFormat: "woff2" });
  const boldSub = await subsetFont(fontBoldBuf, uniqueChars, { targetFormat: "woff2" });
  const css = `
    @font-face {
      font-family: 'JBMono';
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${regSub.toString("base64")}) format('woff2');
    }
    @font-face {
      font-family: 'JBMono';
      font-weight: 700;
      font-style: normal;
      src: url(data:font/woff2;base64,${boldSub.toString("base64")}) format('woff2');
    }
  `;
  fontCache.set(uniqueChars, css);
  return css;
}

function findSimpleIcon(slug) {
  if (!slug) return null;
  const exportKey = "si" + slug.charAt(0).toUpperCase() + slug.slice(1).replace(/[^a-zA-Z0-9]/g, (m) => m);
  for (const [k, val] of Object.entries(simpleIcons)) {
    if (val && typeof val === "object" && val.slug === slug) return val;
    if (k.toLowerCase() === exportKey.toLowerCase() && val?.path) return val;
  }
  return null;
}

function renderIconMarkup(slug, x, y, size, fill) {
  const icon = findSimpleIcon(slug);
  const scale = size / 24;
  if (icon && icon.path) {
    return `<g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${fill}" /></g>`;
  }
  // Clean fallback vector line icons (e.g. LinkedIn or custom)
  if (slug === "linkedin") {
    return `<g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(4)})" fill="none" stroke="${fill}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <line x1="8" y1="11" x2="8" y2="16" />
      <line x1="8" y1="8" x2="8.01" y2="8" />
      <path d="M12 16v-5" />
      <path d="M16 16v-3a2 2 0 0 0 -4 0" />
    </g>`;
  }
  return `<g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(4)})" fill="none" stroke="${fill}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M9 9l3 3l-3 3" />
    <line x1="13" y1="15" x2="16" y2="15" />
  </g>`;
}

function loadGitHubData() {
  if (fs.existsSync(dataPath)) {
    const parsed = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    if (parsed && parsed.calendar && parsed.stats) return parsed;
  }
  // Fallback sample data ONLY if no fetched github.json exists (clearly marked sample: true)
  const rand = seededRand("sample-calendar");
  const weeks = [];
  const start = new Date("2025-12-14T00:00:00Z");
  let total = 0;
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start.getTime() + (w * 7 + d) * 86400000);
      const r = rand();
      const cnt = r > 0.55 ? Math.floor(r * 7) : 0;
      total += cnt;
      const lvl = cnt === 0 ? "NONE" : cnt < 2 ? "FIRST_QUARTILE" : cnt < 4 ? "SECOND_QUARTILE" : cnt < 6 ? "THIRD_QUARTILE" : "FOURTH_QUARTILE";
      days.push({ date: dt.toISOString().slice(0, 10), contributionCount: cnt, contributionLevel: lvl });
    }
    weeks.push({ contributionDays: days });
  }
  return {
    sample: true,
    stats: { commits: 120, prs: 14, issues: 8, stars: 19, repos: 9 },
    calendar: { totalContributions: total, weeks },
    languages: [
      { name: "TypeScript", size: 70 },
      { name: "Kotlin", size: 12 },
      { name: "JavaScript", size: 8 },
      { name: "Python", size: 6 },
      { name: "Java", size: 4 },
    ],
  };
}

// Analyse avatar into 40x40 grid with background detection + 7 quantized shades
async function extractAvatarGrid(avatarRelPath) {
  const full = path.join(repoRoot, avatarRelPath);
  const N = 40;
  const { data, info } = await sharp(full)
    .resize(N, N, { fit: "cover", position: "top" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cells = [];
  const fgLumas = [];

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const idx = (y * N + x) * info.channels;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      // Plain light background check (near-white & low saturation)
      const isBg = (luma > 236 && sat < 0.12) || (luma > 218 && sat < 0.06);
      cells.push({ x, y, luma, sat, isBg });
      if (!isBg) fgLumas.push(luma);
    }
  }

  // Percentile quantization across foreground pixels so all 7 shades get rich facial contrast
  const sorted = [...fgLumas].sort((a, b) => a - b);
  const quantiles = [0.12, 0.26, 0.42, 0.58, 0.74, 0.88].map(
    (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 128
  );

  const bgSet = new Set(cells.filter((c) => c.isBg).map((c) => `${c.x},${c.y}`));
  for (const c of cells) {
    if (c.isBg) {
      c.shade = -1; // empty background square
    } else {
      let s = 0;
      while (s < quantiles.length && c.luma > quantiles[s]) s++;
      // Prevent white-background anti-aliasing halo around dark hair/ears
      const touchesBg =
        bgSet.has(`${c.x - 1},${c.y}`) ||
        bgSet.has(`${c.x + 1},${c.y}`) ||
        bgSet.has(`${c.x},${c.y - 1}`) ||
        bgSet.has(`${c.x},${c.y + 1}`);
      if (touchesBg && c.sat < 0.28) {
        s = Math.min(s, 1);
      }
      c.shade = s; // 0 (darkest hair/eye) .. 6 (brightest skin highlight)
    }
  }
  return cells;
}

function wrapSvg({ idPrefix, width, height, theme, title, fontCss, extraCss = "", body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="${idPrefix}-title">
  <title id="${idPrefix}-title">${esc(title)}</title>
  <style><![CDATA[
    ${fontCss}
    .mono { font-family: 'JBMono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    @keyframes popLoop {
      0%, 4% { opacity: 0; }
      14%, 86% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    @keyframes rowFade {
      0%, 6% { opacity: 0; transform: translateY(4px); }
      18%, 86% { opacity: 1; transform: translateY(0px); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
    @keyframes tileFlip {
      0%, 5% { opacity: 0; transform: scaleX(0.08); }
      17%, 86% { opacity: 1; transform: scaleX(1); }
      94%, 100% { opacity: 0; transform: scaleX(0.08); }
    }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  ]]></style>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5" />
  ${body}
</svg>
`;
}

function sampleBadge(theme, x, y, isSample) {
  if (!isSample) return "";
  return `<g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="92" height="20" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1" />
    <text x="46" y="14" text-anchor="middle" class="mono" font-size="10.5" fill="${theme.secondary}">Sample data</text>
  </g>`;
}

// 1. HEADER CARD (1280 x 420)
async function renderHeader(theme, avatarCells) {
  const W = 1280;
  const H = 420;
  const idPrefix = `hdr-${theme.mode}`;
  const nameStr = (config.headerName || "KUSHAGRA").toUpperCase().slice(0, 8);
  const textUsed = `${nameStr} ${config.role} ${config.location}`;
  const fontCss = await buildFontCss(textUsed);

  // Left: 40x40 portrait grid
  const cellSize = 7;
  const pitch = 8.5;
  const px0 = 40;
  const py0 = 40;
  let portraitRects = "";

  for (const c of avatarCells) {
    const cx = px0 + c.x * pitch;
    const cy = py0 + c.y * pitch;
    if (c.shade === -1) {
      portraitRects += `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cellSize}" height="${cellSize}" rx="1.6" fill="${theme.squares[0]}" opacity="0.55" />`;
    } else {
      // On dark mode: shade 0 (hair) -> portraitShades[0] (deep maroon), shade 6 (highlight) -> portraitShades[6] (bright coral)
      // On light mode: flipped! shade 0 (hair) -> portraitShades[6] (deep crimson), shade 6 (highlight) -> portraitShades[0] (light salmon)
      const color =
        theme.mode === "dark"
          ? theme.portraitShades[c.shade]
          : theme.portraitShades[6 - c.shade];
      const delayBucket = Math.min(24, Math.floor((c.x + c.y) / 3.2));
      portraitRects += `<rect class="p-d${delayBucket}" x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cellSize}" height="${cellSize}" rx="1.6" fill="${color}" />`;
    }
  }

  // Right: 5x7 pixel font name inside contribution grid
  const letters = nameStr.split("").map((ch) => PIXEL_FONT[ch] || PIXEL_FONT[" "]);
  const letterCols = letters.reduce((acc, g, idx) => acc + g[0].length + (idx < letters.length - 1 ? 1 : 0), 0);
  const padCols = 2;
  const gridCols = letterCols + padCols * 2;
  const gridRows = 11; // 2 top pad + 7 letter + 2 bottom pad

  const availW = W - 430 - 44; // ~806px
  const nPitch = Math.min(18, Math.floor((availW / gridCols) * 10) / 10);
  const nSize = Math.max(10, +(nPitch * 0.83).toFixed(1));
  const nx0 = 432;
  const ny0 = 58;

  // Build bitmap of active name pixels
  const activeSet = new Set();
  let curCol = padCols;
  for (const glyph of letters) {
    const gw = glyph[0].length;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < gw; c++) {
        if (glyph[r][c] === "1") {
          activeSet.add(`${curCol + c},${r + 2}`);
        }
      }
    }
    curCol += gw + 1;
  }

  const rand = seededRand(`name-grid-${config.username}`);
  let bgNoiseRects = "";
  let activeNameRects = "";

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const x = nx0 + c * nPitch;
      const y = ny0 + r * nPitch;
      const rr = rand();
      const noiseLvl = rr > 0.78 ? 2 : rr > 0.52 ? 1 : 0;
      const noiseFill = theme.squares[noiseLvl];
      const isName = activeSet.has(`${c},${r}`);

      // Base square (starts as random contribution noise, dims when name lights up)
      bgNoiseRects += `<rect class="${noiseLvl > 0 ? "n-noise" : ""}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${nSize}" height="${nSize}" rx="2.6" fill="${noiseFill}"${noiseLvl > 0 ? ' opacity="0.16"' : ""} />`;

      if (isName) {
        const colBucket = Math.min(29, Math.floor((c / gridCols) * 30));
        const litColor = theme.mode === "dark" ? "#FF2A30" : "#E1141A";
        activeNameRects += `<rect class="nm-c${colBucket}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${nSize}" height="${nSize}" rx="2.6" fill="${litColor}" />`;
      }
    }
  }

  let delayCss = `
    @keyframes noiseDim {
      0%, 8% { opacity: 0.92; }
      20%, 85% { opacity: 0.14; }
      94%, 100% { opacity: 0.92; }
    }
    @keyframes nameLight {
      0%, 7% { opacity: 0; }
      18%, 85% { opacity: 1; }
      93%, 100% { opacity: 0; }
    }
    @keyframes sheenSweep {
      0%, 24% { transform: translateX(-180px); opacity: 0; }
      30% { opacity: 0.55; }
      48% { transform: translateX(${Math.ceil(gridCols * nPitch) + 120}px); opacity: 0; }
      100% { transform: translateX(${Math.ceil(gridCols * nPitch) + 120}px); opacity: 0; }
    }
    .n-noise { animation: noiseDim 12s ease-in-out infinite; }
    .sheen { animation: sheenSweep 12s ease-in-out infinite; }
  `;
  for (let i = 0; i <= 24; i++) {
    delayCss += `.p-d${i} { animation: popLoop 12s ease-out infinite; animation-delay: ${(i * 0.045).toFixed(3)}s; }\n`;
  }
  for (let i = 0; i < 30; i++) {
    delayCss += `.nm-c${i} { animation: nameLight 12s ease-out infinite; animation-delay: ${(0.25 + i * 0.045).toFixed(3)}s; }\n`;
  }

  const gridPixelH = gridRows * nPitch;
  const gridPixelW = gridCols * nPitch;
  const roleY = ny0 + gridPixelH + 54;
  const locY = roleY + 34;

  const body = `
    <defs>
      <clipPath id="${idPrefix}-name-clip">
        <rect x="${nx0}" y="${ny0}" width="${gridPixelW.toFixed(1)}" height="${gridPixelH.toFixed(1)}" rx="6" />
      </clipPath>
      <linearGradient id="${idPrefix}-sheen-grad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0" />
        <stop offset="50%" stop-color="#FFFFFF" stop-opacity="${theme.mode === "dark" ? "0.42" : "0.6"}" />
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
      </linearGradient>
    </defs>
    <g>${portraitRects}</g>
    <g>${bgNoiseRects}</g>
    <g>${activeNameRects}</g>
    <g clip-path="url(#${idPrefix}-name-clip)">
      <rect class="sheen" x="${nx0}" y="${ny0 - 8}" width="130" height="${(gridPixelH + 16).toFixed(1)}" fill="url(#${idPrefix}-sheen-grad)" opacity="0" />
    </g>
    <text x="${nx0}" y="${roleY}" class="mono" font-size="19.5" font-weight="700" fill="${theme.text}">${esc(config.role)}</text>
    <rect x="${nx0}" y="${locY - 12}" width="10" height="10" rx="2" fill="${theme.accent}" />
    <text x="${nx0 + 20}" y="${locY - 2}" class="mono" font-size="15.5" fill="${theme.secondary}">${esc(config.location)}</text>
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: `${config.headerName} — ${config.role} (${config.location})`,
    fontCss,
    extraCss: delayCss,
    body,
  });
}

// 2. ABOUT CARD (git log --graph)
async function renderAbout(theme) {
  const W = 1280;
  const commits = config.about || [];
  const rowGap = 40;
  const startY = 88;
  const H = startY + commits.length * rowGap + 24;
  const idPrefix = `abt-${theme.mode}`;

  const allText = "about git log --graph (HEAD -> main) " + commits.map((c) => `${c.message} ${c.date}`).join(" ");
  const fontCss = await buildFontCss(allText);

  const lineTop = startY - 6;
  const lineLen = Math.max(10, (commits.length - 1) * rowGap);

  let extraCss = `
    @keyframes branchDraw {
      0%, 5% { stroke-dashoffset: ${lineLen}; opacity: 0.2; }
      24%, 86% { stroke-dashoffset: 0; opacity: 1; }
      94%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0.2; }
    }
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: branchDraw 12s ease-in-out infinite;
    }
  `;

  let rowsMarkup = "";
  commits.forEach((c, idx) => {
    const y = startY + idx * rowGap;
    const sha = shortHash(c.message);
    extraCss += `.ab-r${idx} { animation: rowFade 12s ease-out infinite; animation-delay: ${(idx * 0.16).toFixed(2)}s; }\n`;

    const nodeSquare =
      idx === 0
        ? `<rect x="40" y="${y - 11}" width="12" height="12" rx="2.5" fill="${theme.card}" stroke="${theme.accent}" stroke-width="2.4" />`
        : `<rect x="40" y="${y - 11}" width="12" height="12" rx="2.5" fill="${theme.accent}" />`;

    const rowTextMarkup =
      idx === 0
        ? `<text x="154" y="${y}" class="mono" font-size="15.5" font-weight="700" fill="${theme.mode === "dark" ? "#FF5A5E" : "#E1141A"}">(HEAD -&gt; main)</text>
           <text x="296" y="${y}" class="mono" font-size="15.5" font-weight="700" fill="${theme.text}">${esc(c.message)}</text>`
        : `<text x="154" y="${y}" class="mono" font-size="15.5" font-weight="700" fill="${theme.text}">${esc(c.message)}</text>`;

    rowsMarkup += `
      <g class="ab-r${idx}">
        ${nodeSquare}
        <text x="72" y="${y}" class="mono" font-size="15" fill="${theme.secondary}">${sha}</text>
        ${rowTextMarkup}
        <text x="${W - 42}" y="${y}" text-anchor="end" class="mono" font-size="14" fill="${theme.secondary}">${esc(c.date)}</text>
      </g>
    `;
  });

  const body = `
    <rect x="34" y="30" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="56" y="40.5" class="mono" font-size="17" font-weight="700" fill="${theme.text}">about</text>
    <text x="120" y="40.5" class="mono" font-size="15" fill="${theme.secondary}">git log --graph</text>
    <line class="branch-line" x1="46" y1="${lineTop}" x2="46" y2="${lineTop + lineLen}" stroke="${theme.accent}" stroke-width="2.5" />
    ${rowsMarkup}
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: "About — git log commit timeline",
    fontCss,
    extraCss,
    body,
  });
}

// 3. STACK CARD (8 square tiles per row, flipping in one by one)
async function renderStack(theme) {
  const W = 1280;
  const items = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const tileSize = 132;
  const gap = 18;
  const totalGridW = cols * tileSize + (cols - 1) * gap; // 1182
  const x0 = Math.floor((W - totalGridW) / 2); // 49
  const y0 = 72;
  const H = y0 + rows * tileSize + (rows - 1) * gap + 36;
  const idPrefix = `stk-${theme.mode}`;

  const textUsed = `stack ls ~/stack | wc -l ${items.length} ` + items.map((i) => i.name).join(" ");
  const fontCss = await buildFontCss(textUsed);

  let extraCss = "";
  let tilesMarkup = "";

  items.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const tx = x0 + col * (tileSize + gap);
    const ty = y0 + row * (tileSize + gap);
    const cx = tx + tileSize / 2;

    extraCss += `.st-t${idx} { transform-origin: ${cx}px ${ty + tileSize / 2}px; animation: tileFlip 12s ease-out infinite; animation-delay: ${(idx * 0.08).toFixed(2)}s; }\n`;

    let iconFill = item.color;
    if (!iconFill) {
      iconFill = theme.mode === "dark" ? "#FBF3EC" : "#1E0B0C";
    }
    const iconSvg = renderIconMarkup(item.slug, cx - 21, ty + 28, 42, iconFill);

    tilesMarkup += `
      <g class="st-t${idx}">
        <rect x="${tx}" y="${ty}" width="${tileSize}" height="${tileSize}" rx="12" fill="${theme.tileBg}" stroke="${theme.border}" stroke-width="1.2" />
        ${iconSvg}
        <text x="${cx}" y="${ty + 104}" text-anchor="middle" class="mono" font-size="13.5" font-weight="700" fill="${theme.text}">${esc(item.name)}</text>
      </g>
    `;
  });

  const body = `
    <rect x="34" y="30" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="56" y="40.5" class="mono" font-size="17" font-weight="700" fill="${theme.text}">stack</text>
    <text x="122" y="40.5" class="mono" font-size="15" fill="${theme.secondary}">ls ~/stack | wc -l  ${items.length}</text>
    ${tilesMarkup}
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: `Tech Stack — ${items.length} core tools`,
    fontCss,
    extraCss,
    body,
  });
}

// 4. STATS CARD (half width 630 x 340, towers of stacked blocks on a log scale)
async function renderStats(theme, ghData) {
  const W = 630;
  const H = 340;
  const idPrefix = `sts-${theme.mode}`;
  const s = ghData.stats;
  const metrics = [
    { key: "commits", label: "commits", value: s.commits || 0 },
    { key: "prs", label: "PRs", value: s.prs || 0 },
    { key: "issues", label: "issues", value: s.issues || 0 },
    { key: "stars", label: "stars", value: s.stars || 0 },
    { key: "repos", label: "repos", value: s.repos || 0 },
  ];

  const textUsed = "stats gh api --stats Sample data " + metrics.map((m) => `${m.label} ${m.value}`).join(" ");
  const fontCss = await buildFontCss(textUsed);

  const maxLog = Math.max(1.5, ...metrics.map((m) => Math.log10(m.value + 1)));
  const maxBlocks = 8;
  const baseY = 274;
  const blockW = 54;
  const blockH = 16;
  const blockPitch = 21;

  let extraCss = `
    @keyframes dropBlock {
      0%, 6% { opacity: 0; transform: translateY(-18px); }
      18%, 86% { opacity: 1; transform: translateY(0px); }
      94%, 100% { opacity: 0; transform: translateY(-18px); }
    }
  `;

  let towersMarkup = "";
  metrics.forEach((m, colIdx) => {
    const colCenter = 78 + colIdx * 118;
    const bx = colCenter - blockW / 2;
    const blocksCount =
      m.value === 0
        ? 0
        : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks)));

    // Empty ghost tower slots in subtle grid shade
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * blockPitch;
      towersMarkup += `<rect x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="3.5" fill="${theme.squares[0]}" opacity="0.55" />`;
    }

    // Active dropped blocks
    for (let b = 0; b < blocksCount; b++) {
      const by = baseY - (b + 1) * blockPitch;
      const shadeIdx = Math.min(4, 1 + Math.floor(((b + 1) / maxBlocks) * 3.8));
      const cls = `tw-${colIdx}-${b}`;
      extraCss += `.${cls} { animation: dropBlock 12s ease-out infinite; animation-delay: ${(colIdx * 0.14 + b * 0.06).toFixed(2)}s; }\n`;
      towersMarkup += `<rect class="${cls}" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="3.5" fill="${theme.squares[shadeIdx]}" />`;
    }

    const numY = baseY - Math.max(1, blocksCount) * blockPitch - (blocksCount === 0 ? 0 : 10);
    const labelCls = `tw-lbl-${colIdx}`;
    extraCss += `.${labelCls} { animation: rowFade 12s ease-out infinite; animation-delay: ${(0.2 + colIdx * 0.14).toFixed(2)}s; }\n`;

    towersMarkup += `
      <text class="mono ${labelCls}" x="${colCenter}" y="${Math.min(baseY - 12, numY)}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${m.value}</text>
      <text x="${colCenter}" y="306" text-anchor="middle" class="mono" font-size="13.5" fill="${theme.secondary}">${m.label}</text>
    `;
  });

  const body = `
    <rect x="28" y="28" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="48" y="38.5" class="mono" font-size="16.5" font-weight="700" fill="${theme.text}">stats</text>
    <text x="110" y="38.5" class="mono" font-size="14" fill="${theme.secondary}">log10 block towers</text>
    ${sampleBadge(theme, W - 118, 22, ghData.sample)}
    ${towersMarkup}
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: `GitHub Stats — ${s.commits} commits, ${s.prs} PRs, ${s.repos} repos`,
    fontCss,
    extraCss,
    body,
  });
}

// 5. LANGUAGES CARD (half width 630 x 340, 10x10 grid = 100 squares, 1% each)
async function renderLanguages(theme, ghData) {
  const W = 630;
  const H = 340;
  const idPrefix = `lng-${theme.mode}`;

  const rawLangs = (ghData.languages || []).filter((l) => l.size > 0);
  const totalBytes = rawLangs.reduce((acc, l) => acc + l.size, 0) || 1;
  const top = rawLangs.slice(0, 5);
  const restBytes = rawLangs.slice(5).reduce((acc, l) => acc + l.size, 0);
  if (restBytes > 0) top.push({ name: "Other", size: restBytes });

  // Allocate exact 100 integer squares summing to 100
  const entries = top.map((l, idx) => {
    const exact = (l.size / totalBytes) * 100;
    return {
      name: l.name,
      exact,
      count: Math.max(1, Math.round(exact)),
      color: theme.langShades[idx % theme.langShades.length],
    };
  });
  let sum = entries.reduce((a, e) => a + e.count, 0);
  while (sum > 100) {
    const biggest = entries.reduce((a, b) => (a.count > b.count ? a : b));
    biggest.count--;
    sum--;
  }
  while (sum < 100 && entries.length > 0) {
    entries[0].count++;
    sum++;
  }

  const squareColors = [];
  for (const e of entries) {
    for (let i = 0; i < e.count; i++) squareColors.push(e.color);
  }
  while (squareColors.length < 100) squareColors.push(theme.squares[0]);

  const textUsed =
    "languages 100 squares · 1% each Sample data " +
    entries.map((e) => `${e.name} ${e.count}%`).join(" ");
  const fontCss = await buildFontCss(textUsed);

  const gx0 = 32;
  const gy0 = 72;
  const cell = 19;
  const pitch = 23.5;

  let extraCss = "";
  for (let b = 0; b < 25; b++) {
    extraCss += `.lg-b${b} { animation: popLoop 12s ease-out infinite; animation-delay: ${(b * 0.055).toFixed(3)}s; }\n`;
  }

  let gridMarkup = "";
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gx0 + c * pitch;
    const y = gy0 + r * pitch;
    const bucket = Math.floor(i / 4);
    // Ghost base square + animated filled percentage square
    gridMarkup += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="3.8" fill="${theme.squares[0]}" opacity="0.5" />`;
    gridMarkup += `<rect class="lg-b${bucket}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="3.8" fill="${squareColors[i]}" />`;
  }

  let legendMarkup = "";
  entries.forEach((e, idx) => {
    const ly = 92 + idx * 36;
    legendMarkup += `
      <rect x="304" y="${ly - 12}" width="14" height="14" rx="3" fill="${e.color}" />
      <text x="328" y="${ly}" class="mono" font-size="14.5" font-weight="700" fill="${theme.text}">${esc(e.name)}</text>
      <text x="${W - 32}" y="${ly}" text-anchor="end" class="mono" font-size="14" fill="${theme.secondary}">${e.count}%</text>
    `;
  });

  const body = `
    <rect x="28" y="28" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="48" y="38.5" class="mono" font-size="16.5" font-weight="700" fill="${theme.text}">languages</text>
    <text x="150" y="38.5" class="mono" font-size="14" fill="${theme.secondary}">100 squares · 1% each</text>
    ${sampleBadge(theme, W - 118, 22, ghData.sample)}
    ${gridMarkup}
    ${legendMarkup}
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: "Languages — 100 squares language breakdown",
    fontCss,
    extraCss,
    body,
  });
}

// 6. STREAK CARD (1280 x 268, full year graph + longest streak lighting up day by day)
async function renderStreak(theme, ghData) {
  const W = 1280;
  const H = 268;
  const idPrefix = `str-${theme.mode}`;

  const weeks = ghData.calendar.weeks || [];
  const flatDays = [];
  weeks.forEach((w, wi) => {
    (w.contributionDays || []).forEach((d, di) => {
      flatDays.push({ ...d, wi, di });
    });
  });

  // Compute longest streak & current streak
  let longest = { len: 0, start: "", end: "", indices: [] };
  let curRun = [];
  flatDays.forEach((d, idx) => {
    if ((d.contributionCount || 0) > 0) {
      curRun.push(idx);
      if (curRun.length >= longest.len) {
        longest = {
          len: curRun.length,
          start: flatDays[curRun[0]].date,
          end: d.date,
          indices: [...curRun],
        };
      }
    } else {
      curRun = [];
    }
  });

  // Current streak (from today or yesterday backwards)
  let current = { len: 0, start: "", end: "" };
  let idx = flatDays.length - 1;
  if (idx >= 0 && (flatDays[idx].contributionCount || 0) === 0) idx--;
  const cIndices = [];
  while (idx >= 0 && (flatDays[idx].contributionCount || 0) > 0) {
    cIndices.unshift(idx);
    idx--;
  }
  if (cIndices.length > 0) {
    current = {
      len: cIndices.length,
      start: flatDays[cIndices[0]].date,
      end: flatDays[cIndices[cIndices.length - 1]].date,
    };
  }

  const fmtRange = (s, e) => (s && e ? (s === e ? s : `${s} -> ${e}`) : "no active range");
  const totalContrib = ghData.calendar.totalContributions || 0;

  const textUsed = `streak git log --since=1.year ${totalContrib} total contributions ${current.len}d current ${longest.len}d longest ${fmtRange(longest.start, longest.end)} ${fmtRange(current.start, current.end)} Sample data`;
  const fontCss = await buildFontCss(textUsed);

  const gx0 = 36;
  const gy0 = 78;
  const cell = 12;
  const pitch = 15.2;

  const longestMap = new Map();
  longest.indices.forEach((dayIdx, stepIdx) => longestMap.set(dayIdx, stepIdx));

  const lvlIndex = (lvl) => {
    if (lvl === "FIRST_QUARTILE") return 1;
    if (lvl === "SECOND_QUARTILE") return 2;
    if (lvl === "THIRD_QUARTILE") return 3;
    if (lvl === "FOURTH_QUARTILE") return 4;
    return 0;
  };

  let extraCss = `
    @keyframes streakGlow {
      0%, 24% { opacity: 0; }
      34%, 86% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;
  for (let w = 0; w < 54; w++) {
    extraCss += `.cal-w${w} { animation: popLoop 12s ease-out infinite; animation-delay: ${(w * 0.022).toFixed(3)}s; }\n`;
  }
  const streakSteps = Math.max(1, longest.indices.length);
  for (let s = 0; s < streakSteps; s++) {
    extraCss += `.str-s${s} { animation: streakGlow 12s ease-out infinite; animation-delay: ${(0.25 + (s / streakSteps) * 1.1).toFixed(3)}s; }\n`;
  }

  let calMarkup = "";
  flatDays.forEach((d, flatIdx) => {
    const x = gx0 + d.wi * pitch;
    const y = gy0 + d.di * pitch;
    const shade = theme.squares[lvlIndex(d.contributionLevel)];
    calMarkup += `<rect class="cal-w${d.wi}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="2.6" fill="${shade}" />`;

    if (longestMap.has(flatIdx)) {
      const step = longestMap.get(flatIdx);
      const hiFill = theme.mode === "dark" ? "#FF5A5E" : "#E1141A";
      const hiStroke = theme.mode === "dark" ? "#FBF3EC" : "#1E0B0C";
      calMarkup += `<rect class="str-s${step}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="2.6" fill="${hiFill}" stroke="${hiStroke}" stroke-width="1" />`;
    }
  });

  // Right stats summary panel
  const rx = 876;
  const body = `
    <rect x="34" y="28" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="56" y="38.5" class="mono" font-size="17" font-weight="700" fill="${theme.text}">streak</text>
    <text x="130" y="38.5" class="mono" font-size="14.5" fill="${theme.secondary}">contribution calendar · longest streak replay</text>
    ${sampleBadge(theme, W - 126, 22, ghData.sample)}

    ${calMarkup}

    <line x1="854" y1="68" x2="854" y2="232" stroke="${theme.border}" stroke-width="1.2" />

    <text x="${rx}" y="94" class="mono" font-size="12.5" fill="${theme.secondary}">TOTAL CONTRIBUTIONS</text>
    <text x="${rx}" y="120" class="mono" font-size="24" font-weight="700" fill="${theme.text}">${totalContrib}</text>

    <text x="${rx + 195}" y="94" class="mono" font-size="12.5" fill="${theme.secondary}">CURRENT STREAK</text>
    <text x="${rx + 195}" y="120" class="mono" font-size="24" font-weight="700" fill="${theme.text}">${current.len} days</text>
    <text x="${rx + 195}" y="140" class="mono" font-size="11" fill="${theme.secondary}">${esc(fmtRange(current.start, current.end))}</text>

    <rect x="${rx}" y="164" width="10" height="10" rx="2" fill="${theme.mode === "dark" ? "#FF5A5E" : "#E1141A"}" />
    <text x="${rx + 18}" y="173" class="mono" font-size="12.5" font-weight="700" fill="${theme.mode === "dark" ? "#FF5A5E" : "#E1141A"}">LONGEST STREAK</text>
    <text x="${rx}" y="202" class="mono" font-size="26" font-weight="700" fill="${theme.text}">${longest.len} days</text>
    <text x="${rx}" y="224" class="mono" font-size="12" fill="${theme.secondary}">${esc(fmtRange(longest.start, longest.end))}</text>
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: `Contribution Streak — ${totalContrib} contributions, longest streak ${longest.len} days`,
    fontCss,
    extraCss,
    body,
  });
}

// 7A. PROJECTS HEADING CARD (1280 x 58)
async function renderProjectsHeading(theme) {
  const W = 1280;
  const H = 58;
  const idPrefix = `prjh-${theme.mode}`;
  const textUsed = `projects ls ~/featured --top=4 click any card to open repository`;
  const fontCss = await buildFontCss(textUsed);

  let squares = "";
  for (let i = 0; i < 5; i++) {
    squares += `<rect x="${W - 116 + i * 16}" y="23" width="11" height="11" rx="2" fill="${theme.squares[i]}" />`;
  }

  const body = `
    <rect x="34" y="23" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="56" y="33.5" class="mono" font-size="17" font-weight="700" fill="${theme.text}">projects</text>
    <text x="150" y="33.5" class="mono" font-size="14.5" fill="${theme.secondary}">ls ~/featured --top=4</text>
    ${squares}
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: "Featured Projects",
    fontCss,
    body,
  });
}

// 7B. PROJECT INDIVIDUAL CARD (630 x 196)
async function renderProjectCard(theme, proj, index) {
  const W = 630;
  const H = 196;
  const idPrefix = `prj${index}-${theme.mode}`;
  const textUsed = `${proj.name} ${proj.description} ${proj.language} ${(proj.tags || []).join(" ")}`;
  const fontCss = await buildFontCss(textUsed);

  // Word-wrap description onto max 2 lines (~54 chars per line)
  const words = (proj.description || "").split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 52 && lines.length < 1) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur);

  // Decorative mini 4x2 square matrix top-right
  let miniGrid = "";
  let extraCss = `.pj-body { animation: rowFade 12s ease-out infinite; animation-delay: ${(index * 0.12).toFixed(2)}s; }\n`;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const si = Math.min(4, c + r);
      const idx = r * 4 + c;
      extraCss += `.mg-${idx} { animation: popLoop 12s ease-out infinite; animation-delay: ${(idx * 0.07).toFixed(2)}s; }\n`;
      miniGrid += `<rect class="mg-${idx}" x="${W - 88 + c * 15}" y="${26 + r * 15}" width="11" height="11" rx="2.2" fill="${theme.squares[si]}" />`;
    }
  }

  // Tags pills
  let tagX = 162;
  let tagsMarkup = "";
  for (const tag of (proj.tags || []).slice(0, 3)) {
    const tw = tag.length * 8.6 + 20;
    tagsMarkup += `
      <rect x="${tagX.toFixed(1)}" y="144" width="${tw.toFixed(1)}" height="24" rx="6" fill="${theme.tileBg}" stroke="${theme.border}" stroke-width="1" />
      <text x="${(tagX + tw / 2).toFixed(1)}" y="160" text-anchor="middle" class="mono" font-size="12" fill="${theme.secondary}">${esc(tag)}</text>
    `;
    tagX += tw + 8;
  }

  const body = `
    <g class="pj-body">
      <rect x="28" y="30" width="12" height="12" rx="2.5" fill="${theme.accent}" />
      <text x="50" y="41.5" class="mono" font-size="18" font-weight="700" fill="${theme.text}">${esc(proj.name)}</text>

      <text x="28" y="80" class="mono" font-size="14" fill="${theme.secondary}">${esc(lines[0] || "")}</text>
      ${lines[1] ? `<text x="28" y="102" class="mono" font-size="14" fill="${theme.secondary}">${esc(lines[1])}</text>` : ""}

      <rect x="28" y="150" width="11" height="11" rx="2.2" fill="${proj.languageColor || theme.accent}" />
      <text x="46" y="160" class="mono" font-size="13" font-weight="700" fill="${theme.text}">${esc(proj.language)}</text>
      ${tagsMarkup}
    </g>
    ${miniGrid}
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: `${proj.name} — ${proj.description}`,
    fontCss,
    extraCss,
    body,
  });
}

// 8. LINK BUTTON CARD (300 x 76, displayed at 23% width)
async function renderLinkCard(theme, link, index) {
  const W = 300;
  const H = 76;
  const idPrefix = `lnk${index}-${theme.mode}`;
  const textUsed = `${link.label} ${link.handle || ""}`;
  const fontCss = await buildFontCss(textUsed);

  const iconSvg = renderIconMarkup(link.slug, 24, 24, 28, theme.accent);
  const extraCss = `.lk-g { animation: rowFade 12s ease-out infinite; animation-delay: ${(index * 0.1).toFixed(2)}s; }`;

  const body = `
    <g class="lk-g">
      ${iconSvg}
      <text x="68" y="34" class="mono" font-size="15.5" font-weight="700" fill="${theme.text}">${esc(link.label)}</text>
      <text x="68" y="54" class="mono" font-size="12" fill="${theme.secondary}">${esc(link.handle || "")}</text>
      <rect x="${W - 30}" y="33" width="10" height="10" rx="2" fill="${theme.squares[3]}" />
    </g>
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: `${link.label} (${link.handle || link.url})`,
    fontCss,
    extraCss,
    body,
  });
}

// 9. FOOTER CARD (1280 x 104: git push origin main -> progress bar of squares -> Everything up-to-date)
async function renderFooter(theme) {
  const W = 1280;
  const H = 104;
  const idPrefix = `ftr-${theme.mode}`;
  const textUsed = "$ git push origin main Everything up-to-date";
  const fontCss = await buildFontCss(textUsed);

  const numSq = 28;
  const sqX0 = 338;
  const sqPitch = 19;

  let extraCss = `
    @keyframes doneAppear {
      0%, 34% { opacity: 0; }
      44%, 86% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    .ftr-done { animation: doneAppear 12s ease-out infinite; }
  `;

  let barMarkup = "";
  for (let i = 0; i < numSq; i++) {
    const x = sqX0 + i * sqPitch;
    const shade = theme.squares[Math.min(4, 1 + Math.floor((i / numSq) * 4))];
    extraCss += `.fb-${i} { animation: popLoop 12s ease-out infinite; animation-delay: ${(0.2 + i * 0.045).toFixed(3)}s; }\n`;
    barMarkup += `<rect x="${x}" y="45" width="13" height="13" rx="2.6" fill="${theme.squares[0]}" opacity="0.55" />`;
    barMarkup += `<rect class="fb-${i}" x="${x}" y="45" width="13" height="13" rx="2.6" fill="${shade}" />`;
  }

  const body = `
    <rect x="34" y="46" width="11" height="11" rx="2" fill="${theme.accent}" />
    <text x="56" y="57" class="mono" font-size="15.5" font-weight="700" fill="${theme.text}">$ git push origin main</text>
    ${barMarkup}
    <text class="mono ftr-done" x="${W - 38}" y="57" text-anchor="end" font-size="15" font-weight="700" fill="${theme.mode === "dark" ? "#FF5A5E" : "#E1141A"}">Everything up-to-date</text>
  `;

  return wrapSvg({
    idPrefix,
    width: W,
    height: H,
    theme,
    title: "git push origin main — Everything up-to-date",
    fontCss,
    extraCss,
    body,
  });
}

function pictureBlock(baseName, alt, widthPct = "100%") {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${baseName}-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/${baseName}-light.svg">
  <img alt="${esc(alt)}" src="./profile/cards/${baseName}-dark.svg" width="${widthPct}">
</picture>`;
}

function generateReadme() {
  const p = config.projects || [];
  const l = config.links || [];

  return `<div align="center">

${pictureBlock("header", `${config.headerName} — ${config.role}`, "100%")}

<br/>

${pictureBlock("about", "About me — git log commit graph", "100%")}

<br/>

${pictureBlock("stack", `Tech stack — ${(config.stack || []).length} tools`, "100%")}

<br/>

<p align="center">
  ${pictureBlock("stats", "GitHub stats block towers", "49%")}
  ${pictureBlock("languages", "Top languages — 100 squares (1% each)", "49%")}
</p>

${pictureBlock("streak", "GitHub contribution graph and longest streak", "100%")}

<br/>

${pictureBlock("projects-heading", "Featured GitHub projects", "100%")}

<p align="center">
  <a href="${esc(p[0]?.url || "#")}">${pictureBlock("project-1", `${p[0]?.name} — ${p[0]?.description}`, "49%")}</a>
  <a href="${esc(p[1]?.url || "#")}">${pictureBlock("project-2", `${p[1]?.name} — ${p[1]?.description}`, "49%")}</a>
</p>

<p align="center">
  <a href="${esc(p[2]?.url || "#")}">${pictureBlock("project-3", `${p[2]?.name} — ${p[2]?.description}`, "49%")}</a>
  <a href="${esc(p[3]?.url || "#")}">${pictureBlock("project-4", `${p[3]?.name} — ${p[3]?.description}`, "49%")}</a>
</p>

<p align="center">
  <a href="${esc(l[0]?.url || "#")}">${pictureBlock("link-1", `${l[0]?.label} link`, "23%")}</a>
  <a href="${esc(l[1]?.url || "#")}">${pictureBlock("link-2", `${l[1]?.label} link`, "23%")}</a>
  <a href="${esc(l[2]?.url || "#")}">${pictureBlock("link-3", `${l[2]?.label} link`, "23%")}</a>
  <a href="${esc(l[3]?.url || "#")}">${pictureBlock("link-4", `${l[3]?.label} link`, "23%")}</a>
</p>

${pictureBlock("footer", "git push origin main — Everything up-to-date", "100%")}

</div>
`;
}

async function main() {
  fs.mkdirSync(cardsDir, { recursive: true });
  const ghData = loadGitHubData();
  const avatarCells = await extractAvatarGrid(config.avatar || "profile/avatar.jpg");

  for (const mode of ["light", "dark"]) {
    const theme = THEMES[mode];
    const files = [
      [`header-${mode}.svg`, await renderHeader(theme, avatarCells)],
      [`about-${mode}.svg`, await renderAbout(theme)],
      [`stack-${mode}.svg`, await renderStack(theme)],
      [`stats-${mode}.svg`, await renderStats(theme, ghData)],
      [`languages-${mode}.svg`, await renderLanguages(theme, ghData)],
      [`streak-${mode}.svg`, await renderStreak(theme, ghData)],
      [`projects-heading-${mode}.svg`, await renderProjectsHeading(theme)],
      [`footer-${mode}.svg`, await renderFooter(theme)],
    ];

    for (let i = 0; i < 4; i++) {
      const proj = config.projects[i];
      if (proj) {
        files.push([`project-${i + 1}-${mode}.svg`, await renderProjectCard(theme, proj, i + 1)]);
      }
    }

    for (let i = 0; i < 4; i++) {
      const link = config.links[i];
      if (link) {
        files.push([`link-${i + 1}-${mode}.svg`, await renderLinkCard(theme, link, i + 1)]);
      }
    }

    for (const [fname, content] of files) {
      fs.writeFileSync(path.join(cardsDir, fname), content, "utf8");
    }
  }

  fs.writeFileSync(readmePath, generateReadme(), "utf8");
  console.log(`Rendered 32 light & dark SVG cards into profile/cards/ and updated README.md (sample=${ghData.sample}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
