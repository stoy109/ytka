import React, { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import { animateFromTo } from '../lib/motion'

const SHORTCUTS = [
  { key: 'Space', desc: 'Play or pause both videos' },
  { key: 'V', desc: 'Switch Karaoke ↔ Original Vocal' },
  { key: 'G', desc: 'Toggle soft Vocal Guide mix' },
  { key: '[ / ]', desc: 'Nudge Original video sync ±50ms' },
  { key: '← / →', desc: 'Seek −5s / +5s' },
  { key: 'P', desc: 'Cast to TV / Remote mode' },
  { key: '/', desc: 'Search songs' },
  { key: 'M', desc: 'Mute audio' },
]

export default function ShortcutsModal() {
  const { showShortcuts, setShowShortcuts } = useDeckStore()
  const cardRef = useRef(null)

  useEffect(() => {
    if (showShortcuts && cardRef.current) {
      animateFromTo(
        cardRef.current,
        { opacity: 0, y: 12, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: 'power3.out' }
      )
    }
  }, [showShortcuts])

  if (!showShortcuts) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      className="fixed inset-0 z-50 bg-canvas/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setShowShortcuts(false)}
    >
      <div
        ref={cardRef}
        className="w-full max-w-sm max-h-[90vh] overflow-y-auto overscroll-contain rounded-[24px] bg-card hairline-strong p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="shortcuts-title" className="font-display text-lg font-semibold text-ink">
            Shortcuts
          </h2>
          <button
            type="button"
            onClick={() => setShowShortcuts(false)}
            aria-label="Close shortcuts"
            className="soft-btn soft-hover inline-flex items-center justify-center w-9 h-9 rounded-full hairline text-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="divide-y divide-ink/8">
          {SHORTCUTS.map((s) => (
            <li key={s.key} className="py-2.5 flex items-center justify-between gap-4 text-sm">
              <span className="text-muted">{s.desc}</span>
              <kbd className="shrink-0 font-mono text-xs text-ink bg-canvas hairline px-2.5 py-1 rounded-lg">
                {s.key}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
