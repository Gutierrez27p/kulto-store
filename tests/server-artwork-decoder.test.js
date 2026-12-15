import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {normalizePrivateArtwork} from "../src/server-artwork-decoder.js";
test("decodes a real transparent PNG and normalizes to lossless WebP",async()=>{
 const png=await sharp({create:{width:12,height:10,channels:4,background:{r:255,g:0,b:0,alpha:0.5}}}).png().toBuffer();
 const normalized=await normalizePrivateArtwork("data:image/png;base64,"+png.toString("base64"));
 const output=Buffer.from(normalized.dataUrl.split(",")[1],"base64");
 const meta=await sharp(output).metadata();
 assert.equal(meta.format,"webp");assert.equal(meta.width,12);assert.equal(meta.height,10);assert.equal(meta.hasAlpha,true);
 assert.equal(normalized.outputBytes,output.length);
});
test("rejects oversized dimensions and truncated image contents",async()=>{
 const png=await sharp({create:{width:4097,height:1,channels:3,background:"red"}}).png().toBuffer();
 await assert.rejects(normalizePrivateArtwork("data:image/png;base64,"+png.toString("base64")));
 const broken=png.subarray(0,24);
 await assert.rejects(normalizePrivateArtwork("data:image/png;base64,"+broken.toString("base64")));
});
