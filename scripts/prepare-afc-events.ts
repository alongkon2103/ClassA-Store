// Default is read-only. --apply adds only the two new gacha entries, preserving existing custom defaults.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { stableDefaultsJson, validateGameDefaults } from '../lib/tikkiesGameDefaults'
import { readGameIntegration, gameMapCredentialHash } from '../lib/integrations/gameIntegrationStorage'
import { readAdminGameConnection } from '../lib/integrations/tikkiesGameDefaults'
import { extendAfcDefaults } from './data/afc-extension'
import { AFC, afcIntegration } from './data/afc-api'

async function main() {
  const apply = process.argv.includes('--apply'), folder = process.argv.find(a => a.startsWith('--out='))?.slice(6)
  assert.ok(folder, 'Private output directory required')
  await fs.mkdir(folder, { recursive: true, mode: 0o700 })
  const result = await prisma.$transaction(async tx => {
    const product = await tx.products.findUniqueOrThrow({ where: { id: AFC.id }, select: { id: true, slug: true, is_active: true } })
    assert.equal(product.slug, AFC.slug)
    const integration = (await readGameIntegration(tx, AFC.id)).integration
    assert.equal(integration.universeId, afcIntegration.universeId)
    assert.deepEqual(integration.placeIds, [...afcIntegration.placeIds])
    const rows = await tx.$queryRaw<{ config: unknown; revision: string }[]>`SELECT config,revision FROM product_tikkies_defaults WHERE product_id=${AFC.id}::uuid FOR UPDATE`
    assert.equal(rows.length, 1)
    const current = validateGameDefaults(rows[0].config), next = extendAfcDefaults(current)
    const digest = (value: unknown) => createHash('sha256').update(stableDefaultsJson(value)).digest('hex')
    assert.equal(rows[0].revision, digest(current), 'Existing defaults revision mismatch')
    const gifts = await tx.gifts.findMany({ where: { id: { in: [5658, 5879] } }, select: { id: true, name: true } })
    assert.equal(gifts.length, 2, 'Both provisional gifts must exist')
    const revision = digest(next), changed = revision !== rows[0].revision
    if (apply && changed) {
      await fs.writeFile(folder + '/AFC-defaults-before-gacha.json', JSON.stringify(rows[0], null, 2), { flag: 'wx', mode: 0o600 })
      const affected = await tx.$executeRaw`UPDATE product_tikkies_defaults SET config=${JSON.stringify(next)}::jsonb,revision=${revision},updated_at=clock_timestamp() WHERE product_id=${AFC.id}::uuid AND revision=${rows[0].revision}`
      assert.equal(affected, 1)
    }
    await fs.writeFile(folder + '/AFC-defaults.json', JSON.stringify(apply ? next : current, null, 2))
    await fs.writeFile(folder + '/AFC-defaults-proposed.json', JSON.stringify(next, null, 2))
    return { productId: product.id, active: product.is_active, changed, applied: apply, previousRevision: rows[0].revision, revision, commands: next.effects.flatMap(e => e.responses.filter(r => r.type === 'robloxEvent').map(r => r.event)), gifts }
  }, { isolationLevel: 'Serializable', timeout: 15000 })
  if (apply) {
    const connection = await readAdminGameConnection(prisma, AFC.id, 'https://aclassstore.com')
    await fs.writeFile(folder + '/AFC-receiver.private.json', JSON.stringify(connection, null, 2), { mode: 0o600 })
    await fs.writeFile(folder + '/AFC-registry.private.json', JSON.stringify({ id: AFC.id, ...afcIntegration, commands: connection.commands, credentialHash: gameMapCredentialHash(AFC.id) }, null, 2), { mode: 0o600 })
  }
  console.log(JSON.stringify(result))
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'AFC preparation failed'); process.exitCode = 1 }).finally(() => prisma.$disconnect())
