import React, { useEffect, useRef } from 'react'
import TopBar from './components/TopBar'
import StageViewport from './components/StageViewport'
import VocalBar from './components/VocalBar'
import LibraryPanel from './components/LibraryPanel'
import PairTrackModal from './components/PairTrackModal'
import StageOutputView from './components/StageOutputView'
import ShortcutsModal from './components/ShortcutsModal'
import useDeckStore from './store/useDeckStore'
import {
  isStageWindow,
  isTauriRuntime,
  listenTauriEvent,
  requestStageSync,
} from './lib/tauriBridge'

export default function App() {
  const searchInputRef = useRef(null)
  const dedicatedStageWindow = isStageWindow()

  const {
    screenMode,
    initPersistence,
    hydrateFromStageSync,
    broadcastToStage,
    playNext,
    updateLivePlayback,
    handleStageWindowClosed,
    tickPlayback,
    togglePlay,
    flipVocalInstant,
    setAudioMode,
    audioMode,
    nudgeSyncOffset,
    seekBy,
    toggleProjector,
    toggleMute,
    setShowShortcuts,
    setTuneOpen,
    closePairingModal,
  } = useDeckStore()

  // Hydrate saved Karaoke+Original pairs & offsets from Tauri storage
  useEffect(() => {
    if (!dedicatedStageWindow) {
      initPersistence()
    }
  }, [dedicatedStageWindow, initPersistence])

  // Real Tauri v2 Multi-Window Event Sync + Handshake
  useEffect(() => {
    if (!isTauriRuntime()) return
    const unsubs = []

    if (dedicatedStageWindow) {
      listenTauriEvent('ytka:deck-sync', (snapshot) => {
        hydrateFromStageSync(snapshot)
      }).then((fn) => {
        unsubs.push(fn)
        requestStageSync()
      })
    } else {
      listenTauriEvent('ytka:stage-ready', () => {
        broadcastToStage()
      }).then((fn) => unsubs.push(fn))

      listenTauriEvent('ytka:track-ended', () => {
        playNext()
      }).then((fn) => unsubs.push(fn))

      listenTauriEvent('ytka:time-sync', (data) => {
        if (data) {
          updateLivePlayback(data.currentTime || 0, data.duration || 0, data.driftMs || 0)
        }
      }).then((fn) => unsubs.push(fn))

      listenTauriEvent('ytka:stage-closed', () => {
        handleStageWindowClosed()
      }).then((fn) => unsubs.push(fn))
    }

    return () => {
      unsubs.forEach((fn) => fn())
    }
  }, [
    dedicatedStageWindow,
    hydrateFromStageSync,
    broadcastToStage,
    playNext,
    updateLivePlayback,
    handleStageWindowClosed,
  ])

  // Demo playback clock (only advances when not in live YT.Player mode)
  useEffect(() => {
    const timer = setInterval(() => {
      tickPlayback(0.1)
    }, 100)
    return () => clearInterval(timer)
  }, [tickPlayback])

  // Global keyboard shortcuts (controller window only)
  useEffect(() => {
    if (dedicatedStageWindow) return
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase()
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select'

      if (e.key === 'Escape') {
        closePairingModal()
        setShowShortcuts(false)
        setTuneOpen(false)
        return
      }
      if (isTyping) return

      if (e.code === 'Space') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault()
        flipVocalInstant()
      } else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault()
        setAudioMode(audioMode === 'blend' ? 'karaoke' : 'blend')
      } else if (e.key === '[') {
        e.preventDefault()
        nudgeSyncOffset(-50)
      } else if (e.key === ']') {
        e.preventDefault()
        nudgeSyncOffset(50)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        seekBy(-5)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        seekBy(5)
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault()
        toggleProjector()
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault()
        toggleMute()
      } else if (e.key === '/') {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if (e.key === '?') {
        e.preventDefault()
        setShowShortcuts(true)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    dedicatedStageWindow,
    togglePlay,
    flipVocalInstant,
    setAudioMode,
    audioMode,
    nudgeSyncOffset,
    seekBy,
    toggleProjector,
    toggleMute,
    setShowShortcuts,
    setTuneOpen,
    closePairingModal,
  ])

  if (dedicatedStageWindow || screenMode === 'stage') {
    return <StageOutputView />
  }

  return (
    <div className="min-h-screen lg:h-screen w-full bg-canvas text-ink flex flex-col lg:overflow-hidden">
      <a
        href="#ytka-stage"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-ink focus:text-canvas focus:rounded-full focus:text-xs"
      >
        Skip to karaoke stage
      </a>
      <div className="sr-only" aria-live="polite">
        Active audio:{' '}
        {audioMode === 'karaoke'
          ? 'Karaoke Instrumental'
          : audioMode === 'vocal'
            ? 'Original Vocal'
            : 'Vocal Guide Mix'}
      </div>

      <TopBar />

      {screenMode === 'controller' ? (
        <main
          id="ytka-stage"
          className="flex-1 min-h-0 px-5 sm:px-8 pb-6 pt-2 flex flex-col gap-4 max-w-[1600px] w-full mx-auto"
        >
          <LibraryPanel searchInputRef={searchInputRef} splitMode />
          <div className="pt-2 border-t border-ink/8">
            <VocalBar showScrubber />
          </div>
        </main>
      ) : (
        <main
          id="ytka-stage"
          className="flex-1 min-h-0 px-5 sm:px-8 pb-6 sm:pb-8 pt-1 grid grid-cols-1 lg:grid-cols-12 gap-7 max-w-[1600px] w-full mx-auto"
        >
          <div className="lg:col-span-8 flex flex-col min-h-0">
            <StageViewport />
            <VocalBar />
          </div>

          <div className="lg:col-span-4 flex flex-col min-h-0">
            <LibraryPanel searchInputRef={searchInputRef} />
          </div>
        </main>
      )}

      <PairTrackModal />
      <ShortcutsModal />
    </div>
  )
}
