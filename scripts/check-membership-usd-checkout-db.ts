import assert from 'node:assert/strict'

async function main() {
  const url='postgresql://postgres:local-real-membership@127.0.0.1:55433/postgres'
  assert.equal(process.env.MEMBERSHIP_QA_ISOLATED,'true');assert.equal(process.env.DATABASE_URL,url)
  const {PrismaClient}=await import('@prisma/client'),{PrismaPg}=await import('@prisma/adapter-pg'),{default:pg}=await import('pg')
  const pool=new pg.Pool({connectionString:url,max:1}),db=new PrismaClient({adapter:new PrismaPg(pool)})
  globalThis.prisma=db
  const stub=(name:string,exports:unknown)=>{const id=require.resolve(name);require.cache[id]={id,filename:id,loaded:true,exports} as NodeModule}
  let user:Record<string,unknown>,rate=0.025,stripeAmount=0,paypalAmount=0
  stub('next-auth',{getServerSession:async()=>({user})});stub('../lib/auth',{authOptions:{}})
  class FakeStripe {
    checkout={sessions:{create:async(input:{line_items:{price_data:{unit_amount:number}}[]})=>{
      stripeAmount=input.line_items[0].price_data.unit_amount
      return {id:'cs_synthetic_'+Date.now(),url:'https://qa.invalid/pay'}
    }}}
  }
  stub('stripe',{__esModule:true,default:FakeStripe})
  stub('../lib/paypal',{getThbToUsdRate:async()=>rate,convertThbToUsd:(thb:number,r:number)=>Math.round(thb*r*100)/100,createPayPalOrder:async(input:{amount:number})=>{paypalAmount=input.amount;return{id:'pp_'+Date.now(),approveUrl:'https://qa.invalid/pay'}}})
  globalThis.fetch=(async()=>{throw Error('Network forbidden in isolated checkout QA')}) as typeof fetch
  try {
    const buyer=await db.users.create({data:{username:'Synthetic USD buyer',email:'usd@localhost.test'}});user={id:buyer.id,role:'user',provider:'google'}
    for(let i=0;i<2;i++)await db.products.create({data:{slug:'usd-game-'+i,name_th:'เกม',name_en:'Game',price:100,type:'roblox_whitelist',is_active:true,is_consignment:false}})
    const bundle=await db.products.create({data:{slug:'ac-games-membership',name_th:'สมาชิก',name_en:'Membership',price:619,type:'bundle',is_active:true,is_consignment:false,bundle_all_ac_games:true,bundle_includes_tikkies:true}})
    const monthly=await db.product_variants.create({data:{product_id:bundle.id,label_th:'รายเดือน',label_en:'Monthly',price:619,is_active:true,variant_type:'normal',duration_type:'days',duration_days:30}})
    const permanent=await db.product_variants.create({data:{product_id:bundle.id,label_th:'ถาวร',label_en:'Permanent',price:1400,is_active:true,variant_type:'normal',duration_type:'permanent'}})
    for(const [key,value] of Object.entries({payment_card_fee_pct:'6',payment_paypal_fee_pct:'5',payment_paypal_me_enabled:'true',payment_paypal_me_fee_pct:'0',paypal_me_currency:'USD'}))await db.system_configs.create({data:{key,value}})
    const card=(await import('../app/api/checkout/route')).POST,paypal=(await import('../app/api/checkout/paypal/route')).POST,me=(await import('../app/api/checkout/paypal-me/route')).POST
    stub('../lib/bundleReviewAccess',{requireBundleBuyerSession:async()=>({user})})
    stub('next-intl/server',{setRequestLocale:()=>{}})
    stub('../app/[locale]/bundles/checkout/BundleCheckout',{__esModule:true,default:()=>null})
    const CheckoutPage=(await import('../app/[locale]/bundles/checkout/page')).default
    const request=(locale='en',variantId=monthly.id,extra={})=>new Request('https://qa.invalid/api/checkout',{method:'POST',body:JSON.stringify({productId:bundle.id,variantId,locale,paymentMethod:'card',whitelistUsername:'QaUsdMember',amount:1,price:1,...extra})})
    const latest=()=>db.orders.findFirstOrThrow({where:{product_id:bundle.id},orderBy:{created_at:'desc'}})
    assert.equal((await card(request())).status,200);assert.equal(stripeAmount,80560,'English $19 base at .025 +6% card fee charges THB805.60, ignoring client price');assert.equal(Number((await latest()).goods_amount),760)
    rate=0.04
    assert.equal((await card(request())).status,200);assert.equal(stripeAmount,50350,'Rate change keeps base USD19, with existing card fee');assert.equal(Number((await latest()).goods_amount),475)
    assert.equal((await paypal(request())).status,200);assert.equal(paypalAmount,19.95,'PayPal USD19 +5%')
    const paypalOrder=await latest(),retry=(await import('../app/api/checkout/paypal/retry/route')).POST
    rate=0.02
    assert.equal((await retry(new Request('https://qa.invalid/api/checkout/paypal/retry',{method:'POST',body:JSON.stringify({orderId:paypalOrder.id,locale:'en'})}))).status,200)
    assert.equal(paypalAmount,19.95,'Retry preserves the original USD quote when the exchange rate changes')
    rate=0.04
    assert.equal((await me(request())).status,200);const mail=await latest();assert.equal(Number(mail.goods_amount),475);assert.ok(Number(mail.expected_amount)>=19&&Number(mail.expected_amount)<20,'PayPal.me keeps its existing unique-cent identification')
    assert.equal((await card(request('th'))).status,200);assert.equal(stripeAmount,65614,'Thai THB619 price unchanged')
    assert.equal((await card(request('en',permanent.id))).status,200);assert.equal(stripeAmount,148400,'Permanent plan never repriced to USD19')
    assert.equal((await card(request('ja'))).status,200);assert.equal(stripeAmount,65614,'Other locales retain existing pricing')
    const ordinary=await db.products.findUniqueOrThrow({where:{slug:'usd-game-0'}})
    assert.equal((await card(request('en','',{productId:ordinary.id}))).status,200);assert.equal(stripeAmount,10600,'Ordinary game is not repriced')
    await db.discount_codes.create({data:{code:'SYNTHETIC10',type:'percent',value:10,product_id:bundle.id}})
    assert.equal((await card(request('en',monthly.id,{discountCode:'SYNTHETIC10'}))).status,200);assert.equal(stripeAmount,45315,'Coupon applies to USD19 base before existing fee')
    await db.products.update({where:{id:bundle.id},data:{has_limited_discount:true}})
    await db.product_variants.update({where:{id:monthly.id},data:{discount_pct:20,discount_limit:100}})
    assert.equal((await card(request())).status,200);assert.equal(stripeAmount,50350,'Fixed English public package price does not drift with limited THB promotions')
    await db.products.update({where:{id:bundle.id},data:{has_limited_discount:false}})
    for(const provider of ['google','discord']) {
      user={...user,provider,checkoutOffer:{code:`bundle:${bundle.id}:${monthly.id}`,days:30,priceTHB:619}}
      const nativePage=await CheckoutPage({params:Promise.resolve({locale:'en'})})
      assert.equal(nativePage.props.quoteBound,true,'Server marks native/browser checkout pricing before client session hydration')
      const storePage=await CheckoutPage({params:Promise.resolve({locale:'en'}),searchParams:Promise.resolve({from:'store'})})
      assert.equal(storePage.props.quoteBound,false);assert.equal(storePage.props.fromStore,true)
      assert.equal((await card(request())).status,200);assert.equal(stripeAmount,65614,'Signed native offer via '+provider+' retains its THB quote')
      assert.equal((await paypal(request())).status,200);assert.equal(paypalAmount,26,'Signed native PayPal amount is not silently changed to USD19')
      assert.equal((await me(request())).status,200);assert.equal(Number((await latest()).goods_amount),619,'Signed native PayPal.me goods amount preserved')
      assert.equal((await card(request('en',monthly.id,{fromStore:true}))).status,200);assert.equal(stripeAmount,50350,'Explicit website purchase from a normal account uses USD19')
      assert.equal((await paypal(request('en',monthly.id,{fromStore:true}))).status,200);assert.equal(paypalAmount,19.95)
      assert.equal((await me(request('en',monthly.id,{fromStore:true}))).status,200);assert.equal(Number((await latest()).goods_amount),475)
      user={...user,checkoutOffer:{code:`bundle:${bundle.id}:${monthly.id}`,days:30,priceTHB:1}}
      assert.equal((await card(request())).status,409,'Stale native browser quote fails closed')
    }
    user={...user,provider:'tikkies-checkout',checkoutOffer:{type:'bundle',code:`bundle:${bundle.id}:${monthly.id}`,days:30,priceTHB:619}}
    assert.equal((await card(request())).status,200);assert.equal(stripeAmount,65614,'Existing signed Tikkies THB offer preserved')
    assert.equal((await card(request('en',monthly.id,{fromStore:true}))).status,200);assert.equal(stripeAmount,65614,'Native-only account cannot escape its signed quote using fromStore')
    user={...user,checkoutOffer:{code:`bundle:${bundle.id}:${monthly.id}`,days:30,priceTHB:1}}
    assert.equal((await card(request())).status,409,'Changed signed THB quote still rejected')
    assert.equal(await db.orders.count({where:{status:'paid'}}),0);assert.equal(await db.orders.count({where:{bundle_parent_id:{not:null}}}),0)
    console.log('PASS actual checkout routes: fixed USD19 across rates/providers, existing fees and PayPal.me cents, Thai/permanent/signed offers, client-price tampering; no premature grants')
  } finally {await db.$disconnect();await pool.end()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
