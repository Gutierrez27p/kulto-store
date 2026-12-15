// Explicit service-to-service protocol, never a generic SQL or Storage proxy.
const id="KULTO-[0-9]{6}-[A-Z0-9]{4}";
const readKey=new RegExp("^(?:kulto:order:"+id+"|kulto:private:(?:checkout-proof:[a-f0-9]{64}|order-artwork:"+id+"|order-notification:"+id+"(?::(?:owner|customer))?))$");
const notificationKey=new RegExp("^kulto:private:order-notification:"+id+":(?:owner|customer)$");
const artworkPath=/^checkout\/[a-f0-9]{64}\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.webp$/;
const rpcArgs=Object.freeze({
 kulto_assert_private_checkout_ready:[],
 kulto_claim_verify_attempt:["p_action","p_email_hash","p_challenge_hash"],
 kulto_claim_artwork_processing:["p_proof_hash","p_email_hash"],
 kulto_claim_artwork_upload:["p_proof_hash","p_email_hash","p_bytes"],
 kulto_create_private_guest_order_v5:["p_order","p_proof_hash","p_request_hash","p_catalog","p_artwork"],
 kulto_admin_order_action:["p_id","p_action","p_value"],
 kulto_create_verified_contact:["p_proof_hash","p_request_hash","p_ticket"],
 kulto_submit_verified_review:["p_id","p_email","p_name","p_rating","p_text"],
 kulto_admin_review_action:["p_id","p_action","p_direction"]
});
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const text=(x,max)=>typeof x==="string"&&x.length>0&&x.length<=max;
export function isAuthorizedCommand(env,c){
 if(env!=="production"||!obj(c)||!text(c.op,40))return false;
 switch(c.op){
  case "rpc":{
   if(!Object.hasOwn(rpcArgs,c.name)||!obj(c.args))return false;
   const keys=rpcArgs[c.name];return Object.keys(c.args).length===keys.length&&keys.every(k=>Object.hasOwn(c.args,k));
  }
  case "read":return text(c.key,160)&&readKey.test(c.key);
  case "catalog":return Array.isArray(c.keys)&&c.keys.length>=1&&c.keys.length<=101&&c.keys.every(k=>k==="kulto:settings"||(text(k,134)&&/^kulto:product:[^\u0000-\u001f\u007f]+$/.test(k)));
  case "owner":return text(c.jwt,8192)&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(c.jwt);
  case "notification":return text(c.key,160)&&notificationKey.test(c.key)&&text(c.providerId,200)&&text(c.sentAt,40)&&Number.isFinite(Date.parse(c.sentAt));
  case "artwork-upload":return text(c.path,150)&&artworkPath.test(c.path)&&text(c.base64,4194304)&&/^[A-Za-z0-9+/]+={0,2}$/.test(c.base64)&&c.base64.length%4===0;
  case "artwork-download":case "artwork-sign":return text(c.path,150)&&artworkPath.test(c.path);
  default:return false;
 }
}
