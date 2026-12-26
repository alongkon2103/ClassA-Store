import assert from 'node:assert/strict'
import { afcDefaults } from './afc-api'
import { validateGameDefaults, type GameDefaultsDocument } from '../../lib/tikkiesGameDefaults'

export function extendAfcDefaults(current: GameDefaultsDocument): GameDefaultsDocument {
  const next = structuredClone(current)
  assert.equal(next.platform, 'roblox')
  for (const effect of afcDefaults.effects.slice(2)) {
    let saved = next.effects.find(e => e.responses.some(r => r.type === 'robloxEvent' && r.event === effect.key))
    if (!saved) { saved = structuredClone(effect); next.effects.push(saved) }
    if (!next.actions.some(a => a.effectId === saved!.id)) {
      const action = afcDefaults.actions.find(a => a.effectId === effect.id)!
      assert.ok(!next.actions.some(a => a.id === action.id), 'Conflicting action ID; review before applying')
      assert.ok(!next.actions.some(a => a.trigger.type === 'gift' && String(a.trigger.giftId) === action.trigger.giftId), 'gift_binding_conflict: review before applying')
      next.actions.push({ ...structuredClone(action), effectId: saved.id })
    }
  }
  return validateGameDefaults(next)
}
