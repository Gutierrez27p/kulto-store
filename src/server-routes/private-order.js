// Disabled until production checkout, payment and customer artwork are fully
// migrated and the private RLS rules have been verified. Server credentials
// must be configured outside Vite and never returned to the browser.
import {deliverOrderNotifications} from "../server-order-notifications.js";
import {recoverCommittedOrder} from "../server-order-recovery.js";
import {verifyOrderArtworkManifest} from "../server-artwork-manifest.js";
import {createClient} from "@supabase/supabase-js";
import {verifyCheckoutProof} from "../../api/verify-email.js";
import {preparePrivateGuestOrder,checkoutProofHash,checkoutRequestHash,readCheckoutReceipt} from "../server-private-order.js";

async function notifyConfirmedOrder(db,receipt){
  try{
    await deliverOrderNotifications(db,receipt.id,{
      apiKey:process.env.RESEND_API_KEY,
      from:process.env.RESEND_FROM_EMAIL||"Kulto <onboarding@resend.dev>",
      ownerEmail:process.env.KULTO_ORDER_NOTIFICATION_EMAIL
    });
  }catch{/* Notification failure never invalidates a persisted order. */}
}
export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
  const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!url||!key){
    res.status(503).json({error:"El sistema privado de pedidos no está habilitado."});return;
  }
  const body=req.body;
  if(!body||typeof body!=="object"||Array.isArray(body)||JSON.stringify(body).length>100000){
    res.status(400).json({error:"Pedido inválido"});return;
  }
  if(!verifyCheckoutProof(body.customerEmail,body.checkoutProof)){
    res.status(401).json({error:"Confirma tu correo para realizar el pedido."});return;
  }
  if(!Array.isArray(body.items)||!body.items.length||body.items.length>100||body.items.some(i=>!i||typeof i!=="object"||Array.isArray(i)||typeof i.productId!=="string"||!i.productId||i.productId.length>120)){
    res.status(400).json({error:"Carrito inválido"});return;
  }
  const ids=[...new Set(body.items.map(i=>i.productId))];
  if(!ids.length||ids.length>100||ids.some(id=>typeof id!=="string"||!id||id.length>120)){
    res.status(400).json({error:"Carrito inválido"});return;
  }
  try{
    const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const ready=await db.rpc("kulto_assert_private_checkout_ready");
    if(ready.error||ready.data!==true){res.status(503).json({error:"El sistema privado todavía no está disponible."});return;}
    const proofHash=checkoutProofHash(body.checkoutProof);
    const requestHash=checkoutRequestHash(body);
    const prior=await db.from("kulto_kv").select("value").eq("key","kulto:private:checkout-proof:"+proofHash).maybeSingle();
    if(prior.error)throw Error("Receipt unavailable");
    if(prior.data){
      let receipt;
      try{receipt=readCheckoutReceipt(JSON.parse(prior.data.value),requestHash);}
      catch{res.status(409).json({error:"El intento no coincide con el pedido confirmado."});return;}
      const current=await recoverCommittedOrder(db,body.checkoutProof,body.customerEmail);
      if(!current){res.status(409).json({error:"No se pudo verificar el pedido anterior. No realices ningún pago."});return;}
      if(current.status!=="cancelado")await notifyConfirmedOrder(db,current);
      res.status(200).json(current);return;
    }
    const {data,error}=await db.from("kulto_kv").select("key,value").in("key",["kulto:settings",...ids.map(id=>"kulto:product:"+id)]);
    if(error||!data)throw Error("Catalog unavailable");
    const catalogSnapshot=Object.fromEntries(data.map(row=>[row.key,row.value]));
    const rows=new Map(data.map(row=>[row.key,JSON.parse(row.value)]));
    const settings=rows.get("kulto:settings");
    const products=ids.map(id=>rows.get("kulto:product:"+id));
    if(!settings||products.some((p,i)=>!p||p.id!==ids[i])){res.status(409).json({error:"El catálogo ha cambiado. Revisa tu carrito."});return;}
    let prepared,artwork;
    try{
      artwork=await verifyOrderArtworkManifest(db,body.items,proofHash);
      prepared=preparePrivateGuestOrder(body,products,settings,Date.now(),artwork);
    }
    catch(e){res.status(422).json({error:e.message});return;}
    const result=await db.rpc("kulto_create_private_guest_order_v5",{p_order:prepared.order,p_proof_hash:proofHash,p_request_hash:requestHash,p_catalog:catalogSnapshot,p_artwork:artwork});
    if(result.error||!result.data){res.status(409).json({error:"No se pudo confirmar el pedido. Conserva el carrito y contacta con KULTO antes de pagar."});return;}
    readCheckoutReceipt(result.data,requestHash);
    const receipt=await recoverCommittedOrder(db,body.checkoutProof,body.customerEmail);
    if(!receipt){res.status(409).json({error:"No se pudo verificar el pedido. Conserva el carrito y no realices ningún pago."});return;}
    if(receipt.status!=="cancelado")await notifyConfirmedOrder(db,receipt);
    res.status(200).json(receipt);
  }catch{
    res.status(503).json({error:"No se pudo confirmar el pedido. Inténtalo más tarde."});
  }
}
