import test from "node:test";
import assert from "node:assert/strict";
import { issueCheckoutProof, verifyCheckoutProof } from "../api/verify-email.js";

test("checkout proof is email-bound, expiring, and tamper-resistant",()=>{
 const old=process.env.VERIFY_SECRET;
 process.env.VERIFY_SECRET="isolated-test-secret-not-for-production";
 try {
  const now=Date.UTC(2026,11,14,12);
  const proof=issueCheckoutProof(" Buyer@example.com ",now);
  assert.equal(verifyCheckoutProof("buyer@example.com",proof,now),true);
  assert.equal(verifyCheckoutProof("other@example.com",proof,now),false);
  assert.equal(verifyCheckoutProof("buyer@example.com",proof,now+15*60*1000),false);
  assert.equal(verifyCheckoutProof("buyer@example.com",proof,now-1),false);
  const last=proof.at(-1);
  assert.equal(verifyCheckoutProof("buyer@example.com",proof.slice(0,-1)+(last==="a"?"b":"a"),now),false);
  assert.equal(verifyCheckoutProof("buyer@example.com","invalid",now),false);
  assert.notEqual(issueCheckoutProof("buyer@example.com",now),proof);
 } finally {
  if(old===undefined)delete process.env.VERIFY_SECRET;
  else process.env.VERIFY_SECRET=old;
 }
});
