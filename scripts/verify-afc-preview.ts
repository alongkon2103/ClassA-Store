import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { readTikkiesLibrary } from '../lib/integrations/tikkiesLibrary'
import { readTikkiesGameDefaults, readTikkiesInteractiveConfig } from '../lib/integrations/tikkiesGameDefaults'
import { AFC } from './data/afc-api'
import type { Identity } from '../lib/integrations/tikkies'

async function main() {
  const emails = (process.env.TIKKIES_TESTER_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean)
  const users = await prisma.users.findMany({ where: { email: { in: emails, mode: 'insensitive' } }, select: { email: true, accounts: { select: { provider: true, provider_account_id: true } } } })
  let checked = 0
  for (const user of users) {
    const identities: Identity[] = user.accounts.filter(a => a.provider === 'google' || a.provider === 'discord').map(a => ({ provider: a.provider as Identity['provider'], providerAccountId: a.provider_account_id }))
    if (!identities.length) continue
    const library = await readTikkiesLibrary(prisma, user.email, new Date(), 'https://aclassstore.com', AFC.id, identities)
    const game = library.games.find(g => g.id === AFC.id)
    assert.ok(game && 'preview' in game && game.preview === true, 'Tester cannot see AFC preview')
    assert.ok(game.purchasedAccounts.length > 0, 'Tester needs an existing entitled Roblox account')
    const config = await readTikkiesInteractiveConfig(prisma, { email: user.email!, productId: AFC.id, identities }, 'https://aclassstore.com')
    assert.deepEqual(config.commands, ['AFCHelper', 'AFCPrank', 'AFCGacha', 'AFCGachaBig'])
    const defaults = await readTikkiesGameDefaults(prisma, { email: user.email!, productId: AFC.id, identities }, 'https://aclassstore.com')
    assert.equal(defaults.document.effects.length, 4)
    assert.equal(defaults.document.actions.length, 4)
    checked++
  }
  assert.ok(checked > 0, 'No linked tester account could be verified')
  const anonymous = await readTikkiesLibrary(prisma, null, new Date(), 'https://aclassstore.com')
  assert.ok(!anonymous.games.some(g => g.id === AFC.id), 'AFC leaked into normal library')
  assert.equal((await prisma.products.findUniqueOrThrow({ where: { id: AFC.id }, select: { is_active: true } })).is_active, false)
  console.log(JSON.stringify({ previewAccountsChecked: checked, commandsVerified: true, hiddenFromNormalLibrary: true, inactiveProduct: true }))
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Verification failed'); process.exitCode = 1 }).finally(() => prisma.$disconnect())
