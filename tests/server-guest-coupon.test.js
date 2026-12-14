import test from "node:test";
import assert from "node:assert/strict";
import {evaluateGuestCoupon} from "../src/server-guest-coupon.js";
const promo={code:"KULTO",type:"fixed",value:20,active:true,startsAt:"2026-12-15",endsAt:"2026-12-15"};
const settings={promoCodes:[promo]};
test("coupon dates use Madrid local time including midnight boundary",()=>{
 assert.throws(()=>evaluateGuestCoupon("KULTO",settings,1000,Date.parse("2026-12-14T22:59:59Z")));
 assert.equal(evaluateGuestCoupon("kulto",settings,1000,Date.parse("2026-12-14T23:00:00Z")).discountCents,1000);
 assert.throws(()=>evaluateGuestCoupon("KULTO",settings,1000,Date.parse("2026-12-15T23:00:00Z")));
});
test("reject malformed or ambiguous definitions and coupons on entirely promotional baskets",()=>{
 const now=Date.parse("2026-12-15T12:00:00Z");
 for(const p of [{...promo,value:-1},{...promo,startsAt:"2026-02-30"},{...promo,active:false},{...promo,minSubtotal:20},{...promo,type:"unknown"},{...promo,type:"percent",value:101}]){
  assert.throws(()=>evaluateGuestCoupon("KULTO",{promoCodes:[p]},1000,now));
 }
 assert.throws(()=>evaluateGuestCoupon("KULTO",{promoCodes:[promo,promo]},1000,now));
 assert.throws(()=>evaluateGuestCoupon("KULTO",settings,0,now));
});
