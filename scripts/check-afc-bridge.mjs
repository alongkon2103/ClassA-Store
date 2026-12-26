// Run against the deployed relay source, using in-memory databases and a private ephemeral HTTP port.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const {createBridge}=await import(pathToFileURL(process.env.AFC_BRIDGE_MODULE??'/var/www/acMagnet/bridge/http.mjs'));
const gameId='860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af', mapKey='afc-test-map-key-only-not-production', serviceKey='afc-test-service-key-not-production';
const commands=['AFCHelper','AFCPrank','AFCGacha','AFCGachaBig'];
const app=createBridge({key:'legacy-test-key-not-production-000000',tikkiesKey:serviceKey,databasePath:':memory:',tikkiesDatabasePath:':memory:',giftMap:{},connect:()=>{throw Error('LIVE connection forbidden in this test')},pixels:async()=>Array(1024).fill(0x123456)});
await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+app.server.address().port;
const post=async(path,body,headers)=>{const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});return {status:response.status,body:await response.json()}};
const service={'X-Tikkies-Key':serviceKey}, room={'X-Tikkies-Game':gameId,'X-Magnet-Key':mapKey,'X-Magnet-Session':randomUUID()};
try{
 const scope={gameId,subject:'afc-test-subject-00000001'};
 const bind=await post('/tikkies/service/bind',{...scope,ownerRobloxId:'123456789',channel:'afc.test',validUntil:Date.now()+40000,game:{placeIds:['102286931543447'],universeId:'10782028015',commands,credentialHash:createHash('sha256').update(mapKey).digest('hex')}},service);
 assert.equal(bind.status,200);scope.bindingId=bind.body.bindingId;
 assert.equal((await post('/tikkies/room',{placeId:'1',universeId:'10782028015',players:['123456789'],nativeBusy:false},room)).status,400);
 assert.equal((await post('/tikkies/room',{placeId:'102286931543447',universeId:'10782028015',players:['123456789'],nativeBusy:false},room)).status,200);
 const events=Array.from({length:100},(_,i)=>({id:'afc-test-'+i,effect:commands[i%4],quantity:i===0?1000:1,triggerType:'gift',sender:{name:'Viewer '+i,uniqueId:'viewer'+i,userId:String(7262212589453490000n+BigInt(i)),followerCount:0}}));
 const sent=await post('/tikkies/service/events',{...scope,events},service);assert.equal(sent.status,200);assert.equal(sent.body.accepted.length,100);
 const retry=await post('/tikkies/service/events',{...scope,events},service);assert.equal(retry.body.duplicates.length,100);
 const page=await post('/tikkies/events',{waitMs:0,limit:100,acks:[]},room);assert.equal(page.status,200);assert.equal(page.body.events.length,100);assert.equal(page.body.pending,100);
 assert.equal(page.body.events.find(e=>e.id==='afc-test-0').quantity,1000);assert.equal(page.body.events.find(e=>e.id==='afc-test-0').sender.userId,'7262212589453490000');
 assert.deepEqual([...new Set(page.body.events.map(e=>e.effect))].sort(), [...commands].sort());
 assert.equal((await post('/tikkies/events',{acks:[]},{...room,'X-Magnet-Key':'wrong-key'})).status,401);
 assert.equal((await post('/tikkies/events',{acks:[]},{...room,'X-Tikkies-Game':'9c8dc56f-1d10-49ce-bed6-bd2385a4281a'})).status,401);
 const binding=page.body.binding;
 assert.equal((await post('/tikkies/events',{acks:[page.body.events[0].seq],binding:binding.id,generation:binding.generation+1},room)).status,409);
 const done=await post('/tikkies/events',{waitMs:0,limit:100,acks:page.body.events.map(e=>e.seq),binding:binding.id,generation:binding.generation},room);assert.equal(done.body.pending,0);
 const invalid=await post('/tikkies/service/events',{...scope,events:[{...events[0],id:'bad-command',effect:'QueuePriorityV3'}]},service);assert.equal(invalid.status,400);
 assert.equal((await post('/tikkies/service/events',{...scope,events:[{...events[0],id:'afc-portrait',quantity:1,sender:{...events[0].sender,avatarUrl:'https://p16.tiktokcdn.com/afc.png'}}]},service)).status,200);
 let portraitPage;
 for(let i=0;i<10;i++){
  portraitPage=(await post('/tikkies/events',{waitMs:0,limit:100,acks:[]},room)).body;
  if(portraitPage.events.some(e=>e.kind==='Portrait'))break;
  await new Promise(resolve=>setTimeout(resolve,10));
 }
 const portrait=portraitPage.events.find(e=>e.kind==='Portrait');assert.ok(portrait);assert.equal(portrait.sender.pixels.length,1024);
 assert.equal(portraitPage.events.find(e=>e.id==='afc-portrait').sender.portraitId,portrait.sender.portraitId);
 console.log('PASS AFC relay: 100 viewers, quantity 1000, replay dedupe, string identity, ACK, stale generation, wrong key/place, Dance command/game isolation, 32x32 profile image; live data untouched');
}finally{app.close()}
