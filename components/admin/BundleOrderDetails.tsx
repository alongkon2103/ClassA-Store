"use client"

import { useId, useRef, useState } from 'react'
import type { BundleOrderDetailsData } from '@/lib/orderSales'
import { isPermanentExpiry } from '@/lib/formatExpiresAt'

export default function BundleOrderDetails({ details, name, amount, locale }: {
  details: BundleOrderDetailsData; name: string; amount: number; locale: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [openedAt, setOpenedAt] = useState(0)
  const th = locale === 'th'
  const date = (value: string | null) => {
    if (!value) return '—'
    if (isPermanentExpiry(value)) return th ? 'ถาวร' : 'Permanent'
    return new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(value))
  }
  const status = (game: BundleOrderDetailsData['games'][number]) => {
    if (game.status === 'refunded') return th ? 'คืนเงินแล้ว' : 'Refunded'
    if (['revoked', 'cancelled', 'disputed'].includes(game.status) || ['revoked', 'removed', 'suspended', 'blocked', 'banned', 'rejected'].includes(game.whitelistStatus ?? '')) return th ? 'ถอนสิทธิ์แล้ว' : 'Access removed'
    if (game.status === 'expired' || game.whitelistStatus === 'expired' || game.expiresAt && Date.parse(game.expiresAt) <= openedAt) return th ? 'หมดอายุแล้ว' : 'Expired'
    if (game.pendingAccount) return th ? 'รอผูกบัญชี' : 'Awaiting account'
    return game.status === 'paid' && game.whitelistStatus === 'whitelisted' ? th ? 'ให้สิทธิ์แล้ว' : 'Access granted' : th ? 'รอส่งมอบ' : 'Awaiting delivery'
  }
  return <>
    <button type="button" onClick={() => { setOpenedAt(Date.now()); dialog.current?.showModal() }} className="mt-1 rounded text-[12px] text-accent-light underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent" aria-haspopup="dialog">
      {th ? `ดูเกมในสมาชิก (${details.games.length} เกม)` : `View included games (${details.games.length})`}
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} onKeyDown={event => {
      if (event.key !== 'Tab') return
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
      const first = buttons[0], last = buttons[buttons.length - 1]
      if (!first) return
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-border-soft bg-bg-card p-0 text-text-base shadow-xl backdrop:bg-black/70">
      <div className="flex items-start justify-between gap-4 border-b border-border-soft p-5">
        <div><h2 id={titleId} className="text-lg font-semibold">{name}</h2><p className="mt-1 text-[13px] text-text-muted">{th ? 'เกมและสิทธิ์ที่ได้รับจากรายการนี้' : 'Games and access included in this order'}</p></div>
        <button autoFocus type="button" onClick={() => dialog.current?.close()} className="shrink-0 rounded-lg border border-border-soft px-3 py-2 text-[12px] hover:bg-bg-card-hover focus-visible:outline-2 focus-visible:outline-accent">{th ? 'ปิด' : 'Close'}</button>
      </div>
      <div className="space-y-4 p-5">
        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border-soft bg-bg-base p-3 text-[13px] sm:grid-cols-2">
          <div><dt className="text-text-muted">{th ? 'ยอดของรายการนี้' : 'Order amount'}</dt><dd className="mt-1 font-semibold text-accent-light">฿{amount.toLocaleString(th ? 'th-TH' : 'en-US', { minimumFractionDigits: 2 })}</dd></div>
          <div><dt className="text-text-muted">{th ? 'สมาชิกหมดอายุ' : 'Membership expires'}</dt><dd className="mt-1">{date(details.expiresAt)}</dd></div>
        </dl>
        {details.includesTikkies && <p className="text-[13px] text-text-muted">{th ? 'รวมสิทธิ์ Tikkies ครบทุกฟังก์ชันตามระยะเวลาสมาชิก' : 'Includes full Tikkies features for the membership term.'}</p>}
        {!details.games.length ? <p className="text-[13px] text-text-muted">{th ? 'ยังไม่มีรายละเอียดเกมในรายการนี้' : 'No game details are available for this order yet.'}</p> : <ul className="divide-y divide-border-soft rounded-xl border border-border-soft">
          {details.games.map(game => <li key={game.id} className="flex flex-wrap items-start justify-between gap-2 p-3 text-[13px]">
            <div className="min-w-0"><p className="font-medium">{th ? game.nameTh || game.nameEn : game.nameEn || game.nameTh}</p><p className="mt-1 text-[12px] text-text-muted">{game.type === 'desktop_program' ? 'PC' : 'Roblox'}{game.username ? ` · ${game.username}` : ''}</p></div>
            <div className="text-right text-[12px] text-text-muted"><p>{status(game)}</p><p className="mt-1">{th ? 'หมดอายุ: ' : 'Expires: '}{date(game.expiresAt)}</p></div>
          </li>)}
        </ul>}
      </div>
    </dialog>
  </>
}
