"use client"

import { useId, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, Check, Plus, X } from "lucide-react"
import type { gifts as Gift } from "@prisma/client"
import type { GameDefaultAction, GameDefaultsPlatform, GameEffect } from "@/lib/tikkiesGameDefaults"
import { validateGameTrigger } from "@/lib/tikkiesGameDefaults"
import FunctionGiftPicker from "./FunctionGiftPicker"
import GameEffectEditor from "./GameEffectEditor"
import { godotBaseEvent, type GodotCommand, type GodotParam } from "@/lib/godotPrograms"
import { buttonClass, copy, inputClass, newId, newTrigger, primaryClass, responseSummary, triggerNames } from "./game-defaults-model"

export default function GameDefaultActionEditor({ action, effects, gifts, platform, th, onKeep, onAddEffect, onCancel, inModal = false, interactive = false, godotCommands = [] }: {
  action: GameDefaultAction | null; effects: GameEffect[]; gifts: Gift[]; platform: GameDefaultsPlatform; th: boolean
  onKeep: (action: GameDefaultAction) => void; onAddEffect: (effect: GameEffect) => boolean; onCancel: () => void; inModal?: boolean; interactive?: boolean; godotCommands?: GodotCommand[]
}) {
  const prefix = useId(), names = triggerNames(th)
  const [draft, setDraft] = useState<GameDefaultAction>(() => action ? copy(action) : { id: `action-${newId()}`, name: "", effectId: "", enabled: true, trigger: newTrigger("gift"), cooldownSec: 0 })
  const initial = useRef(JSON.stringify(draft))
  const [step, setStep] = useState(1), [addingEffect, setAddingEffect] = useState(false), [error, setError] = useState("")
  const trigger = draft.trigger, type = String(trigger.type), standard = ["gift", "chat", "like", "follow", "share", "member", "subscribe"].includes(type)
  const patch = (fields: Record<string, unknown>) => setDraft({ ...draft, trigger: { ...trigger, ...fields } })
  const next = () => {
    try { validateGameTrigger(trigger) } catch { setError(th ? "ตรวจสอบเงื่อนไขจากผู้ชมก่อน" : "Check the viewer trigger settings."); return }
    if (type === "gift" && (!Number.isInteger(trigger.triggerThreshold ?? 1) || Number(trigger.triggerThreshold ?? 1) < 1 || Number(trigger.triggerThreshold ?? 1) > 10000)) { setError(th ? "จำนวนของขวัญต้องเป็นจำนวนเต็ม 1–10000" : "Gift quantity must be a whole number from 1–10000."); return }
    if (type === "like" && (!Number.isInteger(trigger.likeThreshold) || Number(trigger.likeThreshold) < 1 || Number(trigger.likeThreshold) > 1000000)) { setError(th ? "จำนวนไลก์ต้องเป็นจำนวนเต็ม 1–1000000" : "Likes must be a whole number from 1–1000000."); return }
    setError(""); setStep(2)
  }
  const keep = () => {
    const selected = effects.find(effect => effect.id === draft.effectId)
    if (!selected) { setError(th ? "เลือกอีเวนต์เกมก่อน" : "Choose a game event."); return }
    if (!Number.isFinite(draft.cooldownSec) || draft.cooldownSec < 0 || draft.cooldownSec > 3600) { setError(th ? "ระยะพักต้องอยู่ระหว่าง 0–3600 วินาที" : "Cooldown must be from 0–3600 seconds."); return }
    onKeep({ ...draft, name: draft.name.trim() || selected.name })
  }
  const cancel = () => {
    if (JSON.stringify(draft) !== initial.current && !confirm(th ? "ยกเลิกการแก้ไข Action นี้?" : "Discard changes to this Action?")) return
    onCancel()
  }
  const effect = effects.find(item => item.id === draft.effectId)
  const quantity = Math.max(1, Math.min(10000, Math.trunc(Number(trigger.triggerThreshold)) || 1)), exampleGifts = Math.max(10, quantity)
  const exampleRuns = trigger.repeatCombo === false ? 1 : Math.floor(exampleGifts / quantity)
  const activeFilters = [Number(trigger.minDiamonds) > 0, Number(trigger.minRepeat) > 0, trigger.waitForCombo === true].filter(Boolean).length
  if (addingEffect) return <GameEffectEditor effect={null} platform={platform} godotCommands={godotCommands} interactive={interactive} th={th} inModal={inModal} onCancel={() => setAddingEffect(false)} onKeep={next => { if (onAddEffect(next)) { setDraft({ ...draft, effectId: next.id }); setAddingEffect(false) } }} />
  return <section className={`min-w-0 space-y-5 bg-bg-card p-5 ${inModal ? "" : "rounded-xl border border-accent/30"}`} aria-label={th ? "แก้ไข Action" : "Action editor"}>
    <header className={`flex flex-wrap items-center justify-between gap-3 ${inModal ? "sticky top-0 z-10 -mx-5 -mt-5 border-b border-accent/15 bg-bg-card px-5 py-4" : ""}`}><div><h3 className="font-semibold">{action ? th ? "แก้ไข Action" : "Edit Action" : th ? "เพิ่ม Action" : "Add Action"}</h3><p className="mt-1 text-[12px] text-text-muted">{step === 1 ? th ? "1. เมื่อผู้ชมทำอะไร" : "1. Choose a viewer trigger" : th ? "2. ให้เกิดอะไรในเกม" : "2. Choose a game event"}</p></div><button type="button" data-editor-close className={buttonClass} onClick={cancel} aria-label={th ? "ปิด" : "Close"}><X size={16} /></button></header>
    {step === 1 ? <div className="space-y-4">
      <div><label htmlFor={`${prefix}-type`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "เหตุการณ์จากผู้ชม" : "Viewer trigger"}</label><select id={`${prefix}-type`} data-testid="action-trigger" autoFocus className={inputClass} value={type} onChange={event => { setDraft({ ...draft, trigger: newTrigger(event.target.value) }); setError("") }}>{!standard && <option value={type}>{names[type] || type} {th ? "(จากไฟล์นำเข้า)" : "(imported)"}</option>}{["gift", "chat", "like", "follow", "share", "member", "subscribe"].map(value => <option key={value} value={value}>{names[value]}</option>)}</select></div>
      {type === "gift" && <>
        <div><label htmlFor={`${prefix}-gift`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "ของขวัญ" : "Gift"}</label><FunctionGiftPicker inDialog={inModal} id={`${prefix}-gift`} label={th ? "เลือกของขวัญ" : "Choose a gift"} gifts={gifts.filter(gift => !gift.trigger_type || gift.trigger_type.toLowerCase() === "gift")} value={trigger.giftId ? Number(trigger.giftId) : null} onChange={value => { const gift = gifts.find(item => item.id === value); patch({ giftId: value === null ? null : String(value), giftName: gift?.name || "" }) }} placeholder={th ? "ของขวัญใดก็ได้" : "Any gift"} noOptions={th ? "ไม่พบของขวัญ" : "No gifts found"} unavailable={String(trigger.giftName || (th ? "ของขวัญเดิม" : "Existing gift"))} /></div>
        <div role="group" aria-label={th ? "การทำงานของของขวัญ" : "Gift frequency"} className="divide-y divide-accent/10 rounded-lg border border-accent/20 bg-bg-base px-3">
          <div className="flex items-center justify-between gap-3 py-2"><label htmlFor={`${prefix}-quantity`} className="text-[13px]">{th ? "ของขวัญต่อครั้ง" : "Gifts per run"}</label><span className="inline-flex shrink-0 items-center gap-2"><input id={`${prefix}-quantity`} data-testid="gift-quantity" type="number" min={1} max={10000} step={1} className={`${inputClass} !min-h-8 !w-20 py-1 text-center`} value={Number(trigger.triggerThreshold ?? 1)} onChange={event => patch({ triggerThreshold: Number(event.target.value) })} /><span className="text-[12px] text-text-muted">{th ? "ชิ้น" : "gifts"}</span></span></div>
          <label data-testid="gift-repeat-control" className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-[13px]"><span>{th ? "ทำซ้ำตามจำนวนที่ส่ง" : "Repeat by gift quantity"}</span><span className="relative inline-flex shrink-0"><input data-testid="gift-repeat" type="checkbox" role="switch" aria-label={th ? "ทำซ้ำตามจำนวนที่ส่ง" : "Repeat by gift quantity"} className="peer sr-only" checked={trigger.repeatCombo !== false} onChange={event => patch({ repeatCombo: event.target.checked })} /><span aria-hidden="true" className="relative h-5 w-9 rounded-full bg-text-muted/30 transition peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"><span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${trigger.repeatCombo !== false ? "translate-x-4" : ""}`} /></span></span></label>
          <p data-testid="gift-example" className="py-2 text-[12px] text-text-muted">{th ? `ส่ง ${exampleGifts} ชิ้น → ทำงาน ${exampleRuns} ครั้ง` : `Send ${exampleGifts} gifts → run ${exampleRuns} ${exampleRuns === 1 ? "time" : "times"}`}</p>
        </div>
        <details data-testid="gift-filters" className="rounded-lg border border-accent/15 px-3 py-2.5"><summary className="cursor-pointer text-[12px] text-text-muted">{th ? "ตัวกรองเพิ่มเติม" : "Additional filters"}{activeFilters > 0 && <span className="ml-2 text-accent-light">{th ? `${activeFilters} รายการ` : `${activeFilters} active`}</span>}</summary><div className="mt-3 space-y-3"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><label htmlFor={`${prefix}-diamonds`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "เพชรรวมขั้นต่ำ" : "Minimum diamonds"}</label><input id={`${prefix}-diamonds`} data-testid="gift-min-diamonds" type="number" min={0} max={1000000000} step={1} className={inputClass} value={Number(trigger.minDiamonds ?? 0)} onChange={event => patch({ minDiamonds: Number(event.target.value) })} /></div><div><label htmlFor={`${prefix}-combo`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "คอมโบขั้นต่ำ" : "Minimum combo"}</label><input id={`${prefix}-combo`} data-testid="gift-min-repeat" type="number" min={0} max={10000} step={1} className={inputClass} value={Number(trigger.minRepeat ?? 0)} onChange={event => patch({ minRepeat: Number(event.target.value) })} /></div></div><p className="text-[11px] text-text-muted">{th ? "ใส่ 0 เพื่อรับทุกจำนวน" : "Use 0 to accept any quantity."}</p><div><label className="flex items-center gap-2 text-[12px]"><input data-testid="gift-wait-combo" type="checkbox" checked={trigger.waitForCombo === true} onChange={event => patch({ waitForCombo: event.target.checked })} />{th ? "รอจบคอมโบก่อนทำงาน" : "Wait until the combo ends"}</label><p className="mt-1 pl-5 text-[11px] text-text-muted">{th ? "ไม่เลือก = ทำงานทันทีที่ได้รับของขวัญ" : "Unchecked = run immediately when a gift arrives."}</p></div></div></details>
      </>}
      {type === "like" && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><div><label htmlFor={`${prefix}-likes`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "ทำงานทุกกี่ไลก์" : "Run every likes"}</label><input id={`${prefix}-likes`} data-testid="like-quantity" type="number" min={1} max={1000000} step={1} className={inputClass} value={Number(trigger.likeThreshold)} onChange={event => patch({ likeThreshold: Number(event.target.value) })} /></div><div><label htmlFor={`${prefix}-like-mode`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "วิธีนับ" : "Count likes"}</label><select id={`${prefix}-like-mode`} className={inputClass} value={String(trigger.likeMode || "total")} onChange={event => patch({ likeMode: event.target.value })}><option value="perUser">{th ? "แยกผู้ชมแต่ละคน" : "Per viewer"}</option><option value="total">{th ? "รวมผู้ชมทุกคน" : "Everyone combined"}</option></select></div></div>}
      {type === "chat" && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><div><label htmlFor={`${prefix}-keyword`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "คำในแชท (เว้นว่างเพื่อรับทุกข้อความ)" : "Chat keyword (empty matches any message)"}</label><input id={`${prefix}-keyword`} data-testid="chat-keyword" className={inputClass} maxLength={200} value={String(trigger.keyword || "")} onChange={event => patch({ keyword: event.target.value })} /></div><div><label htmlFor={`${prefix}-match`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "การจับคำ" : "Match"}</label><select id={`${prefix}-match`} className={inputClass} value={String(trigger.chatMatchMode || "contains")} onChange={event => patch({ chatMatchMode: event.target.value })}><option value="contains">{th ? "มีคำนี้" : "Contains"}</option><option value="startsWith">{th ? "ขึ้นต้นด้วยคำนี้" : "Starts with"}</option></select></div></div>}
      {!standard && <p className="rounded-lg bg-bg-base p-3 text-[12px] text-text-muted">{th ? "เก็บเงื่อนไขจากไฟล์นำเข้าทั้งหมดไว้ เลือกเหตุการณ์อื่นเพื่อเปลี่ยน" : "All imported trigger settings are retained. Choose another trigger to replace them."}</p>}
    </div> : <div className="space-y-4">
      <div><label htmlFor={`${prefix}-effect`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "อีเวนต์เกม" : "Game event"}</label><select id={`${prefix}-effect`} data-testid="action-effect" className={inputClass} value={draft.effectId} onChange={event => { const { params: _values, ...rest } = draft; setDraft({ ...rest, effectId: event.target.value }); setError("") }}><option value="">{th ? "เลือกอีเวนต์เกม…" : "Choose a game event…"}</option>{effects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{effect && <p className="mt-2 break-words text-[12px] text-text-muted">{responseSummary(effect, th, godotCommands)}</p>}</div>
      {platform === "godot" && effect && <GodotActionValues key={effect.id} params={godotBaseEvent(effect.responses, godotCommands)?.params || []} values={draft.params} th={th} prefix={prefix} onChange={values => { const { params: _old, ...rest } = draft; setDraft(values ? { ...rest, params: values } : rest); setError("") }} />}
      {!addingEffect && <button type="button" className={buttonClass} disabled={effects.length >= 200} onClick={() => setAddingEffect(true)}><Plus size={15} />{th ? "เพิ่มอีเวนต์เกมใหม่" : "Add new game event"}</button>}
      <details className="rounded-lg border border-accent/15 p-3"><summary className="cursor-pointer text-[12px] text-text-muted">{th ? "ชื่อ Action และระยะพัก" : "Action name and cooldown"}</summary><div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><div><label htmlFor={`${prefix}-name`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "ชื่อ Action (ไม่บังคับ)" : "Action name (optional)"}</label><input id={`${prefix}-name`} maxLength={200} className={inputClass} value={draft.name} placeholder={effect?.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></div><div><label htmlFor={`${prefix}-cooldown`} className="mb-1.5 block text-[12px] text-text-muted">{th ? "ระยะพัก (วินาที)" : "Cooldown (seconds)"}</label><input id={`${prefix}-cooldown`} type="number" min={0} max={3600} step="any" className={inputClass} value={draft.cooldownSec} onChange={event => setDraft({ ...draft, cooldownSec: Number(event.target.value) })} /></div></div></details>
    </div>}
    {error && <p role="alert" className="text-[13px] text-red-400">{error}</p>}
    {!addingEffect && <footer className={`flex flex-wrap justify-between gap-2 ${inModal ? "sticky bottom-0 z-10 -mx-5 -mb-5 border-t border-accent/15 bg-bg-card px-5 py-4" : ""}`}>{step === 2 ? <button type="button" className={buttonClass} onClick={() => { setStep(1); setError("") }}><ArrowLeft size={15} />{th ? "ย้อนกลับ" : "Back"}</button> : <button type="button" className={buttonClass} onClick={cancel}>{th ? "ยกเลิก" : "Cancel"}</button>}{step === 1 ? <button type="button" className={primaryClass} onClick={next}>{th ? "ถัดไป" : "Next"}<ArrowRight size={15} /></button> : <button type="button" className={primaryClass} onClick={keep}><Check size={15} />{th ? "เก็บ Action" : "Keep Action"}</button>}</footer>}
  </section>
}

// Godot games: this Action's own values for its event (empty box = the game's usual value, shown as the placeholder).
function GodotActionValues({ params, values, th, prefix, onChange }: { params: GodotParam[]; values: Record<string, number> | undefined; th: boolean; prefix: string; onChange: (values: Record<string, number> | undefined) => void }) {
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(params.map(param => [param.name, values?.[param.name] === undefined ? "" : String(values[param.name])])))
  const [bad, setBad] = useState<string[]>([])
  if (!params.length) return null
  const fmt = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 3 })
  const commit = (next: Record<string, string>) => {
    const out: Record<string, number> = {}, wrong: string[] = []
    for (const param of params) {
      const raw = (next[param.name] || "").replace(/[,\s]/g, "")
      if (!raw) continue
      const value = Number(raw)
      if (!Number.isFinite(value) || value < param.min || param.type === "int" && !Number.isInteger(value)) wrong.push(param.name); else out[param.name] = value
    }
    // a random range stays min <= max: moving one end past the other moves both
    for (const param of params) {
      const low = /^(.*)_min$/.exec(param.name), high = low && params.find(item => item.name === low[1] + "_max")
      if (high && out[param.name] !== undefined && out[param.name] > (out[high.name] ?? high.value)) { out[high.name] = out[param.name]; next = { ...next, [high.name]: String(out[param.name]) } }
    }
    setText(next); setBad(wrong); onChange(Object.keys(out).length ? out : undefined)
  }
  const box = (param: GodotParam) => <input id={`${prefix}-param-${param.name}`} data-testid={`action-param-${param.name}`} inputMode={param.type === "int" ? "numeric" : "decimal"} autoComplete="off"
    aria-label={th ? param.label : param.labelEn} placeholder={fmt(param.value)} value={text[param.name] ?? ""} onChange={event => setText({ ...text, [param.name]: event.target.value })} onBlur={() => commit(text)}
    className={`h-10 w-32 rounded-lg border bg-bg-base px-3 text-right text-[13px] tabular-nums outline-none focus:border-accent ${bad.includes(param.name) ? "border-red-400" : "border-accent/20"}`} />
  const rows: { key: string; label: string; hint?: string; boxes: GodotParam[]; unit: string }[] = [], done = new Set<string>()
  for (const param of params) {
    if (done.has(param.name)) continue
    const low = /^(.*)_min$/.exec(param.name), high = low && params.find(item => item.name === low[1] + "_max")
    if (high) { done.add(high.name); rows.push({ key: param.name, label: th ? "จำนวนแบบสุ่ม" : "Random amount", hint: th ? "สุ่มทุกครั้งระหว่างสองค่านี้" : "A new random amount between these two every time", boxes: [param, high], unit: th ? high.unit : high.unitEn }) }
    else rows.push({ key: param.name, label: th ? param.label : param.labelEn, boxes: [param], unit: th ? param.unit : param.unitEn })
  }
  return <div data-testid="godot-action-values" className="rounded-lg border border-accent/15 bg-bg-base px-3 py-2">
    <p className="py-1 text-[11px] text-text-muted">{th ? "ค่าของ Action นี้ (เว้นว่าง = ใช้ค่าปกติของเกม)" : "This Action's values (leave empty for the game's usual value)"}</p>
    <div className="divide-y divide-accent/10">{rows.map(row => <div key={row.key} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <label htmlFor={`${prefix}-param-${row.boxes[0].name}`} className="min-w-0 text-[13px]">{row.label}{row.hint && <span className="block text-[11px] text-text-muted">{row.hint}</span>}</label>
      <span className="inline-flex items-center gap-2">{row.boxes.map((param, index) => <span key={param.name} className="inline-flex items-center gap-2">{index > 0 && <span className="text-text-muted">–</span>}{box(param)}</span>)}<span className="w-12 text-[12px] text-text-muted">{row.unit}</span></span>
    </div>)}</div>
    {bad.length > 0 && <p role="alert" className="pb-1 text-[12px] text-red-400">{th ? "ใส่ตัวเลขตั้งแต่ค่าต่ำสุดขึ้นไป (จำนวนลูกเป็นจำนวนเต็ม)" : "Use numbers from the minimum up (whole numbers for balls)"}</p>}
  </div>
}
