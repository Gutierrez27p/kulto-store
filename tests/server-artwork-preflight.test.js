import test from "node:test";
import assert from "node:assert/strict";
import { inspectCustomerArtwork } from "../src/server-artwork-preflight.js";
const data=(mime,bytes)=>"data:"+mime+";base64,"+bytes.toString("base64");
function png(w,h){const b=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(13,8);b.write("IHDR",12);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b;}
test("PNG envelope reports bounded dimensions without claiming full decode",()=>{
 const a=inspectCustomerArtwork(data("image/png",png(1400,1000)));
 assert.equal(a.width,1400);assert.equal(a.height,1000);assert.equal(a.mime,"image/png");
});
test("JPEG envelope reads frame dimensions",()=>{
 const b=Buffer.from([255,216,255,192,0,11,8,0,20,0,30,1,1,17,0,255,217]);
 const a=inspectCustomerArtwork(data("image/jpeg",b));
 assert.equal(a.width,30);assert.equal(a.height,20);
});
test("reject unsafe size, unsupported formats, malformed payloads and mismatched headers",()=>{
 for(const v of [null,"https://example.com/image.png","data:image/svg+xml;base64,AAAA","data:image/png;base64,abc",data("image/png",png(4097,1)),data("image/png",png(4000,4000)),data("image/png",png(0,100)),data("image/jpeg",png(10,10)),data("image/png",Buffer.alloc(5*1024*1024+1))]) assert.throws(()=>inspectCustomerArtwork(v));
});
