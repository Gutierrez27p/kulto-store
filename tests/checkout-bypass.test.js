import test from "node:test";
import assert from "node:assert/strict";
import verifyHandler from "../api/verify-email.js";

// Pase temporal del checkout (2026-12-25): si el envío del código falla de
// nuestro lado, el cliente puede completar igual sin que su correo quede
// verificado. Si el envío funciona, la verificación es la de siempre.

function response() {
  return {
    statusCode: 200, body: null, headers: {},
    setHeader(key, value) { this.headers[key.toLowerCase()] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function withEnv(fetchImpl, fn) {
  const oldKey = process.env.RESEND_API_KEY;
  const oldFrom = process.env.RESEND_FROM_EMAIL;
  const oldFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = "test-key";
  delete process.env.RESEND_FROM_EMAIL;
  globalThis.fetch = fetchImpl;
  try { await fn(); } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = oldKey;
    if (oldFrom === undefined) delete process.env.RESEND_FROM_EMAIL; else process.env.RESEND_FROM_EMAIL = oldFrom;
  }
}

test("envío ok + código ok: verifica como siempre", async () => {
  let outgoing;
  await withEnv(async (_url, opts) => {
    outgoing = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ id: "1" }) };
  }, async () => {
    const send = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "send", email: "ok@example.com" } }, send);
    assert.equal(send.statusCode, 200);
    assert.equal(send.body.ok, true);
    assert.ok(send.body.token);
    assert.equal(send.body.bypass, undefined);
    const code = outgoing.html.match(/>(\d{6})</)[1];
    const check = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "check", email: "ok@example.com", code, token: send.body.token } }, check);
    assert.equal(check.body.ok, true);
  });
});

test("envío ok + código mal: sigue bloqueando, sin pase", async () => {
  await withEnv(async () => ({ ok: true, status: 200, json: async () => ({ id: "1" }) }), async () => {
    const send = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "send", email: "mal@example.com" } }, send);
    const check = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "check", email: "mal@example.com", code: "000000", token: send.body.token } }, check);
    // 000000 podría ser justo el código generado (1 en un millón): en ese
    // caso el ok es correcto; lo que importa es que no haya pase.
    assert.equal(check.body.bypass, undefined);
    if (!check.body.ok) assert.match(check.body.error, /no es correcto/);
  });
});

test("Resend rechaza el envío (403 remitente de prueba): pase temporal válido", async () => {
  await withEnv(async () => ({ ok: false, status: 403, json: async () => ({ message: "domain not verified" }) }), async () => {
    const send = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "send", email: "nuevo@example.com" } }, send);
    assert.equal(send.statusCode, 200);
    assert.equal(send.body.ok, false);
    assert.equal(send.body.bypass, true);
    assert.ok(send.body.bypassToken);
    assert.equal(send.body.token, undefined);

    const check = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "check-bypass", email: "nuevo@example.com", bypassToken: send.body.bypassToken } }, check);
    assert.equal(check.body.ok, true);

    // El pase es solo para ese correo y no se puede falsificar.
    const otro = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "check-bypass", email: "otro@example.com", bypassToken: send.body.bypassToken } }, otro);
    assert.equal(otro.body.ok, false);
    const falso = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "check-bypass", email: "nuevo@example.com", bypassToken: `bypass.${Date.now() + 60000}.${"0".repeat(64)}` } }, falso);
    assert.equal(falso.body.ok, false);
  });
});

test("fallo de red con Resend: pase temporal", async () => {
  await withEnv(async () => { throw new Error("network down"); }, async () => {
    const send = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "send", email: "red@example.com" } }, send);
    assert.equal(send.body.bypass, true);
    assert.ok(send.body.bypassToken);
  });
});

test("correo inválido: sin pase y sin enviar", async () => {
  await withEnv(async () => { throw new Error("Must not send"); }, async () => {
    const send = response();
    await verifyHandler({ method: "POST", headers: {}, body: { action: "send", email: "no-es-correo" } }, send);
    assert.equal(send.statusCode, 400);
    assert.equal(send.body.bypass, undefined);
  });
});
