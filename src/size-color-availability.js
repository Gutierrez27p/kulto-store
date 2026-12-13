// Missing rules preserve legacy availability. Explicit empty lists forbid all colors.
export function colorKey(color) {
  const name = String(typeof color === "string" ? color : color?.name || "").trim();
  const code = String(typeof color === "object" ? color?.rolyCode ?? "" : "").trim() || name.match(/^(?:Color\s+)?(\d+)\b/i)?.[1];
  return code ? "roly:" + code.replace(/^0+(?=\d)/, "") : "name:" + name.toLowerCase();
}
export function sizeKey(size) {
  return String(size ?? "").trim().toLowerCase().replace(/\s+/g," ").replace(/^(?:niño|niña)\s+/, "niño ");
}
export function parseRolyCodes(input) {
  return [...new Set(String(input ?? "").split(/[\s,;]+/).filter(x=>/^\d+$/.test(x)).map(colorKey))];
}
export function isSizeColorAvailable(size, color, rules) {
  const key = sizeKey(size);
  const own = (k) => Object.prototype.hasOwnProperty.call(rules || {}, k);
  const rule = own(key) ? rules[key] : key.startsWith("niño ") && own("niños") ? rules["niños"] : undefined;
  return !Array.isArray(rule) || rule.includes(colorKey(color));
}
export function effectiveAvailability(modelRules, productRules) {
  return {...(modelRules || {}), ...(productRules || {})};
}
export function compatibleColors(size, colors, rules) {
  return (colors || []).filter(c=>isSizeColorAvailable(size,c,rules));
}
export function compatibleSizes(color, sizes, rules) {
  return (sizes || []).filter(s=>isSizeColorAvailable(s,color,rules));
}
// Only 5XL is transcribed here; children's full range requires explicit configuration.
export const CLASICA_1070_EXAMPLE = Object.freeze({"5xl": Object.freeze(parseRolyCodes("01,55,02,58"))});
