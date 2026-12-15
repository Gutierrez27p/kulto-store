// Read-only recovery after a tab refresh or a lost confirmation.
// Requires a fresh verified email; an original proof alone is not sufficient.
import {createHash} from "node:crypto";
import {readCheckoutReceipt} from "./server-private-order.js";
const hash=s=>createHash("sha256").update(s).digest("hex");
async function read(db,key){
 const {data,error}=await db.from("kulto_kv").select("value").eq("key",key).maybeSingle();
 if(error)throw Error("Recovery unavailable");
 return data?JSON.parse(data.value):null;
}
export async function recoverCommittedOrder(db,originalProof,verifiedEmail){
 if(typeof originalProof!=="string"||!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(originalProof)||typeof verifiedEmail!=="string")return null;
 const record=await read(db,"kulto:private:checkout-proof:"+hash(originalProof));
 if(!record||typeof record.requestHash!=="string"||!/^[a-f0-9]{64}$/.test(record.requestHash)||typeof record.orderId!=="string"||!/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(record.orderId))return null;
 const job=await read(db,"kulto:private:order-notification:"+record.orderId);
 if(!job||job.orderId!==record.orderId||typeof job.customerEmail!=="string"||job.customerEmail.trim().toLowerCase()!==verifiedEmail.trim().toLowerCase())return null;
 const current=await read(db,"kulto:order:"+record.orderId);
 if(!current||current.id!==record.orderId)return null;
 const receipt=readCheckoutReceipt(record,record.requestHash);
 // Never instruct a buyer to pay an already paid/cancelled order.
 if(current.status==="cancelado"||current.status==="completado"||["pagado","sena"].includes(current.paymentStatus))receipt.payment=null;
 return {...receipt,status:current.status||"pendiente"};
}
