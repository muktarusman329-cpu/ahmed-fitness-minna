import {
  CanvasTexture,
  DataTexture,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";

/**
 * A small tangent-space normal map with a cross-hatch height field. Generated
 * at runtime so the template ships no texture files and no licensed imagery.
 */
export function createKnurlNormalTexture(size = 256): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const frequency = Math.PI * 2 * 9;
  const strength = 0.55;

  const height = (x: number, y: number) => {
    const u = (x / size) * frequency;
    const v = (y / size) * frequency;
    return (Math.sin(u + v) + Math.sin(u - v)) * 0.25;
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = height(x + 1, y) - height(x - 1, y);
      const dy = height(x, y + 1) - height(x, y - 1);
      let nx = -dx * strength;
      let ny = -dy * strength;
      const nz = 1;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;

      const index = (y * size + x) * 4;
      data[index] = Math.round((nx * 0.5 + 0.5) * 255);
      data[index + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[index + 2] = Math.round((nz / length * 0.5 + 0.5) * 255);
      data[index + 3] = 255;
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(24, 9);
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function radialTexture(stops: Array<[number, string]>, size = 256): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable.");

  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createGlowTexture(color: string): CanvasTexture {
  return radialTexture([
    [0, color],
    [0.45, `${color}66`],
    [1, `${color}00`],
  ]);
}

export function createContactShadowTexture(): CanvasTexture {
  return radialTexture([
    [0, "rgba(0, 0, 0, 0.62)"],
    [0.55, "rgba(0, 0, 0, 0.25)"],
    [1, "rgba(0, 0, 0, 0)"],
  ]);
}
