import assert from 'node:assert/strict'
import { extendAfcDefaults } from './data/afc-extension'
import { afcDefaults } from './data/afc-api'
import { validateGameDefaults } from '../lib/tikkiesGameDefaults'
const old = validateGameDefaults({ ...afcDefaults, effects: afcDefaults.effects.slice(0, 2), actions: afcDefaults.actions.slice(0, 2) })
old.effects[0].name = 'ชื่อที่ผู้ดูแลแก้ไว้'
old.actions[0].cooldownSec = 2
const snapshot = JSON.stringify(old)
const next = extendAfcDefaults(old)
assert.equal(JSON.stringify(old), snapshot, 'Must not mutate input')
assert.deepEqual(next.effects.slice(0, 2), old.effects)
assert.deepEqual(next.actions.slice(0, 2), old.actions)
assert.equal(next.effects.length, 4)
assert.equal(next.actions.length, 4)
assert.deepEqual(extendAfcDefaults(next), next, 'Must be idempotent')
const conflict = structuredClone(old)
conflict.actions[0].trigger = { type: 'gift', giftId: '5658', giftName: 'custom', triggerThreshold: 1, repeatCombo: true, waitForCombo: true }
assert.throws(() => extendAfcDefaults(conflict), /gift_binding_conflict/, 'Conflicting gifts require review, not silent overwrite')
console.log('PASS AFC additive extension: keeps custom labels/cooldown, idempotent, rejects gift conflicts')
