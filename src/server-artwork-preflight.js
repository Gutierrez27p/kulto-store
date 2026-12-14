// Server-side preflight for customer artwork. This checks the envelope, not
// complete image decoding. The upload handler must still decode/re-encode the
// image in a bounded decoder and store it under an authorized order reference.
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 4096;
const MAX_PIXELS = 12000000;
function jpegDimensions(bytes) {
  let pos = 2;
  while (pos < bytes.length) {
    if (bytes[pos++] !== 0xff) break;
    while (bytes[pos] === 0xff) pos++;
    const marker = bytes[pos++];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(pos);
    if (length < 2 || pos + length > bytes.length) break;
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
      if (length < 8) break;
      return {height:bytes.readUInt16BE(pos+3),width:bytes.readUInt16BE(pos+5)};
    }
    pos += length;
  }
  throw Error("Dimensiones JPEG inválidas");
}
export function inspectCustomerArtwork(value) {
  if (typeof value !== "string" || value.length > Math.ceil(MAX_BYTES / 3) * 4 + 64) throw Error("Imagen demasiado grande o inválida");
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) throw Error("Formato de imagen inválido");
  const bytes = Buffer.from(match[2],"base64");
  if (bytes.length > MAX_BYTES || bytes.toString("base64") !== match[2]) throw Error("Imagen demasiado grande o inválida");
  const mime = match[1];
  let dimensions;
  if (mime === "image/png") {
    if (bytes.length < 33 || !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.readUInt32BE(8)!==13 || bytes.toString("ascii",12,16)!=="IHDR") throw Error("Cabecera PNG inválida");
    dimensions = {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
  } else {
    if (bytes.length < 12 || bytes[0]!==255 || bytes[1]!==216 || bytes.at(-2)!==255 || bytes.at(-1)!==217) throw Error("Cabecera JPEG inválida");
    dimensions = jpegDimensions(bytes);
  }
  const {width,height}=dimensions;
  if (!width || !height || width>MAX_EDGE || height>MAX_EDGE || width*height>MAX_PIXELS) throw Error("Dimensiones de imagen fuera de límite");
  return {mime,bytes,width,height};
}
