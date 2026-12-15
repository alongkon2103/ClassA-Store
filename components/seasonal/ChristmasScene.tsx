// Little Christmas scene (tree, snowman, gift boxes) drawn as inline SVG — no
// external images. Purely decorative: aria-hidden, pointer-events: none, and
// only visible under body.christmas-theme (see "2i. Scenes" in
// app/christmas-theme.css, which also sets where each variant sits).
//   variant="hero"   → homepage hero, bottom edge (desktop ≥1024px only)
//   variant="footer" → footer; small in the top padding on mobile, larger in
//                      the empty space under the newsletter column on desktop
// ChristmasCardOrnaments → a few baubles hanging on strings from the top edge
//                      of every other product card (see "2j. Card ornaments").
import { CHRISTMAS_THEME_ENABLED } from "@/lib/seasonal/christmas"

export function Tree() {
  return (
    <svg className="xmas-scene__tree" viewBox="0 0 70 96" focusable="false">
      <ellipse cx="35" cy="93" rx="26" ry="2.5" fill="rgba(0,0,0,.18)" />
      <rect x="30" y="79" width="10" height="11" rx="1.5" fill="#6b4423" />
      <path d="M35 40L66 80H4Z" fill="#165B33" />
      <path d="M35 40L66 80H35Z" fill="#114a29" />
      <path d="M35 24L58 56H12Z" fill="#1b6b3d" />
      <path d="M35 24L58 56H35Z" fill="#165B33" />
      <path d="M35 11L50 34H20Z" fill="#1f7a45" />
      <path d="M35 11L50 34H35Z" fill="#1b6b3d" />
      <path d="M22 32Q35 37 48 30M16 53Q35 60 55 50M10 76Q35 84 61 73" fill="none" stroke="#D4AF37" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="30" cy="22" r="1.8" fill="#E74C3C" />
      <circle cx="41" cy="28" r="2" fill="#F3D77A" />
      <circle cx="22" cy="45" r="2.3" fill="#E74C3C" />
      <circle cx="46" cy="44" r="2.2" fill="#9be7ff" />
      <circle cx="29" cy="62" r="2.3" fill="#9be7ff" />
      <circle cx="16" cy="70" r="2.5" fill="#F3D77A" />
      <circle cx="40" cy="69" r="2.5" fill="#E74C3C" />
      <circle cx="55" cy="66" r="2.4" fill="#F8FAFC" />
      <path className="xmas-scene__star" d="M35 1l2.1 4.6 5 .5-3.8 3.4 1.1 5-4.4-2.6-4.4 2.6 1.1-5-3.8-3.4 5-.5z" fill="#D4AF37" stroke="#F3D77A" strokeWidth=".6" />
    </svg>
  )
}

export function Snowman() {
  return (
    <svg className="xmas-scene__snowman" viewBox="0 0 64 92" focusable="false">
      <ellipse cx="32" cy="90" rx="18" ry="2" fill="rgba(0,0,0,.18)" />
      <path d="M19 48L7 40M10 42L6 45M45 48L57 39M54 41L58 44" stroke="#7c4a1e" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="74" r="16.5" fill="#F8FAFC" stroke="#cfd9e3" strokeWidth="1.2" />
      <path d="M44 63a16.5 16.5 0 0 1-5 26" fill="none" stroke="#dbe4ee" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="50" r="13.5" fill="#F8FAFC" stroke="#cfd9e3" strokeWidth="1.2" />
      <circle cx="32" cy="47" r="1.6" fill="#1f2937" />
      <circle cx="32" cy="53" r="1.6" fill="#1f2937" />
      <circle cx="32" cy="70" r="1.7" fill="#1f2937" />
      <circle cx="32" cy="26" r="11" fill="#F8FAFC" stroke="#cfd9e3" strokeWidth="1.2" />
      <rect x="21" y="35" width="22" height="5" rx="2.5" fill="#C0392B" />
      <rect x="34" y="37" width="5" height="12" rx="2" fill="#A93226" transform="rotate(-8 36 43)" />
      <path d="M35 44.5h4.5M35.2 47h4.5" stroke="#D4AF37" strokeWidth=".9" transform="rotate(-8 36 43)" />
      <circle cx="28.5" cy="24" r="1.3" fill="#1f2937" />
      <circle cx="35.5" cy="24" r="1.3" fill="#1f2937" />
      <path d="M32 27l9 2-9 1z" fill="#F39C12" />
      <path d="M28 31.2h0M30.5 32.4h0M33.5 32.4h0M36 31.2h0" stroke="#1f2937" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="24" y="2" width="16" height="12" rx="1.5" fill="#1f2937" />
      <rect x="24" y="10" width="16" height="3" fill="#C0392B" />
      <rect x="19" y="13" width="26" height="3.5" rx="1.75" fill="#111827" />
    </svg>
  )
}

export function Gift({ box, ribbon, className }: { box: string; ribbon: string; className: string }) {
  return (
    <svg className={`xmas-scene__gift ${className}`} viewBox="0 0 40 36" focusable="false">
      <rect x="3" y="14" width="34" height="21" rx="2" fill={box} />
      <rect x="24" y="14" width="13" height="21" rx="2" fill="rgba(0,0,0,.16)" />
      <rect x="1" y="9" width="38" height="7" rx="1.5" fill={box} />
      <rect x="1" y="14" width="38" height="2" fill="rgba(0,0,0,.12)" />
      <rect x="17" y="9" width="6" height="26" fill={ribbon} />
      <path d="M20 9C14 1 6 4 10 9ZM20 9C26 1 34 4 30 9Z" fill={ribbon} stroke="rgba(0,0,0,.18)" strokeWidth=".8" />
    </svg>
  )
}

export default function ChristmasScene({ variant }: { variant: "hero" | "footer" }) {
  if (!CHRISTMAS_THEME_ENABLED) return null
  return (
    <div aria-hidden="true" className={`xmas-scene xmas-scene--${variant}`}>
      <Gift box="#165B33" ribbon="#F8FAFC" className="xmas-scene__gift--md" />
      <Tree />
      <Gift box="#C0392B" ribbon="#D4AF37" className="xmas-scene__gift--lg" />
      <Snowman />
      <Gift box="#D4AF37" ribbon="#C0392B" className="xmas-scene__gift--sm" />
    </div>
  )
}

// Baubles hanging from the card's top edge, emerging from under the snow cap.
// Every other card, three alternating arrangements; x/len/colour per bauble.
type Bauble = { x: number; len: number; color: string }
const BAUBLE_SETS: Bauble[][] = [
  [{ x: 47, len: 10, color: "#C0392B" }, { x: 56, len: 24, color: "#D4AF37" }, { x: 65, len: 6, color: "#1f7a45" }],
  [{ x: 51, len: 18, color: "#D4AF37" }, { x: 61, len: 6, color: "#C0392B" }],
  [{ x: 48, len: 6, color: "#F8FAFC" }, { x: 57, len: 20, color: "#C0392B" }, { x: 66, len: 10, color: "#D4AF37" }],
]

export function ChristmasCardOrnaments({ index }: { index?: number }) {
  if (!CHRISTMAS_THEME_ENABLED || index == null || index < 0 || index % 2 !== 0) return null
  const set = BAUBLE_SETS[(index / 2) % BAUBLE_SETS.length]
  return (
    <span aria-hidden="true" className="xmas-ornaments">
      {set.map(({ x, len, color }, i) => (
        <svg key={i} className="xmas-bauble" viewBox={`0 0 16 ${len + 17}`} style={{ left: `${x}%`, height: `${((len + 17) * 18) / 16}px`, animationDelay: `${i * 0.12}s` }} focusable="false">
          <path d={`M8 0V${len + 1}`} stroke="rgba(248,250,252,.75)" strokeWidth=".9" />
          <rect x="5.6" y={len} width="4.8" height="3.2" rx="1" fill="#b8a46a" />
          <circle cx="8" cy={len + 9} r="6.6" fill={color} stroke="rgba(0,0,0,.18)" strokeWidth=".6" />
          <path d={`M3.4 ${len + 9}h9.2`} stroke="rgba(255,255,255,.35)" strokeWidth="1.1" />
          <ellipse cx="5.6" cy={len + 6.6} rx="1.5" ry="2.2" fill="#fff" opacity=".55" />
        </svg>
      ))}
    </span>
  )
}

// Product page gallery: a snowman + gift standing on the top edge of the main
// image (right side, clear of the discount/video badges) and a thin garland.
export function ChristmasGalleryDecor() {
  if (!CHRISTMAS_THEME_ENABLED) return null
  return (
    <>
      <span aria-hidden="true" className="xmas-gallery-garland" />
      <span aria-hidden="true" className="xmas-gallery-perch">
        <Gift box="#165B33" ribbon="#F8FAFC" className="xmas-gallery-perch__gift" />
        <Snowman />
      </span>
    </>
  )
}
