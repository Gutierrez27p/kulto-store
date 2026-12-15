// Vercel serverless function. Runs on the server, never in the browser, so
// the Resend API key stays secret. Set RESEND_API_KEY in Vercel's
// Environment Variables (Project -> Settings -> Environment Variables).
//
// Get a key at https://resend.com (free plan: 3.000 mails/mes, alcanza de
// sobra para confirmaciones de cuenta y avisos de compra).
//
// RESEND_FROM_EMAIL es opcional — la dirección desde la que salen los mails.
// Hasta que verifiques tu propio dominio en Resend (Domains -> Add Domain),
// dejala vacía y se usa "onboarding@resend.dev", que funciona para probar
// pero puede caer en spam. Una vez que verifiques tu dominio, poné algo como
// RESEND_FROM_EMAIL="Kulto <pedidos@tudominio.com>".

import {createClient} from "@supabase/supabase-js";
import {verifyArtworkOwner} from "../src/server-owner-artwork.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido." });
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error: "Falta configurar RESEND_API_KEY en el servidor. Mirá el README para activarlo.",
    });
    return;
  }

  try {
    // At private cutover, arbitrary recipients and HTML are owner-only.
    // Customer communications use dedicated, fixed-purpose server routes.
    if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED==="true"){
      const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
      const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
      const ownerId=process.env.KULTO_OWNER_USER_ID;
      if(!url||!key||!ownerId){res.status(503).json({error:"Servicio de correo no disponible."});return;}
      const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
      if(!await verifyArtworkOwner(db,req.headers?.authorization,ownerId)){res.status(403).json({error:"Acceso no autorizado."});return;}
    }
    const { to, subject, html } = req.body || {};
    if (typeof to !== "string" || to.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      res.status(400).json({ error: "Falta el destinatario del mail." });
      return;
    }
    if (typeof subject !== "string" || !subject.trim() || subject.length > 200 || /[\x00-\x1f\x7f]/.test(subject) || typeof html !== "string" || !html.trim() || html.length > 100000) {
      res.status(400).json({ error: "Falta el asunto o el contenido del mail." });
      return;
    }

    const from = process.env.RESEND_FROM_EMAIL || "Kulto <onboarding@resend.dev>";

    const response = await fetch("https://api.resend.com/emails", {
      signal: AbortSignal.timeout(15_000),
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error("Resend rechazó envío:", response.status);
      res.status(response.status >= 400 && response.status < 500 ? 502 : response.status).json({ error: "No se pudo enviar el mail." });
      return;
    }

    res.status(200).json({ ok: true, id: data?.id || null });
  } catch (err) {
    console.error("Error enviando el mail:", err);
    res.status(500).json({ error: "Error interno enviando el mail." });
  }
}
