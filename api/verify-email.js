// Vercel serverless function. Confirma que el mail de quien compra es real:
// 1) "send": genera un código de 6 dígitos, se lo manda por mail y devuelve
//    una "firma" (token) que NO contiene el código — solo sirve para comprobarlo.
// 2) "check": recibe mail + código + token y responde si el código es el
//    correcto (y no venció). El código nunca viaja hacia el navegador, así que
//    no se puede leer desde la web: solo lo ve quien recibe el mail.
//
// No necesita configurar nada nuevo: usa RESEND_API_KEY (ya configurada para
// los demás mails) para firmar los códigos. Opcional: VERIFY_SECRET para usar
// una clave de firma propia.
import crypto from "crypto";
import {createClient} from "@supabase/supabase-js";

const TTL_MS = 10 * 60 * 1000; // el código vale 10 minutos

function secret() {
  return "kulto-verify:" + (process.env.VERIFY_SECRET || process.env.RESEND_API_KEY || "");
}
function sign(email, code, exp, nonce=null) {
  const message=nonce?JSON.stringify(["kulto-otp-v2",email,code,exp,nonce]):email+"|"+code+"|"+exp;
  return crypto.createHmac("sha256", secret()).update(message).digest("hex");
}
function verificationHash(domain,value){
  return crypto.createHmac("sha256",secret()).update(domain+":"+value).digest("hex");
}
async function claimVerification(db,action,email,token=null){
  if(!db)return true; // legacy only; private mode fails closed without credentials
  const {data,error}=await db.rpc("kulto_claim_verify_attempt",{p_action:action,p_email_hash:verificationHash("email",email),p_challenge_hash:token?verificationHash("challenge",token):null});
  if(error)throw Error("Verification budget unavailable");
  return data===true;
}
// Separate signing domain from OTP challenges. Never accept a missing key.
const CHECKOUT_PROOF_TTL = 15 * 60 * 1000;
function checkoutProofSignature(email, exp, nonce, key) {
  return crypto.createHmac("sha256", key).update(JSON.stringify(["kulto-checkout-v1",email,exp,nonce])).digest("hex");
}
export function issueCheckoutProof(email, now = Date.now()) {
  const key = process.env.VERIFY_SECRET || process.env.RESEND_API_KEY;
  if (!key) throw Error("Verification secret unavailable");
  email = String(email).trim().toLowerCase();
  const exp = now + CHECKOUT_PROOF_TTL;
  const nonce = crypto.randomBytes(16).toString("hex");
  return `${exp}.${nonce}.${checkoutProofSignature(email,exp,nonce,key)}`;
}
export function verifyCheckoutProof(email, proof, now = Date.now()) {
  const key = process.env.VERIFY_SECRET || process.env.RESEND_API_KEY;
  if (!key || typeof proof !== "string" || proof.length > 128 || typeof email !== "string") return false;
  const match = /^(\d{13})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(proof);
  if (!match) return false;
  const exp = Number(match[1]);
  if (exp <= now || exp > now + CHECKOUT_PROOF_TTL) return false;
  const expected = checkoutProofSignature(email.trim().toLowerCase(),exp,match[2],key);
  return crypto.timingSafeEqual(Buffer.from(expected,"hex"),Buffer.from(match[3],"hex"));
}
function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido." });
    return;
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "Falta configurar RESEND_API_KEY en el servidor." });
    return;
  }

  try {
    const { action, name, storeName, email: rawEmail } = req.body || {};
    if ((name !== undefined && (typeof name !== "string" || name.length > 120)) ||
        (storeName !== undefined && (typeof storeName !== "string" || storeName.length > 80))) {
      res.status(400).json({ error: "Los datos del pedido no son válidos." });
      return;
    }
    if (typeof rawEmail !== "string") {
      res.status(400).json({ error: "El mail no es válido." });
      return;
    }
    const email = rawEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      res.status(400).json({ error: "El mail no es válido." });
      return;
    }

    let db=null;
    const privateMode=process.env.KULTO_PRIVATE_CHECKOUT_ENABLED==="true";
    if(privateMode){
      const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
      if(!url||!key){res.status(503).json({error:"Verificación no disponible."});return;}
      db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    }
    if (action === "send") {
      if(!await claimVerification(db,"send",email)){res.status(429).json({error:"Demasiados intentos. Espera antes de solicitar otro código."});return;}
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
      const exp = Date.now() + TTL_MS;
      const nonce=privateMode?crypto.randomBytes(16).toString("hex"):null;
      const token=nonce?`${exp}.${nonce}.${sign(email,code,exp,nonce)}`:`${exp}.${sign(email,code,exp)}`;
      const storeLabel = String(storeName || "Kulto").replace(/[\x00-\x1f\x7f]/g, " ").slice(0, 80);
      const store = esc(storeLabel);
      const html = `
        <div style="background:#15131a;color:#f3efe6;font-family:Arial,sans-serif;padding:24px;">
          <div style="max-width:480px;margin:0 auto;background:#1e1b25;border-radius:16px;padding:28px;">
            <h2 style="margin:0 0 16px;letter-spacing:2px;">${store.toUpperCase()}</h2>
            <p style="margin:0 0 12px;">Hola${name ? " " + esc(name) : ""},</p>
            <p style="margin:0 0 20px;">Use este código para confirmar su compra:</p>
            <p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;background:#15131a;border-radius:12px;padding:18px;margin:0 0 20px;">${code}</p>
            <p style="margin:0;color:#a9a2b0;font-size:13px;">Vale por 10 minutos. Si usted no hizo este pedido, puede ignorar este mail.</p>
          </div>
        </div>`;
      const from = process.env.RESEND_FROM_EMAIL || "Kulto <onboarding@resend.dev>";
      const response = await fetch("https://api.resend.com/emails", {
        signal: AbortSignal.timeout(15_000),
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: email, subject: `Código para confirmar su pedido en ${storeLabel}`, html }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error("Resend rechazó verificación:", response.status);
        res.status(502).json({ error: "No se pudo enviar el mail." });
        return;
      }
      res.status(200).json({ ok: true, token });
      return;
    }

    if (action === "check") {
      const { code, token } = req.body || {};
      const parts=typeof token==="string"&&token.length<=128?token.split("."):[];
      const [expStr]=parts;
      const nonce=privateMode?parts[1]:null;
      const sig=privateMode?parts[2]:parts[1];
      if(parts.length!==(privateMode?3:2)||(privateMode&&!/^[a-f0-9]{32}$/.test(nonce||""))){res.status(400).json({ok:false,error:"Código inválido."});return;}
      const exp = Number(expStr);
      if (!Number.isSafeInteger(exp) || exp > Date.now() + TTL_MS || !/^[a-f0-9]{64}$/.test(sig || "") || !/^\d{6}$/.test(String(code || "").trim())) {
        res.status(400).json({ ok: false, error: "Código inválido." });
        return;
      }
      if (Date.now() > exp) {
        res.status(200).json({ ok: false, error: "El código venció. Pida uno nuevo." });
        return;
      }
      if(!await claimVerification(db,"check",email,token)){res.status(429).json({ok:false,error:"Límite de intentos alcanzado. Solicita otro código más tarde."});return;}
      const expected = sign(email, String(code).trim(), exp,nonce);
      const a = Buffer.from(expected);
      const b = Buffer.from(sig);
      const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
      if(ok&&!await claimVerification(db,"consume",email,token)){res.status(429).json({ok:false,error:"Código ya utilizado. Solicita otro."});return;}
      res.status(200).json(ok ? { ok: true, checkoutProof: issueCheckoutProof(email) } : { ok: false, error: "El código no es correcto." });
      return;
    }

    res.status(400).json({ error: "Acción no válida." });
  } catch (err) {
    console.error("Error verificando el mail:", err);
    res.status(500).json({ error: "Error interno verificando el mail." });
  }
}
