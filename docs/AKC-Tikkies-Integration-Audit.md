# ตรวจแมพ AKC เทียบ Tikkies API — revision 2

## ข้อสรุป

**ยังไม่ได้เชื่อม HTTP API ของ Tikkies ในแมพ** มีระบบเกมและจุดรับ BindableEvent ภายในชื่อ AFCGift พร้อมสำหรับให้ทีมเกมทำ adapter แต่ยังไม่ใช่ receiver ที่เปิดใน Studio แล้วรับ LIVE ได้ทันที

ตรวจผ่าน MCP ในโหมด Edit ของ place `102286931543447`, universe `10782028015` ตรงกับสินค้า AFC `860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af` อ่านซอร์ส ไม่ require module ไม่ Fire event ไม่ Play/Stop และไม่แก้ source/property/asset/HTTP setting หรือ Publish แมพ

## สิ่งที่ทำแล้วและสิ่งที่ยังขาด

| ส่วน | โค้ดแมพปัจจุบัน | API ฝั่งเรา | งานทีมเกม |
|---|---|---|---|
| ผู้ช่วย | Helpers.gift มีแล้ว รวมคนเดิมตาม numeric userId | AFCHelper มีแล้ว | รับ quantity และ TikTok identity string |
| ลูกค้าแกล้ง | Customers.prank มีแล้ว เพิ่มของคนเดิม | AFCPrank มีแล้ว | รับ quantity และ identity อย่างถูกต้อง |
| กาชาปกติ | Gacha.roll / kind=gacha มีแล้ว | เพิ่ม AFCGacha แล้ว | รับสิทธิ์สุ่มเข้าคิวและกันซ้ำ |
| กาชาใหญ่ | kind=gachaBig ใช้ jackpot และ big flag มีแล้ว | เพิ่ม AFCGachaBig แล้ว | รับสิทธิ์สุ่มและข้อมูลผู้ส่ง; ตรวจภาพจริงภายหลัง |
| HTTP receiver | ไม่พบใน LuaSourceContainer ที่ค้น ทั้ง source ที่รันและ backup ที่อ่านได้ | room/poll/ACK/leave มีใน Relay | สร้าง receiver ฝั่ง ServerScriptService |
| ชื่อผู้ส่ง | แสดง Nameplate/name จาก argument โดยตรง | sender.name และ uniqueId มี | กรองข้อความ/ชื่อสำรอง/ปรับชื่อคนเดิม |
| รูปผู้ส่ง | ใช้ rbxthumb ของ Roblox UserId | Portrait RGB 32x32 มีใน Relay | เพิ่ม cache/renderer และอัปเดตภาพที่มาช้า |
| จำนวนผู้ติดตาม | ไม่มีทางแสดงจาก TikTok ในโค้ดที่อ่าน | followerCount เมื่อแหล่งข้อมูลส่งมา | เพิ่ม UI เฉพาะหากต้องการ; ข้อมูลหายใช้ — |
| ACK/dedup/session | ไม่พบในแมพ | Relay รองรับแล้ว | รับงานแบบ idempotent และกันข้าม binding |

## หลักฐานสำคัญจากซอร์ส

ตำแหน่งเป็น dot path ใน Studio; line number เป็น snapshot รอบนี้และอาจเปลี่ยนเมื่อทีมแก้ต่อ

- `ServerScriptService.Server.Game:106-119`: AFCGift รองรับ helper, prank, gacha, gachaBig และส่งเข้าโมดูลเกม ไม่มีการเรียก HTTP ในเส้นทางนี้
- `Game:125-162`: ปุ่มทดสอบใช้ FAKE_GIFTERS ที่จับ Roblox numeric ID กับชื่อแสดงผลตัวอย่าง แล้ว Fire AFCGift จึงแสดงรูปได้ระหว่างทดสอบ แต่ไม่ได้พิสูจน์ว่ารูป TikTok ใช้งานแล้ว
- `Game:138-181`: AFCTest เป็น admin/test remote มี CanTest gate อยู่แล้ว ไม่ควรเอา receiver ไปเปิดสิทธิ์ client remote นี้ให้ทุกคน
- `ServerScriptService.Server.Helpers:386-443`: แอตทริบิวต์ UserId เป็น number; คนเดิมเพิ่ม HelperItemsPerGift=10 ต่อ call ไม่รองรับ quantity ในหนึ่ง call และไม่อัปเดตชื่อคนเดิมเมื่อส่งซ้ำ
- `ServerScriptService.Server.Customers:323-369`: prankUser เป็น number; ต่อ call เพิ่ม PrankItemsPerGift=8; รูป/ชื่อผูก UserId เดิม
- `StarterPlayer.StarterPlayerScripts.Client.Nameplates:41-64`: ImageLabel ใช้ rbxthumb://AvatarHeadShot ของ UserId; Text=name โดยตรง ไม่มี Portrait processing
- `Client.Gacha:86` และ `Client.UI.Hud:177`: ใช้ Roblox headshot เช่นเดียวกัน ต้องปรับทั้งกาชาและรายชื่อผู้ช่วย ไม่ใช่เฉพาะป้าย NPC
- `ServerScriptService.Server.Gacha:30-36,98-139`: หมุน 4.5 วินาที แสดงผลอีก 1.5 วินาที เปิดพร้อมกันไม่เกิน 5 ช่องตามตัวนับ; เกินแล้วเก็บใน table queue ไม่มีเพดาน ไม่มี receipt หรือสถานะตอบรับให้ caller
- `Customers:475-479`: addMore จำกัดยอด total ของลูกค้าในรอบไว้ 500 และคืนค่าไม่บอก accepted/rejected count
- `ServerScriptService.Server.Round:28-71`: มี restart/winNow/add/setGoal ในเกม แต่ยังไม่เปิดเป็นคำสั่งของขวัญ API ในงานนี้ เพื่อไม่ให้ส่งของขวัญไปเรียก admin controls โดยไม่กำหนดโจทย์

การค้น HTTP/bridge ใช้คำ RequestAsync/GetAsync/PostAsync/Tikkies/acmagnet/AFCHelper/AFCPrank และตรวจ source ของ gameplay หลัก ไม่พบตัวรับ อ้างอิงเฉพาะ source ที่ MCP อ่านได้ ไม่ยืนยัน HTTP setting หรือโมดูลภายนอกที่ไม่ได้เปิดเผยซอร์ส

## กาชาที่เพิ่มในเกม

| preset | ผลสุ่ม (จำนวนลูกค้าที่เพิ่ม) | น้ำหนัก |
|---|---|---|
| normal | 5,10,20,30,50,100 | 35,25,18,12,7,3 |
| small | 1,2,3,5,8,10 | 30,25,20,12,8,5 |
| jackpot | 10,20,30,50,100,200 | 25,25,20,15,10,5 |

น้ำหนักเป็น relative weights ไม่บังคับรวม 100; ถ้าทุกช่องเป็น 0 ฟังก์ชันปัจจุบันกลับไปสุ่มเท่ากัน ไม่ได้ปิดกาชา ช่องที่ตั้งใน Settings อยู่ในหน่วยความจำของเซิร์ฟเวอร์และ reset เมื่อเริ่มใหม่

ผลสุ่มส่งไป Customers.addMore(value) คือเพิ่มจำนวนคน; อาหารที่แต่ละคนสั่งจะสุ่มอีกที ไม่ใช่เพิ่มอาหาร value ชิ้นโดยตรง กาชาใหญ่ใช้ jackpot เสมอ ปกติใช้ preset ที่ active อยู่ ปัจจุบันไม่ส่ง preset ข้าม API

## จุดที่ควรแก้ก่อนเชื่อมจริง (ไม่แก้ในรอบนี้)

1. **Identity:** เปลี่ยนทะเบียนเป็น TikTok ID string ที่มี namespace ไม่ใช้ display name, number conversion หรือ seed เป็นเอกลักษณ์ ห้ามนำ TikTok ID ไปขอ Roblox headshot; NPC appearance ที่สุ่มจาก CustomerPool เป็นคนละเรื่องกับรูปช่อง TikTok
2. **Quantity:** helper/prank ควรรับจำนวนงานรวมได้ โดยยังเป็นคนเดิม; gacha ต้องเก็บ quantity เป็นจำนวนสิทธิ์สุ่ม ไม่ใช่คูณผลที่สุ่มครั้งเดียว และห้ามลูปสร้างหมื่น task ในเฟรมเดียว
3. **รับงานกับ ACK:** เพิ่ม bounded intake queue พร้อมสถานะรับ/ปฏิเสธ และเก็บ receipt ตาม binding+event.id ก่อน ACK อย่า ACK เพียงเพราะ Fire BindableEvent สำเร็จ เพราะ handler เดิมไม่ตอบว่าเก็บงานครบหรือไม่
4. **เพดานลูกค้า/คิว:** ตอนกาชาได้ 200 แต่ total อยู่ 490 จะเพิ่มจริงเพียง 10; เมื่อ total=500 อาจเพิ่มไม่ได้อีกจน reset ต้องกำหนดวิธีพัก/ข้ามรอบ/รายงานผลจริง ไม่ถือว่า API รับจำนวนครบแล้ว gameplay จะครบเอง อีกจุดที่ควรแก้: prank ใหม่ทำ total += 1 โดยไม่จำกัด 500 หากทำให้ total=501 แล้วเรียก addMore(5) สูตร math.min(total+n,500) จะลด total กลับเป็น 500 แทนที่จะเพิ่ม เป็นความเสี่ยงต่อสถิติ/การจบรอบที่พบจากการอ่านโค้ด ยังไม่ได้ทดสอบใน Play mode
5. **ชื่อและรูป:** เปลี่ยน 3 จุดที่ใช้ rbxthumb ให้รับ Portrait; ทำ placeholder, bounded cache และ late update โดยไม่บล็อกงาน gameplay หรือข้อมูลชื่อ
6. **ข้อความจากภายนอก:** ไม่พบ FilterStringAsync ใน source ที่ค้น ชื่อ TikTok เป็น external text ที่ควบคุมไม่ได้ ต้องใช้เส้นทางกรองที่ Roblox รองรับ TextService ต้องใช้ผู้เขียน Roblox ที่ถูกต้องและอยู่ใน server ห้ามสร้าง Roblox ID ปลอมจาก TikTok ID ถ้าจัดหา identity/filter ที่รองรับไม่ได้ ให้ใช้ชื่อคงที่ปลอดภัยจนกว่าจะตัดสินวิธีที่ถูกต้อง
7. **Lifecycle:** receiver heartbeat/register ผู้เล่นจริง, backoff เมื่อ API ล่ม, ACK generation เดิมเท่านั้น, หยุดรับเมื่อ binding เปลี่ยน/เจ้าของออกห้อง และทดสอบสลับบัญชี/สองห้อง
8. **การตั้งค่าและข้อมูล gift:** giftLabel ใน Gacha.roll ไม่ได้มาจากชื่อของขวัญจริงใน protocol ปัจจุบัน ให้ใช้ป้ายคงที่ตาม effect หรือออกแบบ metadata รุ่นถัดไปก่อน อย่าเดาชื่อจาก giftId ที่ Relay ใช้เป็น alias ของ effect

แนวทาง text filtering อ้างอิง Roblox docs ที่อ่านในรอบนี้: https://create.roblox.com/docs/ui/text-filtering.md ไม่ได้แก้ระบบกรองหรือเพิ่ม user mapping ในแมพให้

## ฝั่ง API ที่เตรียมไว้รอบนี้

- เก็บ productId, slug afc, protocol, place/universe และกุญแจเดิม ไม่มีการหมุน key
- เก็บ AFCHelper/Rose และ AFCPrank/GG เดิม รวมถึงชื่อ/cooldown ที่ผู้ดูแลอาจปรับไว้
- เพิ่ม AFCGacha/Perfume 5658 และ AFCGachaBig/Doughnut 5879 เป็น binding ทดสอบ เปลี่ยนได้ภายหลัง
- สินค้ายัง inactive/preview ตามเดิม ไม่เปิดขาย ไม่สร้าง order หรือให้สิทธิ์ลูกค้าเพิ่ม
- ไม่เพิ่ม endpoint ใหม่ ใช้ Relay ร่วมโดยแยก gameId/commands; ไม่ restart bridge และไม่แก้ registry ของ Magnet/Dance
- บันทึก defaults ก่อนเพิ่ม และสำรอง SQLite อย่างสอดคล้องกันไว้ใน private server directory

คู่มือ HTTP/payload/ACK/Portrait และชุด config อยู่ใน AFC-API.th.md, AFC-defaults.json, AFC-receiver.example.json; กุญแจจริงให้เจ้าของระบบส่ง AFC-receiver.private.json แยกส่วนตัว ห้ามแนบลง Git หรือ ZIP สาธารณะ

## ขอบเขตการยืนยัน

อ่านโค้ดแบบ static และทดสอบ API ด้วยเซิร์ฟเวอร์จำลอง/ฐานข้อมูลแยก ไม่ได้ทดสอบ AI, movement, จำนวน NPC, FPS, ภาพกาชา หรือ TikTok LIVE ในแมพจริง ไม่ได้เชื่อม receiver ให้อัตโนมัติและไม่ได้แก้ Studio

ทีมเกมเริ่มจาก receiver + identity/quantity/dedup ก่อน จากนั้นทดสอบรูปและกาชา burst/เพดานต่อรอบ เมื่อส่วนเหล่านี้ผ่านจึงถือว่าเชื่อมครบ ไม่ใช้ภาพ fake-gifter จากปุ่มทดสอบเป็นหลักฐานว่าข้อมูล TikTok จริงครบแล้ว
