import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const assetsDir = path.join(clientRoot, 'assets');

const FOREGROUND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" fill="none">
  <defs>
    <linearGradient id="emeraldArc" x1="18%" y1="75%" x2="48%" y2="18%">
      <stop offset="0%" stop-color="#059669" />
      <stop offset="100%" stop-color="#34D399" />
    </linearGradient>
    <linearGradient id="violetArc" x1="52%" y1="18%" x2="84%" y2="75%">
      <stop offset="0%" stop-color="#A78BFA" />
      <stop offset="100%" stop-color="#7C3AED" />
    </linearGradient>
    <linearGradient id="redArc" x1="25%" y1="80%" x2="78%" y2="80%">
      <stop offset="0%" stop-color="#F87171" />
      <stop offset="100%" stop-color="#DC2626" />
    </linearGradient>
    <linearGradient id="centerTwo" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" />
      <stop offset="60%" stop-color="#FDE68A" />
      <stop offset="100%" stop-color="#F59E0B" />
    </linearGradient>
  </defs>

  <!-- Scaled to ~64% inside Android Adaptive Icon safe zone -->
  <g transform="translate(512, 512) scale(1.32) translate(-256, -256)">
    <path
      d="M 105.8 316.7 A 162 162 0 0 1 233.5 95.6 L 243.5 166.9 A 90 90 0 0 0 172.6 289.7 Z"
      fill="url(#emeraldArc)"
      stroke="#6EE7B7"
      stroke-opacity="0.35"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path
      d="M 278.5 95.6 A 162 162 0 0 1 406.2 316.7 L 339.4 289.7 A 90 90 0 0 0 268.5 166.9 Z"
      fill="url(#violetArc)"
      stroke="#DDD6FE"
      stroke-opacity="0.35"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path
      d="M 383.7 355.7 A 162 162 0 0 1 128.3 355.7 L 185.1 311.4 A 90 90 0 0 0 326.9 311.4 Z"
      fill="url(#redArc)"
      stroke="#FCA5A5"
      stroke-opacity="0.35"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <circle cx="256" cy="256" r="76" fill="#0B0F19" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="3" />
    <path
      d="M 228 232 C 228 214 241 203 257 203 C 274 203 286 213 286 229 C 286 242 278 251 263 263 L 243 279 L 287 279 L 287 297 L 222 297 L 222 282 L 253 256 C 263 247 268 240 268 231 C 268 224 263 219 256 219 C 249 219 245 224 245 232 Z"
      fill="url(#centerTwo)"
    />
    <path
      d="M 256 66 L 261.5 82.5 L 278 88 L 261.5 93.5 L 256 110 L 250.5 93.5 L 234 88 L 250.5 82.5 Z"
      fill="#FDE68A"
    />
  </g>
</svg>`;

const FULL_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" fill="none">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="35%" r="68%">
      <stop offset="0%" stop-color="#172033" />
      <stop offset="65%" stop-color="#0B0F19" />
      <stop offset="100%" stop-color="#070A12" />
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bgGlow)" />
  <circle cx="512" cy="512" r="364" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="4" />
</svg>`;

async function main() {
  await fs.mkdir(assetsDir, { recursive: true });

  // 1. icon-background.png (solid #0B0F19 1024x1024)
  await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 4,
      background: { r: 11, g: 15, b: 25, alpha: 1 },
    },
  })
    .png()
    .toFile(path.join(assetsDir, 'icon-background.png'));

  // 2. icon-foreground.png (1024x1024 transparent with centered adaptive-safe motif)
  const foregroundBuf = await sharp(Buffer.from(FOREGROUND_SVG))
    .resize(1024, 1024)
    .png()
    .toBuffer();
  await fs.writeFile(path.join(assetsDir, 'icon-foreground.png'), foregroundBuf);

  // 3. icon-only.png (1024x1024 full-bleed dark icon for legacy/rounded launcher masks)
  const bgGlowBuf = await sharp(Buffer.from(FULL_ICON_SVG))
    .resize(1024, 1024)
    .png()
    .toBuffer();
  const fullBadgeSvg = await fs.readFile(
    path.join(clientRoot, 'public', 'app-icon.svg'),
  );
  const badgeResized = await sharp(fullBadgeSvg).resize(880, 880).png().toBuffer();

  await sharp(bgGlowBuf)
    .composite([{ input: badgeResized, gravity: 'center' }])
    .png()
    .toFile(path.join(assetsDir, 'icon-only.png'));

  // 4. splash.png (2732x2732 #0B0F19 with centered Color2Win logo)
  const splashLogo = await sharp(fullBadgeSvg).resize(680, 680).png().toBuffer();
  await sharp({
    create: {
      width: 2732,
      height: 2732,
      channels: 4,
      background: { r: 11, g: 15, b: 25, alpha: 1 },
    },
  })
    .composite([{ input: splashLogo, gravity: 'center' }])
    .png()
    .toFile(path.join(assetsDir, 'splash.png'));

  console.log('[Assets] Generated icon-only.png, icon-foreground.png, icon-background.png, splash.png');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
