import assert from 'node:assert/strict'

async function main() {
  const url = 'postgresql://postgres:local-real-membership@127.0.0.1:55433/postgres'
  assert.equal(process.env.MEMBERSHIP_QA_ISOLATED, 'true')
  assert.equal(process.env.DATABASE_URL, url)
  const { PrismaClient } = await import('@prisma/client')
  const { PrismaPg } = await import('@prisma/adapter-pg')
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({ connectionString: url, max: 1 })
  const db = new PrismaClient({ adapter: new PrismaPg(pool) })
  globalThis.prisma = db
  const stub = (name: string, exports: unknown) => { const id = require.resolve(name); require.cache[id] = { id, filename: id, loaded: true, exports } as NodeModule }
  stub('../lib/adminAuth', { requireAdminPage: async () => {} })
  stub('next-intl/server', { setRequestLocale: () => {} })
  for (const name of ['../app/[locale]/admin/DashboardClient', '../app/[locale]/admin/orders/AdminOrdersClient', '../app/[locale]/admin/analytics/AnalyticsClient']) stub(name, { __esModule: true, default: () => null })
  stub('../lib/integrations/tikkiesRoblox', { resolveTikkiesBinding: async (ign: string) => ({ roblox_user_id: '123456789', roblox_username: ign, roblox_resolved_for: ign.toLowerCase() }) })
  globalThis.fetch = (async () => { throw new Error('No network in parent order QA') }) as typeof fetch
  try {
    const user = await db.users.create({ data: { username: 'Synthetic member', email: 'parent-orders@localhost.test' } })
    const admin = await db.users.create({ data: { username: 'Synthetic admin', role: 'admin' } })
    const games: { id: string }[] = []
    for (let i = 0; i < 8; i++) games.push(await db.products.create({ data: { slug: 'qa-order-game-' + i, name_en: 'Game ' + i, name_th: 'เกม ' + i, price: 100, type: i === 7 ? 'desktop_program' : 'roblox_whitelist', program_key: i === 7 ? 'qa_order_desktop' : null, is_active: true, is_consignment: false } }))
    const bundle = await db.products.create({ data: { slug: 'ac-games-membership', name_en: 'A Class Games Membership', name_th: 'สมาชิก A Class Games', price: 619, type: 'bundle', is_active: true, is_consignment: false, bundle_all_ac_games: true, bundle_includes_tikkies: true } })
    const variant = await db.product_variants.create({ data: { product_id: bundle.id, price: 619, duration_type: 'days', duration_days: 30, label_th: '30 วัน', label_en: '30 days', is_active: true, variant_type: 'normal' } })
    const { freezeBundle } = await import('../lib/bundles')
    const { fulfillPaidOrder } = await import('../lib/orderFulfillment')
    const { readTikkiesMembership } = await import('../lib/integrations/tikkiesMembership')
    const parent = await db.orders.create({ data: { user_id: user.id, product_id: bundle.id, variant_id: variant.id, amount: 619, goods_amount: 619, status: 'pending', order_type: 'BUNDLE', payment_method: 'card', whitelisted_username: 'QaParentOrders', bundle_snapshot: await freezeBundle(db, bundle, variant) } })
    await fulfillPaidOrder(parent.id)
    const normal = await db.orders.create({ data: { user_id: user.id, product_id: games[0].id, amount: 100, status: 'paid', order_type: 'NEW', paid_at: new Date() } })
    const manualZero = await db.orders.create({ data: { user_id: user.id, product_id: games[0].id, amount: 0, status: 'paid', order_type: 'NEW', payment_method: 'admin_manual', recorded_by_id: admin.id, paid_at: new Date() } })
    const pending = await db.orders.create({ data: { user_id: user.id, product_id: games[1].id, amount: 50, status: 'pending', order_type: 'NEW' } })
    await db.orders.create({ data: { user_id: user.id, product_id: games[0].id, amount: 0, status: 'paid', order_type: 'TRIAL', paid_at: new Date() } })
    await db.orders.create({ data: { user_id: user.id, product_id: games[1].id, amount: 0, status: 'paid', order_type: 'BUNDLE_GAME', paid_at: new Date() } })
    const state = async () => ({ orders: await db.orders.findMany({ orderBy: { id: 'asc' } }), whitelist: await db.user_whitelist_access.findMany({ orderBy: { id: 'asc' } }), desktop: await db.user_program_access.findMany({ orderBy: { id: 'asc' } }), membership: await db.$transaction(tx => readTikkiesMembership(tx, user.email!, new Date())) })
    const before = await state()
    const Dashboard = (await import('../app/[locale]/admin/page')).default
    const dashboard = await Dashboard({ params: Promise.resolve({ locale: 'th' }) })
    const dashboardData = dashboard.props.data
    assert.equal(dashboardData.totalOrders, 4, 'Dashboard counts primary orders, not bundle entitlement children')
    assert.equal(dashboardData.pendingOrders, 1)
    assert.equal(dashboardData.todayRevenue, 719)
    assert.equal(dashboardData.todayManualCount, 1, 'Legitimate zero-value manual sale remains visible/countable')
    assert.deepEqual(new Set(dashboardData.recentOrders.map((o: { id: string }) => o.id)), new Set([parent.id, normal.id, manualZero.id, pending.id]))
    const memberRecent = dashboardData.recentOrders.find((o: { id: string }) => o.id === parent.id)
    assert.equal(memberRecent.amount, 619)
    assert.equal(memberRecent.bundleDetails.games.length, 8)
    assert.equal(dashboardData.topSellingProducts.find((p: { id: string }) => p.id === bundle.id)?.salesCount, 1)
    assert.equal(dashboardData.topSellingProducts.find((p: { id: string }) => p.id === games[0].id)?.salesCount, 2)
    assert.ok(dashboardData.topSellingProducts.every((p: { id: string }) => [bundle.id, games[0].id].includes(p.id)))
    console.log('PASS actual dashboard: parent counts/ranking, real revenue, one membership row with all games and legitimate zero-value orders')

    const Orders = (await import('../app/[locale]/admin/orders/page')).default
    const orderPage = await Orders()
    assert.deepEqual(new Set(orderPage.props.orders.map((o: { id: string }) => o.id)), new Set([parent.id, normal.id, manualZero.id]))
    const memberOrder = orderPage.props.orders.find((o: { id: string }) => o.id === parent.id)
    assert.equal(memberOrder.amount, 619)
    assert.equal(memberOrder.bundleDetails.games.length, 8)
    assert.equal(memberOrder.bundleDetails.includesTikkies, true)
    assert.ok(memberOrder.bundleDetails.games.every((g: { expiresAt: string }) => g.expiresAt === before.membership.expiresAt))
    assert.ok(memberOrder.bundleDetails.games.every((g: object) => !('key_value' in g) && !('user_id' in g)))
    console.log('PASS actual orders page: one paid parent with actual amount; read-only game/expiry details, no license keys')

    const Analytics = (await import('../app/[locale]/admin/analytics/page')).default
    const analytics = await Analytics({ searchParams: Promise.resolve({}) })
    const data = analytics.props.data
    assert.equal(data.totalStats.total_orders, 4)
    assert.equal(data.totalStats.total_revenue, 719)
    assert.equal(data.recentOrders.length, 3)
    assert.equal(data.ordersByStatus.reduce((sum: number, row: { count: number }) => sum + row.count, 0), 4)
    assert.equal(data.ordersByPayment.reduce((sum: number, row: { count: number }) => sum + row.count, 0), 4)
    assert.equal(data.revenueBySource.reduce((sum: number, row: { count: number }) => sum + row.count, 0), 4)
    assert.equal(data.topProducts.reduce((sum: number, row: { order_count: number }) => sum + row.order_count, 0), 3)
    assert.equal(data.revenueOverTime.reduce((sum: number, row: { count: number }) => sum + row.count, 0), 3)
    assert.equal(data.recentOrders.find((o: { id: string }) => o.id === parent.id).bundleDetails.games.length, 8)
    const { bangkokDayKey } = await import('../lib/bangkokTz')
    const today = bangkokDayKey(new Date())
    const dated = await Analytics({ searchParams: Promise.resolve({ from: today, to: today }) })
    assert.equal(dated.props.data.totalStats.total_orders, 4)
    assert.equal(dated.props.data.recentOrders.length, 3)
    const empty = await Analytics({ searchParams: Promise.resolve({ from: '2099-01-01', to: '2099-01-01' }) })
    assert.equal(empty.props.data.totalStats.total_orders, 0)
    assert.equal(empty.props.data.recentOrders.length, 0)
    const { adminBundleChildren, readBundleOrderDetails } = await import('../lib/orderSales')
    const { filterOrders } = await import('../app/[locale]/admin/orders/order-list-model')
    const raw = await db.orders.findUniqueOrThrow({ where: { id: parent.id }, include: { products: true, bundle_children: adminBundleChildren } })
    const pendingDetails = readBundleOrderDetails({ ...raw, user_id: null, bundle_children: raw.bundle_children.filter(child => child.products.type !== 'desktop_program') })!
    assert.equal(pendingDetails.games.length, 8)
    assert.equal(pendingDetails.games.find(game => game.type === 'desktop_program')?.pendingAccount, true)
    const revoked = { ...raw.bundle_children[0], status: 'revoked', whitelist_status: 'revoked' }
    assert.equal(readBundleOrderDetails({ ...raw, bundle_children: [revoked, ...raw.bundle_children.slice(1)] })!.games.find(game => game.id === revoked.id)?.status, 'revoked', 'Frozen fallback never overrides an actual revoked child')
    const added = { ...raw.bundle_children[0], id: 'synthetic-new-child', product_id: 'synthetic-new-game', products: { name_th: 'เกมใหม่', name_en: 'Future game', type: 'roblox_whitelist' } }
    assert.equal(readBundleOrderDetails({ ...raw, bundle_children: [...raw.bundle_children, added] })!.games.length, 9, 'Details include games materialized after the frozen purchase')
    assert.equal(readBundleOrderDetails({ ...raw, bundle_snapshot: null })!.games.length, 8, 'Legacy/corrupt terms do not hide actual grant records')
    assert.equal(filterOrders(orderPage.props.orders, { search: 'Game 7', product: 'all', fulfillment: 'all', sort: 'newest' }).length, 1, 'Searching an included game finds the parent membership')
    const after = await state()
    assert.deepEqual(after, before, 'All page queries leave paid orders, game/Tikkies entitlements and expiry untouched')
    console.log('PASS actual analytics: status/channel/source/product/chart counts use parents; game/Tikkies state is unchanged')
  } finally { await db.$disconnect(); await pool.end() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
