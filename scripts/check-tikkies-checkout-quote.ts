import assert from 'node:assert/strict'
import {assertBundleQuote,currentBundleBuyerRole} from '../lib/bundleBuyer'
const quote={code:'bundle:membership:month',priceTHB:669,days:30}
const user={id:'buyer',role:'user',provider:'tikkies-checkout',checkoutOffer:quote}
async function main(){
 assert.doesNotThrow(()=>assertBundleQuote(user,'membership','month',30,669))
 for(const [product,variant,days,price] of [['other','month',30,669],['membership','week',7,129],['membership','month',30,700],['membership','month',60,669]] as const){
  assert.throws(()=>assertBundleQuote(user,product,variant,days,price),/bundle_offer_changed/)
 }
 assert.throws(()=>assertBundleQuote({...user,checkoutOffer:null},'membership','month',30,669),/bundle_offer_changed/)
 assert.throws(()=>assertBundleQuote(user,'membership','month',30,669,'desktop_program'),/bundle_offer_changed/)
 let role='admin',nativeStatus='ACTIVE'
 const db={users:{findUnique:async()=>({role,nativeStatus})}} as never
 for(role of ['admin','user','partnership','affiliate'])assert.equal(await currentBundleBuyerRole(db,user),role,'Use currently deployed public membership roles')
 role='unknown';await assert.rejects(currentBundleBuyerRole(db,user),/bundle_account_not_allowed/)
 role='admin';nativeStatus='KICKED';await assert.rejects(currentBundleBuyerRole(db,user),/bundle_account_not_allowed/)
 for(const provider of ['google','discord']) {
  const browserUser={...user,provider}
  assert.doesNotThrow(()=>assertBundleQuote(browserUser,'membership','month',30,669))
  assert.throws(()=>assertBundleQuote(browserUser,'membership','month',30,700),/bundle_offer_changed/)
  assert.doesNotThrow(()=>assertBundleQuote(browserUser,'membership','month',30,700,'bundle',true),'Explicit store pricing is available to a normal account')
  assert.doesNotThrow(()=>assertBundleQuote(browserUser,'game','permanent',null,999,'desktop_program'),'Old native offers never block ordinary game purchases')
 }
 assert.throws(()=>assertBundleQuote(user,'membership','month',30,700,'bundle',true),/bundle_offer_changed/)
 console.log('PASS bound checkout quote: native/browser offers, explicit store pricing, ordinary games, current buyer roles and blocked status')
}
main().catch(error=>{console.error(error);process.exitCode=1})
