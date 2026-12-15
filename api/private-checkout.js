// Single Vercel function to stay within the Hobby deployment limit.
// Every operation retains its own authentication, feature flag and validation.
const routes=Object.freeze({
  "admin-order-action":()=>import("../src/server-routes/admin-order-action.js"),
  "admin-order-artwork":()=>import("../src/server-routes/admin-order-artwork.js"),
  "admin-order-notifications":()=>import("../src/server-routes/admin-order-notifications.js"),
  "private-artwork-upload":()=>import("../src/server-routes/private-artwork-upload.js"),
  "private-order-lookup":()=>import("../src/server-routes/private-order-lookup.js"),
  "private-order-recovery":()=>import("../src/server-routes/private-order-recovery.js"),
  "private-order":()=>import("../src/server-routes/private-order.js"),
  "private-contact":()=>import("../src/server-routes/private-contact.js"),
  "private-review":()=>import("../src/server-routes/private-review.js")
});
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method==="GET"&&req.query?.operation==="backend-health"){
  const {checkPrivateBackendBoundary}=await import("../src/server-federation-health.js");
  const result=await checkPrivateBackendBoundary(req);
  res.status(result.ok?200:503).json(result);return;
 }
 if(req.method==="GET"&&req.query?.operation==="connection-health"){
  const {checkSupabaseFederation}=await import("../src/server-federation-health.js");
  const result=await checkSupabaseFederation(req);
  res.status(result.ok?200:503).json(result);return;
 }
 if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
 const operation=req.query?.operation;
 if(typeof operation!=="string"||!Object.hasOwn(routes,operation)){res.status(404).json({error:"Servicio no disponible"});return;}
 try{const module=await routes[operation]();await module.default(req,res);}
 catch{res.status(503).json({error:"Servicio privado no disponible"});}
}
