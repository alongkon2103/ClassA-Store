import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { stableDefaultsJson, validateGameDefaults } from '../lib/tikkiesGameDefaults'
import { validateGameIntegration } from '../lib/gameIntegration'
import { gameMapCredentialHash, writeGameIntegration } from '../lib/integrations/gameIntegrationStorage'
import { readAdminGameConnection } from '../lib/integrations/tikkiesGameDefaults'
import { AFC, afcDefaults, afcIntegration } from './data/afc-api'

async function main() {
  const folder = process.argv[2]
  assert.ok(folder, 'Output folder required (private; never commit its contents)')
  const document = validateGameDefaults(afcDefaults), integration = validateGameIntegration(afcIntegration)
  const revision = createHash('sha256').update(stableDefaultsJson(document)).digest('hex')
  assert.ok(gameMapCredentialHash(AFC.id))
  await fs.mkdir(folder, { recursive: true, mode: 0o700 })
  const result = await prisma.$transaction(async tx => {
    const matches = await tx.products.findMany({ where: { OR: [{ id: AFC.id }, { slug: AFC.slug }, { name_en: { equals: AFC.name, mode: 'insensitive' } }] }, select: { id: true, is_active: true, slug: true } })
    if (matches.length) {
      assert.equal(matches.length, 1, 'Conflicting AFC product; do not overwrite')
      assert.equal(matches[0].id, AFC.id); assert.equal(matches[0].slug, AFC.slug); assert.equal(matches[0].is_active, false)
      const rows = await tx.$queryRaw<{revision:string}[]>`SELECT revision FROM product_tikkies_defaults WHERE product_id=${AFC.id}::uuid`
      assert.equal(rows[0]?.revision, revision, 'AFC defaults edited; refusing overwrite')
      const integrations = await tx.$queryRaw<{config:unknown}[]>`SELECT config FROM product_tikkies_integrations WHERE product_id=${AFC.id}::uuid`
      assert.deepEqual(validateGameIntegration(integrations[0]?.config), integration)
    } else {
      await tx.products.create({ data: { id: AFC.id, slug: AFC.slug, name_th: AFC.name, name_en: AFC.name, description_th: 'เตรียมเชื่อม Tikkies — สำหรับทดสอบ ยังไม่เปิดจำหน่าย', description_en: 'Tikkies API integration preview — not for sale', price: 0, is_active: false, is_featured: false, type: 'roblox_whitelist', roblox_universe_id: integration.universeId, roblox_place_ids: integration.placeIds, is_consignment: false } })
      await writeGameIntegration(tx, AFC.id, integration)
      await tx.$executeRaw`INSERT INTO product_tikkies_defaults(product_id,config,revision,updated_at) VALUES(${AFC.id}::uuid,${JSON.stringify(document)}::jsonb,${revision},clock_timestamp())`
    }
    const product = await tx.products.findUniqueOrThrow({ where: { id: AFC.id }, select: { id: true, is_active: true, price: true, product_variants: { select: { id: true } } } })
    assert.equal(product.is_active, false); assert.equal(product.product_variants.length, 0)
    return { productId: AFC.id, active: false, revision, commands: document.effects.map(e => e.key) }
  }, { isolationLevel: 'Serializable', timeout: 15000 })
  const connection = await readAdminGameConnection(prisma, AFC.id, 'https://aclassstore.com')
  await fs.writeFile(folder + '/AFC-receiver.private.json', JSON.stringify(connection, null, 2), { mode: 0o600 })
  await fs.writeFile(folder + '/AFC-registry.private.json', JSON.stringify({ id: AFC.id, placeIds: integration.placeIds, universeId: integration.universeId, commands: result.commands, credentialHash: gameMapCredentialHash(AFC.id) }, null, 2), { mode: 0o600 })
  await fs.writeFile(folder + '/AFC-defaults.json', JSON.stringify(document, null, 2))
  console.log(JSON.stringify({ ...result, privateConfigSaved: true }))
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Provisioning failed'); process.exitCode = 1 }).finally(() => prisma.$disconnect())
