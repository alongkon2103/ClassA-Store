'use client'

import { useEffect, useState } from 'react'

/** Show the collection first, then guide an arriving shopper to their membership. */
export function useMembershipArrival() {
  const [highlighted, setHighlighted] = useState(false)

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('view') !== 'membership') return
    const consumeRequest = () => {
      const current = new URL(window.location.href)
      current.searchParams.delete('view')
      window.history.replaceState(window.history.state, '', current)
    }

    let frame = 0
    let pause = 0
    let highlightTimer = 0
    let cancelled = false
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'resize'] as const

    const stopListening = () => events.forEach(event => window.removeEventListener(event, cancel))
    function cancel(event?: Event) {
      cancelled = true
      if (event) consumeRequest()
      window.cancelAnimationFrame(frame)
      window.clearTimeout(pause)
      stopListening()
    }
    const arrive = (card: HTMLElement) => {
      stopListening()
      setHighlighted(true)
      card.focus({ preventScroll: true })
      const destination = new URL(window.location.href)
      destination.hash = 'membership-plan'
      window.history.replaceState(window.history.state, '', destination)
      highlightTimer = window.setTimeout(() => setHighlighted(false), 3200)
    }
    const begin = () => {
      if (cancelled) return
      const card = document.getElementById('membership-plan')
      if (!card) return
      // Consume only when starting/cancelling, so Strict Mode's setup/cleanup replay is safe.
      consumeRequest()
      const offset = parseFloat(window.getComputedStyle(card).scrollMarginTop) || 104
      const from = window.scrollY
      const to = Math.max(0, Math.min(card.getBoundingClientRect().top + from - offset, document.documentElement.scrollHeight - window.innerHeight))
      let started: number | undefined
      const tick = (time: number) => {
        if (cancelled) return
        started ??= time
        const progress = Math.min(1, (time - started) / 1000)
        const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
        window.scrollTo({ top: from + (to - from) * eased, behavior: 'instant' })
        if (progress < 1) frame = window.requestAnimationFrame(tick)
        else arrive(card)
      }
      if (reducedMotion.matches) {
        window.scrollTo({ top: to, behavior: 'instant' })
        arrive(card)
      } else frame = window.requestAnimationFrame(tick)
    }

    events.forEach(event => window.addEventListener(event, cancel, { passive: true }))
    if (reducedMotion.matches) frame = window.requestAnimationFrame(begin)
    else {
      window.scrollTo({ top: 0, behavior: 'instant' })
      // Give the new page a visible hero beat before the guided scroll.
      pause = window.setTimeout(begin, 650)
    }
    return () => {
      cancel()
      window.clearTimeout(highlightTimer)
    }
  }, [])

  return highlighted
}
