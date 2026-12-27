import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

export const shots = Object.entries({
  100044: 181,
  100056: 182,
  100103: 183,
  100112: 184,
  100119: 185,
  100452: 184,
}).map(([id, page]) => ({ file: "IMG_20261227_" + id + ".jpg", page }));

export async function prepare(
  file: string,
  size: number,
  quality: number,
  upright = false,
) {
  const image = sharp("../../sample_pages/Photos-1-001/" + file).autoOrient();
  if (upright) {
    if (!shots.some((s) => s.file === file && [182, 185].includes(s.page)))
      throw Error("No manual rotation for " + file);
    image.rotate(270);
  }
  const copy = await image
    .resize(size, size, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality })
    .toBuffer();
  const m = await sharp(copy).metadata();
  if (
    m.exif ||
    m.xmp ||
    m.iptc ||
    m.icc ||
    m.orientation ||
    Math.max(m.width, m.height) > size
  )
    throw Error("Invalid image " + file);
  const dir = "local/" + size + "-" + quality + (upright ? "-upright" : "");
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + "/" + file, copy);
  return copy;
}
