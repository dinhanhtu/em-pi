import { fitWithin } from "./logic.ts";

const MAX_SIDE = 2048; // enough for an agent to read a screenshot, and keeps a phone photo from being 8 MB
const KEEP_AS_IS = 3 * 1024 * 1024;

/** The picture to upload: as picked when it is a small PNG/JPEG/WebP/GIF, otherwise scaled down (and, for formats the server does not take, such as HEIC, converted) to JPEG. */
export async function prepareImage(file: File): Promise<Blob> {
  const plain = /^image\/(png|jpeg|webp|gif)$/.test(file.type);
  if (plain && file.size <= KEEP_AS_IS && file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const { w, h } = fitWithin(bitmap.width, bitmap.height, MAX_SIDE);
  if (plain && w === bitmap.width && h === bitmap.height && file.size <= KEEP_AS_IS) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // JPEG has no transparency
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not read that picture.");
  return blob;
}
