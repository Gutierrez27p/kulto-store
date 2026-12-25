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
//
// Pase temporal (aprobado por Pablo el 2026-12-25): si el ENVÍO del código
// falla por configuración/proveedor (p. ej. remitente de prueba de Resend sin
// dominio verificado), se devuelve un pase firmado y de corta duración para
// que el cliente pueda completar el pedido igual, SIN marcar su correo como
// verificado; la confirmación real sigue por WhatsApp con pago anticipado.
// Si el código se envía bien, la verificación es la de siempre y un código
// incorrecto sigue bloqueando.
import crypto from "crypto";

const TTL_MS = 10 * 60 * 1000; // el código vale 10 minutos

function secret() {
  return "kulto-verify:" + (process.env.VERIFY_SECRET || process.env.RESEND_API_KEY || "");
}
function sign(email, code, exp) {
  return crypto.createHmac("sha256", secret()).update(`${email}|${code}|${exp}`).digest("hex");
}
function hasSecret() {
  return Boolean(process.env.VERIFY_SECRET || process.env.RESEND_API_KEY);
}
// Pase temporal firmado, atado al correo y con la misma ventana de 10 min.
function bypassToken(email) {
  if (!hasSecret()) return null;
  const exp = Date.now() + TTL_MS;
  return `bypass.${exp}.${sign(email, "bypass", exp)}`;
}
function validBypass(email, token) {
  const [kind, expStr, sig] = String(token || "").split(".");
  const exp = Number(expStr);
  if (kind !== "bypass" || !Number.isSafeInteger(exp) || exp < Date.now() || exp > Date.now() + TTL_MS || !/^[a-f0-9]{64}$/.test(sig || "")) return false;
  const expected = sign(email, "bypass", exp);
  const a = Buffer.from(expected); const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// Freno razonable anti-spam: pocos envíos por correo+IP en la ventana.
// Es memoria de la instancia (best-effort en serverless); un cliente normal
// usa 1-2 intentos y nunca choca con esto.
const sendAttempts = new Map();
function tooManySends(req, email) {
  const ip = String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || "sin-ip";
  const key = `${ip}|${email}`;
  const now = Date.now();
  const recent = (sendAttempts.get(key) || []).filter((t) => now - t < TTL_MS);
  recent.push(now);
  sendAttempts.set(key, recent);
  if (sendAttempts.size > 5000) sendAttempts.clear();
  return recent.length > 8;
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

    if (action === "send") {
      if (tooManySends(req, email)) {
        res.status(429).json({ ok: false, error: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." });
        return;
      }
      if (!apiKey) {
        console.error("Verificación: falta RESEND_API_KEY; se ofrece pase temporal.");
        res.status(200).json({ ok: false, bypass: true, bypassToken: bypassToken(email), error: "No pudimos enviar el código." });
        return;
      }
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
      const exp = Date.now() + TTL_MS;
      const token = `${exp}.${sign(email, code, exp)}`;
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
      let response;
      try {
        response = await fetch("https://api.resend.com/emails", {
          signal: AbortSignal.timeout(15_000),
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from, to: email, subject: `Código para confirmar su pedido en ${storeLabel}`, html }),
        });
      } catch (err) {
        // Sin datos del cliente en el log: solo el tipo de fallo.
        console.error("Verificación: fallo de red con Resend; se ofrece pase temporal:", err?.name || "error");
        res.status(200).json({ ok: false, bypass: true, bypassToken: bypassToken(email), error: "No pudimos enviar el código." });
        return;
      }
      await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error("Resend rechazó verificación; se ofrece pase temporal. Estado:", response.status);
        res.status(200).json({ ok: false, bypass: true, bypassToken: bypassToken(email), error: "No pudimos enviar el código." });
        return;
      }
      res.status(200).json({ ok: true, token });
      return;
    }

    if (action === "check") {
      const { code, token } = req.body || {};
      const [expStr, sig] = String(token || "").split(".");
      const exp = Number(expStr);
      if (!Number.isSafeInteger(exp) || exp > Date.now() + TTL_MS || !/^[a-f0-9]{64}$/.test(sig || "") || !/^\d{6}$/.test(String(code || "").trim())) {
        res.status(400).json({ ok: false, error: "Código inválido." });
        return;
      }
      if (Date.now() > exp) {
        res.status(200).json({ ok: false, error: "El código venció. Pida uno nuevo." });
        return;
      }
      const expected = sign(email, String(code).trim(), exp);
      const a = Buffer.from(expected);
      const b = Buffer.from(sig);
      const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
      res.status(200).json(ok ? { ok: true } : { ok: false, error: "El código no es correcto." });
      return;
    }

    if (action === "check-bypass") {
      const { bypassToken: token } = req.body || {};
      const ok = validBypass(email, token);
      res.status(200).json(ok ? { ok: true } : { ok: false, error: "El pase venció. Vuelve a intentarlo." });
      return;
    }

    res.status(400).json({ error: "Acción no válida." });
  } catch (err) {
    console.error("Error verificando el mail:", err);
    res.status(500).json({ error: "Error interno verificando el mail." });
  }
}
