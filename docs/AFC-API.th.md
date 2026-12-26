# AFC — API สำหรับทีม Roblox

เตรียมครั้งแรก: 11 ธันวาคม 2569 | ฉบับปรับปรุงตามแมพ AKC: revision 2 | Protocol: `roblox-interactive-v1`

> ผลตรวจล่าสุด: แมพมี gameplay และจุดรับ AFCGift แต่ยังไม่มี HTTP receiver ของ Tikkies ดู `AKC-Tikkies-Integration-Audit.md` สำหรับรายการที่ทีมเกมต้องเพิ่ม รอบนี้เพิ่มเฉพาะคำสั่งกาชาฝั่ง API ไม่แก้แมพ

## 1. ขอบเขตและสถานะ

เตรียมสินค้า การเชื่อมต่อ และคำสั่งบนระบบเดิมของ Tikkies/ร้าน/Relay ไม่แก้ ไม่ Play และไม่ Publish เกม Roblox ในงานนี้

อ่านข้อกำหนดจาก AFC.pdf และโค้ดใน Studio ชื่อ AKC ซึ่งภายในใช้ชื่อ AFC ยึดรหัสแมพด้านล่างเป็นหลัก ไม่ใช้ชื่อหน้าต่างในการตรวจสิทธิ์

| รายการ | ค่า |
|---|---|
| ชื่อสินค้า | AFC |
| Product ID / gameId | `860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af` |
| Slug | `afc` |
| Universe ID | `10782028015` |
| Place ID | `102286931543447` |
| Relay สำหรับเกม | `https://acmagnet.aclassstore.com` |
| Backend สำหรับโปรแกรม | `https://backend.aclassstore.com` |
| สินค้า | แบบร่าง ไม่เปิดขาย ไม่มีแพ็กเกจราคา; ราคา 0 ในข้อมูลไม่ใช่การเปิดแจกฟรี |

คำสั่ง ตัวรับ ห้อง และกุญแจแยกตาม gameId ไม่ใช้กุญแจ Magnet/Dance สินค้าเปิดให้ทดสอบผ่านระบบ coming-soon/tester เดิมเท่านั้น สิทธิ์ผู้ซื้อทั่วไปยังไม่เปิด

## 2. เส้นทางข้อมูล

`TikTok → Tikkies จับคู่ Action → Backend ตรวจบัญชี/สิทธิ์/เครื่อง → Relay → Roblox Server ดึงงาน → NPC`

เกมไม่ต้องเชื่อม Euler/TikTok โดยตรง และไม่ต้องรับ webhook จากอินเทอร์เน็ต โปรแกรม Tikkies จัดการคอมโบของขวัญก่อนส่งคำสั่ง API ชุดนี้ไม่ใช่ Roblox Developer Products ที่ขายด้วย Robux

## 3. คำสั่งและของขวัญทดสอบ

| effect (ตรงตัวพิมพ์) | ของขวัญเริ่มต้น | ความหมายต่อ quantity = 1 | จุดรับที่มีอยู่ในเกม |
|---|---|---|---|
| `AFCHelper` | Rose ID `5655` | เพิ่มผู้ช่วยหรือเพิ่มภาระงานคนเดิม 10 ชิ้น ตาม Config.HelperItemsPerGift ปัจจุบัน | `AFCGift:Fire("helper", userId, name)` |
| `AFCPrank` | GG ID `6247` | เพิ่มลูกค้าแกล้งหรือออเดอร์คนเดิม 8 ชิ้น ตาม Config.PrankItemsPerGift ปัจจุบัน | `AFCGift:Fire("prank", userId, name)` |
| `AFCGacha` | Perfume ID `5658` | สุ่ม 1 ครั้งด้วย preset ที่เกมเลือกอยู่ ผลคือจำนวนลูกค้าที่เพิ่ม | `AFCGift:Fire("gacha", userId, name, nil, giftLabel)` |
| `AFCGachaBig` | Doughnut ID `5879` | สุ่ม 1 ครั้งด้วย preset jackpot และ big=true | `AFCGift:Fire("gachaBig", userId, name, nil, giftLabel)` |

ตั้งรอคอมโบจบ, ทำงานทุก 1 ของขวัญ, ไม่มี cooldown ไว้ทดสอบก่อน ผู้ใช้เปลี่ยนของขวัญหรือเลือก follow/like ให้เรียกสองคำสั่งนี้ใน Actions ได้ ไม่เพิ่มคำสั่งลอย ๆ ที่ไม่มี gameplay รองรับ

`quantity` คือจำนวนหน่วยอีเวนต์ ไม่ใช่จำนวนเหรียญหรือจำนวนอาหาร เช่น AFCHelper quantity 3 = งาน 30 ชิ้น; AFCPrank quantity 3 = ออเดอร์ 24 ชิ้น เมื่อเปลี่ยน Config ในเกมจะคูณด้วยค่าใหม่ ทีมเกมควรบวกจำนวนรวมในครั้งเดียว ไม่วนสร้าง 1,000 NPC สำหรับของขวัญ 1,000 ชิ้น

สำหรับกาชา quantity 3 หมายถึง 3 สิทธิ์สุ่มแยกกัน ไม่ใช่สุ่มครั้งเดียวแล้วคูณผล 3 เท่า การรับครบต้องผ่านคิวเกมด้วย ไม่ใช่เพียงเล่นภาพหมุนครบ แมพปัจจุบันมีเพดานเพิ่มลูกค้า 500 คนรวมต่อรอบ ดังนั้นผลที่เกินเพดานอาจถูกตัด ต้องตกลงนโยบายพัก/ทยอยข้ามรอบ/แสดงจำนวนที่รับจริงกับทีมเกมก่อนเปิดใช้

`AFCGacha` ใช้ preset active ของเกม; `AFCGachaBig` ใช้ jackpot เท่านั้น ขณะนี้ไม่มีฟิลด์ preset หรือ slots ให้ส่งผ่าน API ห้ามเติม `input.preset` เอง การตั้งโอกาส/ผลสุ่มยังอยู่ในเกม

ชื่อของขวัญต้นทางและ TikTok gift ID ไม่ได้ถูกส่งเป็น metadata แยกในโปรโตคอลนี้ `giftLabel` ข้างต้นเป็นป้ายข้อความคงที่ที่ทีมเกมเลือก เช่น “กาชาออเดอร์” ไม่รับประกันว่าเป็นชื่อของขวัญจริงที่ผู้ใช้ตั้งใน Tikkies หากต้องแสดงชื่อของขวัญจริง ต้องเพิ่มสัญญาข้อมูลทั้งแอป/Backend/Relay อย่างเข้ากันได้ก่อน ห้ามเดาจาก giftId ใน response

API ไม่ส่งตัวคูณอาหารหรือค่า Config ต่อ Action เพราะโปรโตคอลปัจจุบันรองรับ effect + quantity เท่านั้น เรื่องความเร็ว จำนวนลูกค้าเริ่มต้น เวลาทอด ความจุ และระบบชนะเป็นหน้าที่เกม

## 4. การติดตั้งฝั่งเกม (ให้ทีมเกมทำ)

1. เพิ่ม ServerScript สำหรับ HTTP receiver; เปิด Allow HTTP Requests ของเกม
2. ตรวจ game.PlaceId / game.GameId ให้ตรงตาราง ใช้ config ฝั่ง Server เท่านั้น
3. โหลดกุญแจเฉพาะสินค้าจาก `AFC-receiver.private.json` แยกส่งให้ผู้รับผิดชอบ ห้ามใส่ LocalScript, ReplicatedStorage, Git หรือเอกสารสาธารณะ
4. สร้าง UUID ประจำ server process ด้วย HttpService:GenerateGUID(false) ใช้เดิมตลอดอายุ process ไม่สร้างใหม่ทุก poll
5. ลงทะเบียนผู้เล่น Roblox จริงในห้อง และ heartbeat ประมาณทุก 8 วินาที รวมถึงเมื่อผู้เล่นเข้า/ออก
6. poll ทีละหนึ่ง request; รับงานเข้าคิวและจำ receipt ก่อน ACK แยกงาน HTTP ออกจาก AI/pathfinding/rendering
7. เรียก helper/prank ตามคำสั่ง และปฏิเสธคำสั่งอื่นอย่างมี log ไม่ตีความ unknown เป็นคำสั่งเดิม

### ข้อจำกัดของโค้ดเกมที่อ่านพบ

มี BindableEvent `ServerStorage.AFCGift`, Helpers.gift / Customers.prank และ Gacha.roll แล้ว entry point ปัจจุบันรับ kind, userId:number, name:string, preset:string?, gift:string? แต่ยังไม่มี HTTP receiver, quantity, event receipt และ TikTok profile ใน signature นี้

ทีมเกมต้องปรับ adapter/โมดูลของตนเองเพื่อรองรับ quantity และ identity/profile ก่อนถือว่าเชื่อมครบ ห้ามนำ TikTok userId ไปใช้เป็น Roblox UserId หรือแปลงเป็น number: ID TikTok อาจเกินช่วงเลขจำนวนเต็มแม่นยำ และไม่ใช่ ID ของ Roblox

ใช้ `sender.userId` แบบ string เป็น viewerKey; ถ้าไม่มีให้ใช้ `sender.uniqueId` เป็นตัวสำรองและใส่ namespace เช่น `tiktok:user:...` / `tiktok:handle:...` เก็บ registry เพื่อรวมงานของคนเดิม ห้ามใช้ชื่อแสดงผลเป็น key และห้ามใช้ sender.seed เพียงตัวเดียวเป็นเอกลักษณ์ เพราะอาจชนกันได้ ถ้าไม่มีทั้งสอง ID ห้ามรวมผู้ชมทั้งหมดเข้าคนชื่อ viewer คนเดียว ให้รับมือเป็น anonymous ตามนโยบายที่กำหนดไว้

รูป TikTok ใช้ระบบ Portrait ในหัวข้อ 8 แทน Roblox avatar thumbnail ของ userId เดิม ชื่อจากภายนอกต้องผ่านเส้นทางกรองฝั่ง server ที่ Roblox รองรับและมีชื่อสำรองเมื่อกรองไม่ผ่าน ห้ามใส่ TikTok ID หรือ ID สุ่มลง fromUserId ของ TextService เพื่อแสร้งว่าเป็นผู้เขียน Roblox ดูข้อจำกัดของผู้เขียนที่ต้องอยู่ใน server ในรายงานตรวจ อย่า require โมดูลจาก client เพื่อเรียก API

## 5. HTTP ของ Roblox Server

ทุก request ส่ง headers:

```http
Content-Type: application/json
X-Tikkies-Game: 860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af
X-Magnet-Key: <AFC_MAP_KEY>
X-Magnet-Session: <ROOM_UUID>
```

ชื่อ X-Magnet-* เป็นชื่อ header เดิมของบริการร่วม ค่ากุญแจต้องเป็นของ AFC เท่านั้น ไม่ส่ง X-Tikkies-Key จากเกม เพราะเป็นกุญแจภายใน backend

### POST /tikkies/room

```json
{"placeId":"102286931543447","universeId":"10782028015","players":["123456789"],"nativeBusy":false}
```

players เป็น Roblox User ID แบบ string ของผู้เล่นที่อยู่ในห้องจริง สูงสุด 100 รายการ ไม่ซ้ำ ไม่ใส่ TikTok ID หรือเติมเจ้าของสิทธิ์ที่ไม่ได้อยู่ในห้อง nativeBusy=true เมื่อมีระบบรับ LIVE แบบ native อื่นกำลังครองห้อง เพื่อป้องกันรับซ้อน; false เมื่อใช้ Tikkies อย่างเดียว

ระบบจับคู่บัญชี Roblox ที่ผู้ใช้เลือกใน Tikkies เข้าห้องที่มีบัญชีนั้นอยู่ ห้อง heartbeat ขาดประมาณ 30 วินาทีจะถือว่า offline ให้เชื่อสถานะจาก response ไม่คาดเดาว่า register สำเร็จแปลว่าเชื่อม LIVE แล้ว

### POST /tikkies/events

```json
{"waitMs":1000,"limit":100,"acks":[]}
```

waitMs 0..1000 ms, limit 1..100 ไม่ต้องส่ง header ที่บรรจุ JSON array เพราะ Roblox อาจปฏิเสธ ให้ส่ง ACK ใน JSON body

ตัวอย่าง response เชื่อมต่อแล้ว (ข้อมูลตัวอย่างไม่ใช่บัญชีจริง):

```json
{
  "ok":true,"state":"connected","status":"CONNECTED",
  "binding":{"id":"11111111-1111-4111-8111-111111111111","ownerRobloxId":"123456789","channel":"example.host","expiresAt":1797000000000,"generation":1},
  "events":[{"id":"afc-gift-001","seq":1,"effect":"AFCHelper","giftId":"AFCHelper","quantity":3,"triggerType":"gift","test":true,"sender":{"name":"Example viewer","userId":"7262212589453490123","uniqueId":"viewer.one","handle":"viewer.one","seed":12345,"followerCount":100},"receivedAt":1796999990000}],
  "pending":1,"hasMore":false,"dropped":0
}
```

giftId ใน response ของ Relay เป็นชื่อคำสั่งสำหรับความเข้ากันได้กับ receiver เดิม ไม่ใช่ TikTok gift ID 5655/6247 ใช้ effect เพื่อ dispatch

หากยังไม่มีการจับคู่ จะได้ binding:null, events:[], state:"waiting" ให้รอต่อ ไม่สร้าง NPC และไม่สร้าง binding เอง ownerRobloxId คือเจ้าของสิทธิ์ที่ใช้ควบคุมแมพ ไม่ใช่ผู้ชมส่งของขวัญ

### ACK หลังรับงานสำเร็จ

```json
{"waitMs":1000,"limit":100,"acks":[1],"binding":"11111111-1111-4111-8111-111111111111","generation":1}
```

ACK ใช้ seq; ป้องกันงานซ้ำด้วย id โดยผูกกับ binding.id ไม่ใช้ seq สูงสุดแทนรายการ ACK เพราะบริการอาจส่งงานต่าง priority ไม่ตามลำดับ seq เสมอ เก็บเฉพาะ ACK ที่รับได้จริง ไม่ ACK ล่วงหน้าก่อนรับเข้าคิวเกม อย่ารอให้ NPC เสิร์ฟอาหารจนครบจึง ACK

เมื่อ binding/generation เปลี่ยน อย่าแนบ ACK รุ่นเก่าไปกับรุ่นใหม่ และอย่าล้าง receipt แล้วทำงานเดิมซ้ำหากยังเป็น binding เดิม งานนี้เป็น at-least-once delivery: receiver ต้อง idempotent; ไม่รับรอง exactly-once เมื่อเซิร์ฟเวอร์เกม crash ถ้าไม่เก็บสถานะรับงานอย่างทนทาน

### POST /tikkies/room/leave

ส่ง `{}` พร้อม headers เดิมเมื่อปิดห้อง ใช้ได้แบบ best-effort ถ้าปิดไม่ทัน heartbeat timeout จะจัดการต่อเอง

## 6. ปริมาณ ความเป็นธรรม และคิวเกม

- quantity เป็น integer 1..10000 ต่ออีเวนต์ ห้ามเงียบ ๆ clamp แล้ว ACK ทิ้งส่วนเกิน
- คนเดิมส่งซ้ำให้เพิ่มงาน helper/prank ของคนนั้นตามสเปก ไม่สร้าง NPC ซ้ำโดยไม่จำเป็น แยกทะเบียน helper กับ prank ได้
- ภาพและเอฟเฟกต์ต้องไม่บล็อกการรับอีเวนต์ หากคิวในเกมเต็มให้คงงานไว้ Relay โดยยังไม่ ACK
- หน้า poll มีได้ทั้ง Portrait และคำสั่งเกม; ทุกชนิดนับรวม limit
- test:true ใช้เส้นทางเดียวกับงานจริง แต่คิวทดสอบที่ Relay จะหมดอายุประมาณ 60 วินาที ห้ามใช้ยืนยันความทนทานของคิวงานจริง
- ระบบลูกค้า/AI หลายตัวและการชนะยังเป็นหน้าที่เกม API ไม่ได้ทดสอบหรือเปลี่ยนส่วนนั้นในรอบนี้

## 7. API ฝั่งโปรแกรม (อ้างอิง)

โปรแกรม Tikkies รุ่นที่รองรับ roblox-interactive-v1 ใช้รายการสินค้า/defaults เดิม ไม่ต้อง build EXE เพื่อเพิ่มชื่อสองคำสั่งนี้

Backend: `POST /api/interactive/{gameId}/bind`, `/api/interactive/{gameId}/status`, `/api/interactive/{gameId}/events`, `/api/interactive/{gameId}/release` ใช้ session/device authentication ของ Tikkies ไม่ใช้ Map Key ตัวเกมไม่ต้องเรียกชุดนี้

ทีมเกมเรียกเฉพาะ Relay ในหัวข้อ 5 หากต้องการทดสอบ ให้ผู้ทดสอบที่ได้รับสิทธิ์ preview เลือก AFC + บัญชี Roblox แล้วใช้ Test gift ใน Tikkies ขณะมี receiver ลงทะเบียนห้องอยู่ หากยังไม่มี receiver จะเห็น waiting หรือยังไม่เกิด gameplay ตามปกติ

## 8. ชื่อ รูป และจำนวนผู้ติดตาม

sender.name = ชื่อแสดงผล, uniqueId = handle, userId = TikTok ID string ส่วน followerCount เป็นข้อมูลจริงเมื่อแพลตฟอร์มมีให้เท่านั้น ค่าหายให้แสดง — ไม่สุ่มแทน

Tikkies ส่ง avatarUrl ให้ Relay เฉพาะโดเมนที่อนุญาต Relay แปลงรูปเป็น RGB pixels แล้วส่งแยก ไม่ให้เกมโหลด external URL ตรงเข้า ImageLabel

```json
{"id":"portrait:p_example","seq":2,"kind":"Portrait","sender":{"portraitId":"p_example","pixels":[16711680,65280,255]}}
```

ตัวอย่างย่อ pixels จริงต้องมี 1024 ค่า (32x32) หรือแบบเก่า 256 ค่า (16x16), ค่า RGB integer 0..16777215 Portrait ไม่มี effect/quantity; ACK แยกเหมือนงานปกติ อีเวนต์เกมจะมี sender.portraitId สำหรับจับคู่ รูปอาจมาทีหลัง ให้ใช้ placeholder และอัปเดตเมื่อได้รูป ห้ามหยุด helper/prank เพื่อรอรูป

ทีมเกมเลือก renderer ที่ Roblox รองรับเพื่อวาด pixels และจำกัด cache/จำนวน UI ตามเหมาะสม API เตรียมข้อมูลให้ ไม่ได้เพิ่ม UI หรือ asset รูปในแมพให้ในงานนี้

## 9. Error และ retry

| HTTP / error | การจัดการ |
|---|---|
| 401 UNAUTHORIZED | ตรวจ gameId และ AFC key; ไม่ retry รัว |
| 400 INVALID_ROOM | ตรวจ place/universe, players และ nativeBusy |
| 409 ROOM_NOT_REGISTERED | ลงทะเบียนห้องใหม่แล้ว poll ต่อ |
| 409 STALE_BINDING | เลิกส่ง ACK เก่ากับ generation ใหม่ ตรวจ binding ปัจจุบัน |
| 400 INVALID_ACK / INVALID_POLL | แก้ payload ไม่ retry แบบเดิมไม่จำกัด |
| 429 BACKPRESSURE / ROOM_CAPACITY | รอตาม Retry-After ถ้ามี และ backoff |
| 5xx / timeout | exponential backoff + jitter เช่น 1,2,4,8..30 วินาที เก็บ ACK รอ retry |

ไม่บันทึก keys/access tokens ลง log ไม่เปิด HTTP receiver นี้ให้ LocalScript เรียกด้วย secret ไม่มีการขอหรือส่งคุกกี้ TikTok

## 10. Checklist ส่งมอบและทดสอบ

- [ ] ทีมเกมเพิ่ม receiver และปรับ identity/quantity/profile ตามหัวข้อ 4 ทั้ง helper, prank และกาชา
- [ ] ทดสอบ Rose 1/3/1000 และ GG 1/3 จำนวนอาหารต้องคูณถูก ไม่สร้างคนเดิมซ้ำ
- [ ] ชื่อเหมือนกันแต่ userId ต่างกันต้องไม่รวม NPC; คนเดิมเปลี่ยนชื่อยังรวมงานถูก
- [ ] replay id เดิมไม่เพิ่มงาน; ACK หายแล้วรับซ้ำไม่ทำซ้ำ
- [ ] กาชาปกติ/ใหญ่ quantity 1/3 ทำสิทธิ์สุ่มครบ ใช้ active/jackpot ถูกต้อง และรับมือเพดาน 500 คนโดยไม่ทิ้งผลเงียบ ๆ
- [ ] ทดสอบผู้ควบคุมสองห้องไม่แย่งอีเวนต์กัน และ Magnet/Dance ไม่รับงาน AFC
- [ ] ทดสอบรูปมาช้า/ไม่มีรูป/ไม่มี followers และชื่อกรองไม่ผ่าน
- [ ] หยุด receiver/สลับ preset/ผู้ควบคุมออกห้อง/สิทธิ์หมด ต้องไม่มีงานข้ามบัญชี
- [ ] ทดสอบ LIVE จริงกับคอมโบหลังตัวรับเกมพร้อม

การทดสอบ API จำลองไม่เท่ากับการทดสอบระบบเสิร์ฟ/AI/คิว/แพ้ชนะในแมพจริง ดู AFC-API-verification.md สำหรับหลักฐานและขอบเขตที่ตรวจแล้ว
