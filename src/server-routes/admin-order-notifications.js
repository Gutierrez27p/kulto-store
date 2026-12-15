import {createPrivateDb,privateBackendAvailable} from "../server-private-db.js";
import {verifyArtworkOwner} from "../server-owner-artwork.js";
import {deliverOrderNotifications} from "../server-order-notifications.js";

export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}


  const ownerId=process.env.KULTO_OWNER_USER_ID;
  if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!privateBackendAvailable(req)||!ownerId){
    res.status(503).json({error:"Servicio privado no habilitado"});return;
  }
  try{
    const db=createPrivateDb(req);
    if(!await verifyArtworkOwner(db,req.headers?.authorization,ownerId)){
      res.status(403).json({error:"Acceso no autorizado"});return;
    }
    const orderId=req.body?.orderId;
    if(typeof orderId!=="string"||!/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(orderId)){
      res.status(400).json({error:"Pedido inválido"});return;
    }
    const status=await deliverOrderNotifications(db,orderId,{
      apiKey:process.env.RESEND_API_KEY,
      from:process.env.RESEND_FROM_EMAIL||"Kulto <onboarding@resend.dev>",
      ownerEmail:process.env.KULTO_ORDER_NOTIFICATION_EMAIL
    });
    res.status(200).json({ok:true,status});
  }catch{
    res.status(503).json({error:"No se pudo comprobar el envío de las notificaciones"});
  }
}
