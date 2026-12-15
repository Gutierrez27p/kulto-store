import {createPrivateDb,privateBackendAvailable} from "../server-private-db.js";
import {verifyArtworkOwner} from "../server-owner-artwork.js";
const actions=new Set(["status","localStatus","paymentStatus","localTracking","trackingNumber","archive","cancel"]);
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
 const ownerId=process.env.KULTO_OWNER_USER_ID;
 if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!privateBackendAvailable(req)||!ownerId){res.status(503).json({error:"Servicio privado no habilitado"});return;}
 try{
  const db=createPrivateDb(req);
  if(!await verifyArtworkOwner(db,req.headers?.authorization,ownerId)){res.status(403).json({error:"Acceso no autorizado"});return;}
  const {orderId,action,value}=req.body||{};
  if(typeof orderId!=="string"||!/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(orderId)||!actions.has(action)
     ||(action!=="cancel"&&typeof value!=="string"&&typeof value!=="boolean")||(typeof value==="string"&&value.length>250)){
   res.status(400).json({error:"Acción de pedido inválida"});return;
  }
  const {data,error}=await db.rpc("kulto_admin_order_action",{p_id:orderId,p_action:action,p_value:action==="cancel"?null:value});
  if(error||!data){res.status(409).json({error:"No se pudo aplicar el cambio. Revisa el pago, la preparación del pedido y su estado."});return;}
  res.status(200).json({ok:true,order:data});
 }catch{res.status(503).json({error:"No se pudo guardar el cambio"});}
}
