import React, { useEffect, useRef } from 'react'
import { Tv, Keyboard, UserRound } from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import { isTauriRuntime, openYoutubeLogin } from '../lib/tauriBridge'
import { animateTo } from '../lib/motion'

const MODES = [
  { id: 'booth', label: 'Stage' },
  { id: 'controller', label: 'Remote' },
  { id: 'stage', label: 'TV' },
]

export default function TopBar() {
  const { screenMode, setScreenMode, isProjecting, toggleProjector, setShowShortcuts } =
    useDeckStore()
  const pillThumbRef = useRef(null)
  const activeIdx = Math.max(
    0,
    MODES.findIndex((m) => m.id === screenMode)
  )
  const isDesktop = isTauriRuntime()

  useEffect(() => {
    animateTo(pillThumbRef.current, {
      xPercent: activeIdx * 100,
      duration: 0.36,
      ease: 'power3.out',
    })
  }, [activeIdx])

  return (
    <header className="w-full px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
      {/* Sculptural lowercase wordmark */}
      <div className="flex items-center gap-2">
        <h1
          translate="no"
          className="font-display text-xl sm:text-2xl font-bold tracking-[-0.04em] text-ink leading-none select-none"
        >
          ytka
        </h1>
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full bg-coral translate-y-[2px]"
        />
      </div>

      {/* Quiet centered view-mode pill with GSAP thumb */}
      <nav
        aria-label="Screen view"
        className="relative grid grid-cols-3 p-1 rounded-full bg-card hairline w-[184px] sm:w-[232px]"
      >
        <div
          ref={pillThumbRef}
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-elevated hairline-strong pointer-events-none"
        />
        {MODES.map((m) => {
          const active = screenMode === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setScreenMode(m.id)}
              aria-pressed={active}
              className={`relative z-10 h-8 rounded-full text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
                active ? 'text-ink' : 'text-muted hover:text-ink/80'
              }`}
            >
              {m.label}
            </button>
          )
        })}
      </nav>

      {/* Right actions: YouTube Account (Tauri) + quiet shortcuts + Project to TV */}
      <div className="flex items-center gap-2">
        {isDesktop && (
          <button
            type="button"
            onClick={() => openYoutubeLogin()}
            aria-label="Sign in to YouTube account"
            title="Sign in to YouTube (shared across both decks for Premium / ad-free)"
            className="soft-btn soft-hover inline-flex items-center gap-1.5 px-3 sm:px-3.5 h-10 rounded-full bg-card hairline text-xs font-medium text-muted hover:text-ink"
          >
            <UserRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">YouTube</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowShortcuts(true)}
          aria-label="Keyboard shortcuts"
          title="Shortcuts (?)"
          className="soft-btn soft-hover hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full hairline text-muted hover:text-ink"
        >
          <Keyboard className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleProjector}
          aria-pressed={isProjecting}
          aria-label={isProjecting ? 'Stop projecting to TV' : 'Project to TV'}
          className={`soft-btn inline-flex items-center gap-2 px-4 h-10 rounded-full text-xs font-medium ${
            isProjecting
              ? 'bg-coral text-coral-ink font-semibold'
              : 'bg-card hairline-strong text-ink soft-hover'
          }`}
        >
          <Tv className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{isProjecting ? 'TV Live' : 'Cast to TV'}</span>
        </button>
      </div>
    </header>
  )
}
