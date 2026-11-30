import { access, copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { rawConfig } from "../gym.active.config";
import { gymConfigSchema } from "../src/config/schema";
import { createTheme } from "../src/config/theme";

/**
 * Generates the fictional demo imagery, logo and a fallback Open Graph card.
 * Files that already exist are never overwritten: replace the samples with the
 * gym's own photography and this script will leave them alone.
 */

const publicDir = path.join(process.cwd(), "public");

const config = gymConfigSchema.parse(rawConfig);
const theme = createTheme(config.colors);
const primary = theme.tokens.primary;
const accent = theme.tokens.accent;
const lavender = theme.tokens.lavender;

type PlaceholderOptions = {
  src: string;
  width: number;
  height: number;
  seed: number;
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function placeholderSvg({ width, height, seed }: Omit<PlaceholderOptions, "src">): string {
  const hues = [
    [primary, accent],
    [accent, primary],
    [lavender, accent],
    [primary, lavender],
  ] as const;
  const [first, second] = hues[seed % hues.length];
  const cx = 30 + (seed * 11) % 42;
  const cy = 34 + (seed * 7) % 30;
  const ringX = 18 + (seed * 13) % 62;
  const ringY = 50 + (seed * 5) % 26;
  const angle = -32 + (seed % 5) * 9;
  const blur = Math.round(Math.min(width, height) / 9);
  const ring = Math.round(Math.min(width, height) * (0.2 + (seed % 3) * 0.05));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0A1020"/>
      <stop offset="0.55" stop-color="#0F172A"/>
      <stop offset="1" stop-color="#131C31"/>
    </linearGradient>
    <radialGradient id="glowA" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${first}" stop-opacity="0.9"/>
      <stop offset="1" stop-color="${first}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${second}" stop-opacity="0.65"/>
      <stop offset="1" stop-color="${second}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="streak" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${first}" stop-opacity="0"/>
      <stop offset="0.5" stop-color="${first}" stop-opacity="0.32"/>
      <stop offset="1" stop-color="${second}" stop-opacity="0"/>
    </linearGradient>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="${blur}"/>
    </filter>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/>
    </filter>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <ellipse cx="${(width * cx) / 100}" cy="${(height * cy) / 100}" rx="${width * 0.4}" ry="${height * 0.42}" fill="url(#glowA)" filter="url(#soft)"/>
  <ellipse cx="${(width * (100 - cx)) / 100}" cy="${(height * (100 - cy)) / 100}" rx="${width * 0.28}" ry="${height * 0.3}" fill="url(#glowB)" filter="url(#soft)"/>
  <g transform="rotate(${angle} ${width / 2} ${height / 2})">
    <rect x="${-width * 0.1}" y="${height * 0.58}" width="${width * 1.2}" height="${height * 0.045}" fill="url(#streak)"/>
    <rect x="${-width * 0.1}" y="${height * 0.35}" width="${width * 1.2}" height="${height * 0.012}" fill="url(#streak)" opacity="0.6"/>
  </g>
  <circle cx="${(width * ringX) / 100}" cy="${(height * ringY) / 100}" r="${ring}" fill="none" stroke="${lavender}" stroke-width="${Math.max(1.5, width / 900)}" opacity="0.16"/>
  <circle cx="${(width * ringX) / 100}" cy="${(height * ringY) / 100}" r="${ring * 0.62}" fill="none" stroke="${accent}" stroke-width="${Math.max(1, width / 1200)}" opacity="0.12"/>
  <circle cx="${(width * (ringX + 26)) / 100}" cy="${(height * (ringY - 18)) / 100}" r="${ring * 0.34}" fill="${first}" opacity="0.1"/>
  <rect width="${width}" height="${height}" filter="url(#grain)" opacity="0.07"/>
</svg>`;
}

function logoSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="${escapeXml(config.brand.name)} mark">
  <defs>
    <linearGradient id="plate" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${primary}"/>
      <stop offset="1" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="#0F172A"/>
  <rect x="3" y="3" width="58" height="58" rx="14" fill="url(#plate)" opacity="0.16"/>
  <g fill="#EDE9FE">
    <rect x="17" y="21" width="6" height="22" rx="2"/>
    <rect x="41" y="21" width="6" height="22" rx="2"/>
  </g>
  <g stroke="#EDE9FE" stroke-linecap="round">
    <path d="M10 32h44" stroke-width="3"/>
    <path d="M27 18v28" stroke-width="2.2" opacity="0.75"/>
    <path d="M37 18v28" stroke-width="2.2" opacity="0.75"/>
  </g>
</svg>`;
}

function ogFallbackSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0A1020"/>
      <stop offset="1" stop-color="#131C31"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${primary}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${primary}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1010" cy="70" r="420" fill="url(#glow)"/>
  <circle cx="960" cy="330" r="190" fill="none" stroke="${lavender}" stroke-width="2" opacity="0.2"/>
  <circle cx="960" cy="330" r="120" fill="none" stroke="${accent}" stroke-width="2" opacity="0.16"/>
  <text x="68" y="122" fill="#EDE9FE" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${escapeXml(config.brand.name)}</text>
  <text x="68" y="286" fill="#EDE9FE" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="700">${escapeXml(config.hero.headline)}</text>
  <text x="68" y="360" fill="#A9B0C9" font-family="Arial, Helvetica, sans-serif" font-size="26">${escapeXml(config.seo.description)}</text>
  <text x="68" y="556" fill="#A9B0C9" font-family="Arial, Helvetica, sans-serif" font-size="22">${escapeXml(config.contact.address)}</text>
</svg>`;
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

function publicFile(src: string): string {
  return path.join(publicDir, src.replace(/^\//, ""));
}

async function ensureText(src: string, content: string, label: string): Promise<void> {
  const file = publicFile(src);
  if (await exists(file)) {
    console.log(`kept     ${label}  ${src}`);
    return;
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
  console.log(`created  ${label}  ${src}`);
}

async function ensurePlaceholder(options: PlaceholderOptions): Promise<void> {
  const file = publicFile(options.src);
  if (await exists(file)) {
    console.log(`kept     placeholder  ${options.src}`);
    return;
  }

  await mkdir(path.dirname(file), { recursive: true });
  const svg = placeholderSvg(options);
  const buffer = await sharp(Buffer.from(svg), { density: 96 })
    .webp({ quality: 84, effort: 5 })
    .toBuffer();
  await writeFile(file, buffer);
  console.log(`created  placeholder  ${options.src} (${options.width}x${options.height})`);
}

async function ensureDracoDecoders(): Promise<void> {
  const source = path.join(process.cwd(), "node_modules/three/examples/jsm/libs/draco");
  const target = publicFile("/draco");
  for (const name of ["draco_decoder.wasm", "draco_decoder.js", "draco_wasm_wrapper.js"]) {
    const file = path.join(target, name);
    if (await exists(file)) continue;
    await mkdir(target, { recursive: true });
    await copyFile(path.join(source, name), file);
    console.log(`created  draco decoder  /draco/${name}`);
  }
}

async function main(): Promise<void> {
  console.log(`Generating demo assets for ${config.brand.name}\n`);
  await ensureDracoDecoders();

  const logo = config.brand.logo;
  if (logo?.src.endsWith(".svg")) {
    await ensureText(logo.src, logoSvg(), "logo");
  }
  if (config.brand.favicon?.endsWith(".svg") && config.brand.favicon !== logo?.src) {
    if (logo?.src.endsWith(".svg")) {
      const target = publicFile(config.brand.favicon);
      if (!(await exists(target))) {
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(publicFile(logo.src), target);
        console.log(`created  favicon      ${config.brand.favicon}`);
      }
    } else {
      await ensureText(config.brand.favicon, logoSvg(), "favicon");
    }
  }

  await ensurePlaceholder({
    src: config.hero.poster.src,
    width: config.hero.poster.width,
    height: config.hero.poster.height,
    seed: 1,
  });

  for (const [index, program] of config.programs.entries()) {
    await ensurePlaceholder({
      src: program.image.src,
      width: program.image.width,
      height: program.image.height,
      seed: index + 2,
    });
  }

  for (const [index, trainer] of config.trainers.entries()) {
    await ensurePlaceholder({
      src: trainer.photo.src,
      width: trainer.photo.width,
      height: trainer.photo.height,
      seed: index + 8,
    });
  }

  for (const [index, item] of config.gallery.entries()) {
    await ensurePlaceholder({
      src: item.image.src,
      width: item.image.width,
      height: item.image.height,
      seed: index + 12,
    });
  }

  if (config.about.image) {
    await ensurePlaceholder({
      src: config.about.image.src,
      width: config.about.image.width,
      height: config.about.image.height,
      seed: 6,
    });
  }

  if (config.seo.ogImage.src.endsWith(".png")) {
    const file = publicFile(config.seo.ogImage.src);
    if (await exists(file)) {
      console.log(`kept     og fallback  ${config.seo.ogImage.src}`);
    } else {
      await mkdir(path.dirname(file), { recursive: true });
      const buffer = await sharp(Buffer.from(ogFallbackSvg()), { density: 96 })
        .png({ compressionLevel: 9 })
        .toBuffer();
      await writeFile(file, buffer);
      console.log(`created  og fallback  ${config.seo.ogImage.src}`);
    }
  }

  console.log("\nDone. Run `npm run capture:hero` with the dev server running to render the real 3D poster and per-page OG images.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
