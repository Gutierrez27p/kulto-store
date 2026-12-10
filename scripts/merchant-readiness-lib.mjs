// Auditoría local de calidad de datos del catálogo, sin escribir en Supabase.
// No genera publicaciones ficticias en Merchant Center.
export function merchantProductIssues(p={}) {
  const problems=[];
  const category=String(p.category||"").toLowerCase();
  const apparel=/camiseta|sudadera|top deportivo|chaqueta|ropa/.test(category);
  const photoCandidates=[
    ...(Array.isArray(p.photoPool)?p.photoPool:[]),
    p.cardImage,p.mockup?.cover,
    ...(Array.isArray(p.colors)?p.colors.flatMap(c=>Array.isArray(c.images)?c.images:[]):[])
  ];
  if(!photoCandidates.some(v=>typeof v==="string"&&/^https:\/\//.test(v)))problems.push("imagen_publica_no_encontrada");
  if(!(Number(p.tags?.oferta&&p.salePrice?p.salePrice:p.price)>0))problems.push("precio_no_valido");
  if(!String(p.name||"").trim())problems.push("nombre_vacio");
  if(!String(p.description||"").trim())problems.push("descripcion_especifica_pendiente");
  if(!Number.isFinite(Number(p.stock))||Number(p.stock)<0)problems.push("stock_no_valido");
  if(apparel){
    const sizes=Array.isArray(p.sizes)?p.sizes.filter(Boolean):[];
    const colors=Array.isArray(p.colors)?p.colors.filter(c=>c?.name):[];
    if(!sizes.length)problems.push("tallas_no_definidas_en_ficha");
    if(!colors.length)problems.push("colores_no_definidos_en_ficha");
    if(sizes.length>1||colors.length>1)problems.push("variantes_sin_stock_individual_verificado");
    if(colors.length>1&&colors.every(c=>!(Array.isArray(c.images)&&c.images.length)||!c.frontImage))
      problems.push("fotos_especificas_de_color_pendientes");
    // No deducimos género ni edad a partir del nombre, del diseño o de una talla.
    if(!["male","female","unisex"].includes(p.merchantGender)) problems.push("genero_de_merchant_pendiente");
    if(!["newborn","infant","toddler","kids","adult"].includes(p.merchantAgeGroup))problems.push("edad_de_merchant_pendiente");
  }
  return problems;
}
export function summarizeMerchantReadiness(products=[]){
  const frequency={};
  let ready=0;
  for(const p of products){
    const issues=merchantProductIssues(p);
    if(!issues.length)ready++;
    for(const issue of issues)frequency[issue]=(frequency[issue]||0)+1;
  }
  return {analyzed:products.length,readyForTechnicalReview:ready,needsReview:products.length-ready,problems:frequency};
}
