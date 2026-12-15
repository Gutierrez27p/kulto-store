import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import sharp from "sharp";
import {verifyOrderArtworkManifest} from "../src/server-artwork-manifest.js";
import {processArtworkUpload,artworkEmailHash} from "../src/server-artwork-upload.js";
const proof="a".repeat(64),emailHash="b".repeat(64);
const bytes=await sharp({create:{width:2,height:2,channels:4,background:{r:255,g:0,b:0,alpha:0.5}}}).webp({lossless:true}).toBuffer();
const url="data:image/webp;base64,"+bytes.toString("base64");
const ref={bucket:"kulto-private-artwork",path:"checkout/"+proof+"/12345678-1234-4234-8234-123456789abc.webp",mime:"image/webp",size:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
test("quota denial never uploads and accepted images charge the larger byte size",async()=>{
 const normalized=async()=>({dataUrl:url,inputBytes:bytes.length+1,outputBytes:bytes.length});
 const db={async rpc(name,p){if(name==="kulto_claim_artwork_processing")return {data:true};assert.equal(name,"kulto_claim_artwork_upload");assert.equal(p.p_bytes,bytes.length+1);return {data:false};}};
 assert.deepEqual(await processArtworkUpload(db,{proofHash:proof,emailHash,dataUrl:url},normalized),{limited:true});
 db.rpc=async()=>({data:true});
 db.storage={from(bucket){assert.equal(bucket,ref.bucket);return {async upload(path,b,opts){assert.equal(opts.upsert,false);assert.equal(b.length,bytes.length);return {error:null};}};}};
 const result=await processArtworkUpload(db,{proofHash:proof,emailHash,dataUrl:url},normalized);
 assert.equal(result.reference.sha256,ref.sha256);
 assert.equal(artworkEmailHash(" A@EXAMPLE.COM ","key"),artworkEmailHash("a@example.com","key"));
});
test("verify stored image, reject cross-proof, missing and forged metadata",async()=>{
 let reads=0;
 const db={storage:{from(bucket){assert.equal(bucket,ref.bucket);return {async download(path){reads++;assert.equal(path,ref.path);return {data:new Blob([bytes])};}};}}};
 const item={privateArtwork:{designImage:ref}};
 assert.deepEqual(await verifyOrderArtworkManifest(db,[item,{}],proof),[{designImage:ref},{}]);
 await assert.rejects(verifyOrderArtworkManifest(db,[item],"c".repeat(64)));
 assert.equal(reads,1);
 await assert.rejects(verifyOrderArtworkManifest(db,[{privateArtwork:{designImage:{...ref,sha256:"f".repeat(64)}}}],proof));
 await assert.rejects(verifyOrderArtworkManifest(db,[{privateArtwork:{unknown:ref}}],proof));
 db.storage.from=()=>({async download(){return {error:{}};}});
 await assert.rejects(verifyOrderArtworkManifest(db,[item],proof));
});

test("processing quota denial happens before decoder or storage",async()=>{
 const db={async rpc(name){assert.equal(name,"kulto_claim_artwork_processing");return {data:false};}};
 assert.deepEqual(await processArtworkUpload(db,{proofHash:proof,emailHash,dataUrl:url},async()=>assert.fail("decoder must not run")),{limited:true});
});
