// Loopback-only visual fixture: actual admin component/CSS, synthetic data,
// no database, auth credentials, payment endpoints or persistent writes.
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const http = require('node:http')

async function main() {
  const root = path.resolve(__dirname, '..')
  const runtime = await fs.mkdtemp(path.join(os.tmpdir(), 'classa-parent-order-ui-'))
  const entry = path.join(runtime, 'entry.tsx')
  const auth = path.join(runtime, 'auth.ts')
  const routing = path.join(runtime, 'routing.tsx')
  await fs.writeFile(auth, `export const useSession = () => ({data:{user:{id:'synthetic-admin',role:'admin'}},status:'authenticated'});`)
  await fs.writeFile(routing, `export const useRouter=()=>({refresh(){}});export const Link=({href,children,...props})=><a href={href} {...props}>{children}</a>;`)
  await fs.writeFile(entry, `
    import React from 'react';import {createRoot} from 'react-dom/client';
    import {NextIntlClientProvider} from 'next-intl';
    import messages from ${JSON.stringify(path.join(root, 'messages/th.json'))};
    import AdminOrdersClient from ${JSON.stringify(path.join(root, 'app/[locale]/admin/orders/AdminOrdersClient.tsx'))};
    const expiry=new Date(Date.now()+30*86400000).toISOString();
    const names=['AC Slash','AC Universe','AC Jump EVO','AC Hyper Run','AC Magnet','AC Fame','AC Runner','AC Pig Panic'];
    const base={product_id:'synthetic-membership',status:'paid',payment_method:'card',whitelist_status:'whitelisted',whitelisted_username:'DemoPlayer',buyer_label:null,recorded_by_id:null,created_at:new Date().toISOString(),users:{username:'บัญชีตัวอย่าง',email:'demo@localhost.test',avatar:null},recorded_by:null,product_variants:{label_th:'รายเดือน 30 วัน',label_en:'30 days'}};
    const order={...base,id:'synthetic-membership-order',amount:619,products:{name_th:'สมาชิก A Class Games',name_en:'A Class Games Membership',type:'bundle'},bundleDetails:{expiresAt:expiry,includesTikkies:true,games:names.map((name,i)=>({id:'game-'+i,productId:'product-'+i,nameTh:name,nameEn:name,type:i===7?'desktop_program':'roblox_whitelist',status:'paid',whitelistStatus:'whitelisted',username:i===7?null:'DemoPlayer',expiresAt:expiry,pendingAccount:false}))}};
    const normal={...base,id:'synthetic-standalone-order',product_id:'standalone',amount:100,products:{name_th:'AC Slash',name_en:'AC Slash',type:'roblox_whitelist'},bundleDetails:null};
    createRoot(document.getElementById('root')).render(<NextIntlClientProvider locale="th" messages={messages}><p style={{marginBottom:20,color:'var(--color-text-muted)',fontSize:13}}>ทดสอบการแสดงผล · ข้อมูลตัวอย่าง ไม่ใช่ออเดอร์จริง</p><AdminOrdersClient orders={[order,normal]}/></NextIntlClientProvider>);
  `)
  await require('esbuild').build({ entryPoints: [entry], outfile: path.join(runtime, 'app.js'), bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', target: 'chrome120', nodePaths: [path.join(root, 'node_modules')], tsconfig: path.join(root, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"development"' }, plugins: [{ name: 'qa-context', setup(build) {
    build.onResolve({ filter: /^next-auth\/react$/ }, () => ({ path: auth }))
    build.onResolve({ filter: /^@\/i18n\/routing$/ }, () => ({ path: routing }))
  } }] })
  const css = await require('postcss')([require('@tailwindcss/postcss')()]).process(await fs.readFile(path.join(root, 'app/globals.css'), 'utf8'), { from: path.join(root, 'app/globals.css') })
  await fs.writeFile(path.join(runtime, 'style.css'), css.css)
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method !== 'GET') { res.writeHead(405).end(); return }
      if (req.url === '/app.js' || req.url === '/style.css') {
        res.writeHead(200, { 'content-type': req.url.endsWith('.js') ? 'text/javascript' : 'text/css', 'cache-control': 'no-store' })
        res.end(await fs.readFile(path.join(runtime, req.url.slice(1)))); return
      }
      if (req.url !== '/') { res.writeHead(404).end(); return }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end('<!doctype html><html lang="th"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>ทดสอบรายการสมาชิก</title><link rel="stylesheet" href="/style.css"><style>body{font-family:Tahoma,sans-serif;background:var(--color-bg-base);color:var(--color-text-base)}#root{max-width:1440px;margin:auto;padding:24px}</style></head><body><main id="root"></main><script src="/app.js"></script></body></html>')
    } catch { res.writeHead(500).end() }
  })
  server.listen(3121, '127.0.0.1', () => console.log('Synthetic admin order UI ready: http://127.0.0.1:3121/'))
  const stop = () => server.close(() => {
    const resolved = path.resolve(runtime)
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('classa-parent-order-ui-')) throw new Error('Unexpected QA cleanup path')
    fs.rm(resolved, { recursive: true, force: true }).finally(() => process.exit())
  })
  process.once('SIGINT', stop); process.once('SIGTERM', stop)
}
main().catch(error => { console.error(error); process.exitCode = 1 })
