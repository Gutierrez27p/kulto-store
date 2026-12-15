// Server-only raster decoding. Do not use in the browser or for catalog photos.
import sharp from "sharp";
import {parseArtworkDataUrl,MAX_ARTWORK_BYTES} from "./server-private-artwork.js";

export const MAX_ARTWORK_PIXELS=16_000_000;
export async function normalizePrivateArtwork(dataUrl){
  const input=parseArtworkDataUrl(dataUrl);
  const expected={"image/png":"png","image/jpeg":"jpeg","image/webp":"webp"}[input.mime];
  const options={limitInputPixels:MAX_ARTWORK_PIXELS,failOn:"warning",animated:false};
  const image=sharp(input.bytes,options);
  const meta=await image.metadata();
  if(meta.format!==expected||!Number.isSafeInteger(meta.width)||!Number.isSafeInteger(meta.height)
    ||meta.width<1||meta.height<1||meta.width>4096||meta.height>4096
    ||meta.width*meta.height>MAX_ARTWORK_PIXELS||(meta.pages??1)!==1){
    throw Error("Dimensiones o formato de imagen no permitido");
  }
  // Lossless WebP preserves alpha and decoded pixel detail; do not retain EXIF.
  // This is a private working image, not a promise of DTF print resolution.
  const bytes=await image.rotate().webp({lossless:true}).timeout({seconds:10}).toBuffer();
  if(!bytes.length||bytes.length>MAX_ARTWORK_BYTES)throw Error("La imagen procesada supera el límite");
  return {dataUrl:"data:image/webp;base64,"+bytes.toString("base64"),inputBytes:input.bytes.length,outputBytes:bytes.length};
}
