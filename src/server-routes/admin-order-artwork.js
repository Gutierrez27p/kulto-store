import {createPrivateDb,privateBackendAvailable} from "../server-private-db.js";
import {verifyArtworkOwner,validArtworkSelection,getOrderArtworkLink} from "../server-owner-artwork.js";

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
    const {orderId,itemIndex,slot}=req.body||{};
    if(!validArtworkSelection(orderId,itemIndex,slot)){
      res.status(400).json({error:"Selección inválida"});return;
    }
    const signedUrl=await getOrderArtworkLink(db,orderId,itemIndex,slot);
    if(!signedUrl){res.status(404).json({error:"Archivo no disponible"});return;}
    res.status(200).json({signedUrl,expiresIn:60});
  }catch{
    res.status(503).json({error:"No se pudo consultar la imagen privada"});
  }
}
