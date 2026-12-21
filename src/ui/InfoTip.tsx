import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { it } from '../i18n/it'

interface InfoTipProps {
  label: string
  description: string
  inlineText?: string
  embedded?: boolean
}

export function InfoTip({ label, description, inlineText, embedded = false }: InfoTipProps) {
  const id = useId()
  const containerRef = useRef<HTMLSpanElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const termRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLSpanElement>(null)
  const hovering = useRef(false)
  const focused = useRef(false)
  const pinned = useRef(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)

  function show() {
    window.clearTimeout(closeTimer.current)
    if (inlineText !== undefined) setPortalTarget(termRef.current?.closest('dialog') ?? document.body)
    setOpen(true)
  }

  function scheduleClose() {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => {
      if (!hovering.current && !focused.current && !pinned.current) {
        setOpen(false)
      }
    }, 150)
  }

  function dismiss() {
    window.clearTimeout(closeTimer.current)
    pinned.current = false
    setOpen(false)
  }

  function focus() {
    focused.current = true
    show()
  }

  function blur() {
    focused.current = false
    pinned.current = false
    scheduleClose()
  }

  function toggle() {
    if (pinned.current) {
      dismiss()
    } else {
      pinned.current = true
      show()
    }
  }

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  useEffect(() => {
    if (!open) return

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target) && !tipRef.current?.contains(event.target)) {
        pinned.current = false
        setOpen(false)
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        pinned.current = false
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) return

    function placeTooltip() {
      const button = termRef.current ?? buttonRef.current
      const tip = tipRef.current
      if (!button || !tip) return

      const anchor = button.getBoundingClientRect()
      const { width, height } = tip.getBoundingClientRect()
      const margin = 8
      const gap = 6
      const centered = anchor.left + (anchor.width - width) / 2
      const viewport = document.documentElement
      const left = Math.max(margin, Math.min(centered, viewport.clientWidth - width - margin))
      const below = anchor.bottom + gap
      const top = below + height <= viewport.clientHeight - margin
        ? below
        : Math.max(margin, anchor.top - height - gap)

      tip.style.left = `${left}px`
      tip.style.top = `${top}px`
    }

    placeTooltip()
    window.addEventListener('resize', placeTooltip)
    window.addEventListener('scroll', placeTooltip, true)
    return () => {
      window.removeEventListener('resize', placeTooltip)
      window.removeEventListener('scroll', placeTooltip, true)
    }
  }, [open, description, inlineText])

  const tooltip = <span ref={tipRef} id={id} role="tooltip" className="info-bubble" hidden={!open}>{description}</span>

  return (
    <span
      className={inlineText === undefined ? 'info-tip' : 'info-tip glossary-tip'}
      ref={containerRef}
      onPointerEnter={event => {
        if (event.pointerType === 'mouse') {
          hovering.current = true
          show()
        }
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse') {
          hovering.current = false
          scheduleClose()
        }
      }}
    >
      {inlineText === undefined ? <button
        ref={buttonRef}
        type="button"
        className="info-trigger"
        aria-label={`${it.neuron.helpLabel} ${label}`}
        aria-describedby={id}
        onFocus={focus}
        onBlur={blur}
        onClick={toggle}
      >
        i
      </button> : <span
        ref={termRef}
        className="glossary-term"
        role={embedded ? undefined : 'term'}
        tabIndex={embedded ? undefined : 0}
        aria-description={description}
        aria-describedby={open ? id : undefined}
        onFocus={embedded ? undefined : focus}
        onBlur={embedded ? undefined : blur}
        onClick={embedded ? undefined : toggle}
        onKeyDown={event => {
          if (!embedded && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            toggle()
          }
        }}
      >{inlineText}</span>}
      {inlineText === undefined ? tooltip : open && portalTarget && createPortal(tooltip, portalTarget)}
    </span>
  )
}
