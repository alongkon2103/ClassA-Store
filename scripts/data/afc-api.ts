export const AFC = { id: '860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af', slug: 'afc', name: 'AFC' } as const
export const afcIntegration = { schemaVersion: 1, mode: 'api', protocol: 'roblox-interactive-v1', universeId: '10782028015', placeIds: ['102286931543447'] } as const
export const afcDefaults = {
  schemaVersion: 1, platform: 'roblox',
  effects: [
    { id: '75a4fe96-1f89-4ff7-bc75-f35a2338f7fa', key: 'AFCHelper', name: 'เพิ่มผู้ช่วย / Add helper', category: 'help', imageUrl: null, responses: [{ type: 'robloxEvent', event: 'AFCHelper' }] },
    { id: '3025a08e-f930-4373-b1c8-fca7afee3118', key: 'AFCPrank', name: 'เพิ่มลูกค้าแกล้ง / Prank customer', category: 'troll', imageUrl: null, responses: [{ type: 'robloxEvent', event: 'AFCPrank' }] },
    { id: 'cd634257-eb6f-46f4-a882-e6137cf53cff', key: 'AFCGacha', name: 'กาชาออเดอร์ / Order gacha', category: 'troll', imageUrl: null, responses: [{ type: 'robloxEvent', event: 'AFCGacha' }] },
    { id: 'c274d9ee-b4b8-4675-b3c1-c5ae9d21433b', key: 'AFCGachaBig', name: 'กาชาใหญ่ Jackpot / Big gacha', category: 'troll', imageUrl: null, responses: [{ type: 'robloxEvent', event: 'AFCGachaBig' }] },
  ],
  actions: [
    { id: 'afc-helper-rose', effectId: '75a4fe96-1f89-4ff7-bc75-f35a2338f7fa', name: 'Rose → Helper', enabled: true, cooldownSec: 0, trigger: { type: 'gift', giftId: '5655', giftName: 'Rose', triggerThreshold: 1, repeatCombo: true, waitForCombo: true } },
    { id: 'afc-prank-gg', effectId: '3025a08e-f930-4373-b1c8-fca7afee3118', name: 'GG → Prank customer', enabled: true, cooldownSec: 0, trigger: { type: 'gift', giftId: '6247', giftName: 'GG', triggerThreshold: 1, repeatCombo: true, waitForCombo: true } },
    { id: 'afc-gacha-perfume', effectId: 'cd634257-eb6f-46f4-a882-e6137cf53cff', name: 'Perfume → Order gacha', enabled: true, cooldownSec: 0, trigger: { type: 'gift', giftId: '5658', giftName: 'Perfume', triggerThreshold: 1, repeatCombo: true, waitForCombo: true } },
    { id: 'afc-gacha-big-doughnut', effectId: 'c274d9ee-b4b8-4675-b3c1-c5ae9d21433b', name: 'Doughnut → Big gacha', enabled: true, cooldownSec: 0, trigger: { type: 'gift', giftId: '5879', giftName: 'Doughnut', triggerThreshold: 1, repeatCombo: true, waitForCombo: true } },
  ],
}
