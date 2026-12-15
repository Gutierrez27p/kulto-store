import test from "node:test";
import assert from "node:assert/strict";
import {parseArtworkDataUrl,assertArtworkBelongsToProof,uploadPrivateArtwork,signOwnerArtworkUrl,PRIVATE_ARTWORK_BUCKET,MAX_ARTWORK_BYTES} from "../src/server-private-artwork.js";

const png="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==";
const proof="a".repeat(64);
const path="checkout/"+proof+"/12345678-1234-4234-8234-123456789abc.png";
test("screens image types, signatures, base64 and size",()=>{
  const parsed=parseArtworkDataUrl(png);
  assert.equal(parsed.mime,"image/png");
  assert.match(parsed.sha256,/^[a-f0-9]{64}$/);
  for(const invalid of ["https://example.com/image.png","data:image/svg+xml;base64,AAAA",png.replace("image/png","image/jpeg"),"data:image/png;base64,AAAA",png+"!", "data:image/png;base64,"+"A".repeat(Math.ceil(MAX_ARTWORK_BYTES/3)*4+80)]){
    assert.throws(()=>parseArtworkDataUrl(invalid));
  }
});
test("private object references are limited to verified proof namespace",()=>{
  assert.equal(assertArtworkBelongsToProof(path,proof),path);
  for(const invalid of [path.replace(proof,"b".repeat(64)),path.replace(".png","/../file.png"),"https://example.com/file.png"]){
    assert.throws(()=>assertArtworkBelongsToProof(invalid,proof));
  }
});
test("upload targets only the private bucket and never overwrites",async()=>{
  const db={storage:{from(bucket){assert.equal(bucket,PRIVATE_ARTWORK_BUCKET);return {async upload(path,bytes,opts){assertArtworkBelongsToProof(path,proof);assert.ok(Buffer.isBuffer(bytes));assert.equal(opts.upsert,false);assert.equal(opts.contentType,"image/png");return {error:null};}};}}};
  const ref=await uploadPrivateArtwork(db,proof,png);
  assert.equal(ref.bucket,PRIVATE_ARTWORK_BUCKET);
  assertArtworkBelongsToProof(ref.path,proof);
  assert.ok(!Object.hasOwn(ref,"url"));
  await assert.rejects(uploadPrivateArtwork(db,"invalid",png));
});
test("authorized object signing uses short expiry and rejects arbitrary URLs",async()=>{
  const db={storage:{from(bucket){assert.equal(bucket,PRIVATE_ARTWORK_BUCKET);return {async createSignedUrl(p,ttl){assert.equal(p,path);assert.equal(ttl,60);return {data:{signedUrl:"https://example.invalid/signed"}};}};}}};
  assert.equal(await signOwnerArtworkUrl(db,path),"https://example.invalid/signed");
  await assert.rejects(signOwnerArtworkUrl(db,"https://example.com/file"));
});
