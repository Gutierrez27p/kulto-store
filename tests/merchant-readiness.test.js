import test from "node:test";
import assert from "node:assert/strict";
import { merchantProductIssues, summarizeMerchantReadiness } from "../scripts/merchant-readiness-lib.mjs";
test("no se da por apta ropa con variantes sin inventario individual",()=>{
 const p={name:"Camiseta",category:"Camisetas",price:12,stock:10,photoPool:["https://example.com/image.jpg"],description:"Camiseta con diseño",sizes:["S","M"],colors:[{name:"Negro"},{name:"Blanco"}]};
 const issues=merchantProductIssues(p);
 assert.ok(issues.includes("variantes_sin_stock_individual_verificado"));
 assert.ok(issues.includes("genero_de_merchant_pendiente"));
});
test("el informe resume solo incidencias sin datos privados",()=>{
 const report=summarizeMerchantReadiness([{name:"Top",category:"Tops deportivos",price:20,stock:2}]);
 assert.equal(report.analyzed,1);
 assert.equal(report.readyForTechnicalReview,0);
 assert.ok(report.problems.imagen_publica_no_encontrada);
});

test("una variante con imagen real no se marca sin fotos",()=>{
  const p={name:"Camiseta",category:"Camisetas",price:12,stock:10,photoPool:["https://example.com/image.jpg"],
    description:"Estampado",sizes:["M"],colors:[
      {name:"Negro",images:["https://example.com/negro.jpg"]},
      {name:"Blanco",frontImage:"https://example.com/blanco.jpg"}
    ]};
  assert.ok(!merchantProductIssues(p).includes("fotos_especificas_de_color_pendientes"));
});
