// Shared, side-effect-free planning for the original URBAN photo importer.
export const URBAN_VIEWS = Object.freeze({"1":"frontImage","2":"backImage","7":"sleeveLeftImage","8":"sleeveRightImage"});
export async function planUrbanPhotoImport(files, palette, library = {}) {
  const groups = new Map();
  if (!files.length) throw Error("Selecciona las fotografías.");
  for (const file of files) {
    const m = /^p_(1067)_(\d{4})_([1278])_1\.webp$/i.exec(file.name);
    if (!m || file.size < 12 || file.size > 10 * 1024 * 1024) throw Error("Archivo no válido: " + file.name);
    const [,model,code,view] = m;
    const key = model + ":" + String(Number(code));
    const color = palette.find(c => /^\d+\b/.test(c.name || "") && Number(c.name.match(/^\d+/)[0]) === Number(code));
    if (!color) throw Error("Código desconocido: " + code);
    const group = groups.get(key) || {model,code,color,views:{}};
    if (group.views[view]) throw Error("Vista duplicada: " + file.name);
    const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0,4)) !== "RIFF" || String.fromCharCode(...bytes.slice(8,12)) !== "WEBP") throw Error("No es WEBP: " + file.name);
    group.views[view] = file;
    groups.set(key,group);
  }
  for (const [key,group] of groups) {
    if (Object.keys(URBAN_VIEWS).some(v => !group.views[v])) throw Error("Faltan vistas del código " + group.code);
    if (Object.prototype.hasOwnProperty.call(library,key)) throw Error("El código " + group.code + " ya tiene fotografías registradas. Edítalo individualmente para no sobrescribirlas.");
  }
  return groups;
}
