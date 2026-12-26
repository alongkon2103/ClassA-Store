import assert from 'node:assert/strict'
import { AFC, afcDefaults, afcIntegration } from './data/afc-api'
import { validateGameDefaults } from '../lib/tikkiesGameDefaults'
import { validateGameIntegration } from '../lib/gameIntegration'

const document = validateGameDefaults(afcDefaults)
assert.deepEqual(validateGameIntegration(afcIntegration).placeIds, ['102286931543447'])
assert.equal(afcIntegration.universeId, '10782028015')
assert.equal(AFC.slug, 'afc')
assert.deepEqual(document.effects.map(e => e.responses[0].event), ['AFCHelper', 'AFCPrank', 'AFCGacha', 'AFCGachaBig'])
assert.deepEqual(document.actions.map(a => a.trigger.giftId), ['5655', '6247', '5658', '5879'])
assert.ok(document.actions.every(a => a.enabled && a.trigger.waitForCombo === true && a.cooldownSec === 0))
assert.equal(new Set(document.effects.map(e => e.id)).size, 4)
console.log('AFC contract OK: isolated game, four commands, combo-complete gift bindings')
