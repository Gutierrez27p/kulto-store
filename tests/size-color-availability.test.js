import test from "node:test";
import assert from "node:assert/strict";
import { colorKey, parseRolyCodes, isSizeColorAvailable, compatibleSizes, compatibleColors, effectiveAvailability, CLASICA_1070_EXAMPLE } from "../src/size-color-availability.js";
test("Roly codes preserve combinations and normalize leading zeros",()=>{
 assert.equal(colorKey({name:"01 Blanco"}),colorKey("001"));
 assert.deepEqual(parseRolyCodes("01, 1, 6002, 55"),["roly:1","roly:6002","roly:55"]);
});
test("CLASICA 1070 example limits 5XL but preserves unconfigured sizes",()=>{
 const colors=["01 Blanco","55 Marino","02 Negro","58 Gris","60 Rojo"];
 assert.deepEqual(compatibleColors("5XL",colors,CLASICA_1070_EXAMPLE),colors.slice(0,4));
 assert.deepEqual(compatibleSizes("60 Rojo",["M","5XL"],CLASICA_1070_EXAMPLE),["M"]);
});
test("children rule, exact override and explicit empty rule",()=>{
 const rules=effectiveAvailability({"niños":parseRolyCodes("01,02")},{"niño 8":parseRolyCodes("01"),"5xl":[]});
 assert.equal(isSizeColorAvailable("Niño 6","02 Negro",rules),true);
 assert.equal(isSizeColorAvailable("Niño 8","02 Negro",rules),false);
 assert.equal(isSizeColorAvailable("5XL","01 Blanco",rules),false);
 assert.equal(isSizeColorAvailable("M","01 Blanco",rules),true);
});
