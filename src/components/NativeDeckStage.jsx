import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, SlidersHorizontal, Sparkles } from 'lucide-react'
import {
  loadNativeDecks,
  syncDeckBounds,
  syncDeckAudio,
  setDecksPlaying,
  setDecksSpeed,
  seekNativeDecks,
  snapDeckBOffset,
  destroyNativeDecks,
  pollNativeDecks,
} from '../lib/tauriBridge'

/**
 * NativeDeckStage
 *
 * Renders and synchronizes two real YouTube watch pages (`https://www.youtube.com/watch?v=...`)
 * inside Tauri v2 native child webviews (`ytka-a-<window>` & `ytka-b-<window>`).
 *
 * Why native child webviews instead of YouTube iframes inside Tauri Desktop:
 *  - Eliminates YouTube Error 153 (`tauri://localhost` strips Referer on embed iframes).
 *  - Eliminates Error 150 (works even on music labels that disable iframe embedding).
 *  - Shares a persistent browser profile (`youtube-profile`) with the YouTube Account
 *    sign-in window so signing into YouTube / YouTube Premium once applies to both decks.
 */
export default function NativeDeckStage({
  windowLabel = 'main',
  videoAId,
  videoBId = null,
  isPlaying,
  volume,
  isMuted,
  crossfade,
  syncOffsetMs,
  playbackSpeed,
  videoFeed,
  seekSignal,
  silentAudio = false,
  hiddenByOverlay = false,
  onTimeUpdate,
  onEnded,
  onPlayingChange,
  onFallbackToDemo,
}) {
  const containerRef = useRef(null)
  const [readyA, setReadyA] = useState(false)
  const [isAd, setIsAd] = useState(false)
  const [loadError, setLoadError] = useState(null)

  const latestTimeRef = useRef(0)
  const syncOffsetRef = useRef(syncOffsetMs)
  const isPlayingRef = useRef(isPlaying)
  const prevVolBRef = useRef(0)
  const endedRef = useRef(false)
  const lastControlAtRef = useRef(0)
  const offsetInitRef = useRef(false)
  const playInitRef = useRef(false)

  syncOffsetRef.current = syncOffsetMs
  isPlayingRef.current = isPlaying

  const computeGains = useCallback(() => {
    const master = silentAudio || isMuted ? 0 : Math.max(0, Math.min(1, volume / 100))
    const volA = videoBId ? master * ((100 - crossfade) / 100) : master
    const volB = videoBId ? master * (crossfade / 100) : 0
    return { volA, volB }
  }, [silentAudio, isMuted, volume, crossfade, videoBId])

  const pushBounds = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const visible = !hiddenByOverlay && rect.width >= 40 && rect.height >= 40
    syncDeckBounds({
      windowLabel,
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      visible,
      videoFeed,
      hasDeckB: Boolean(videoBId),
    })
  }, [windowLabel, hiddenByOverlay, videoFeed, videoBId])

  // Load or navigate native YouTube deck webviews when track videos change
  useEffect(() => {
    if (!videoAId) return
    let cancelled = false
    setReadyA(false)
    setIsAd(false)
    setLoadError(null)
    endedRef.current = false
    latestTimeRef.current = 0
    lastControlAtRef.current = Date.now()

    const { volA, volB } = computeGains()
    prevVolBRef.current = volB

    loadNativeDecks({
      windowLabel,
      videoAId,
      videoBId: videoBId || null,
      volA,
      volB,
      autoPlay: isPlayingRef.current,
    })
      .then(() => {
        if (cancelled) return
        pushBounds()
        // Re-sync after GSAP stage entrance transform settles
        setTimeout(() => !cancelled && pushBounds(), 160)
        setTimeout(() => !cancelled && pushBounds(), 520)
        setTimeout(() => !cancelled && pushBounds(), 860)
      })
      .catch((err) => {
        if (cancelled) return
        setLoadError(typeof err === 'string' ? err : err?.message || 'Failed to load YouTube deck')
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowLabel, videoAId, videoBId])

  // Keep native child webviews flush with container bounds & hide cleanly behind modals
  useEffect(() => {
    pushBounds()
    const el = containerRef.current
    if (!el) return

    const ro = new ResizeObserver(() => pushBounds())
    ro.observe(el)
    window.addEventListener('resize', pushBounds, { passive: true })
    window.addEventListener('scroll', pushBounds, { passive: true })

    return () => {
      ro.disconnect()
      window.removeEventListener('resize', pushBounds)
      window.removeEventListener('scroll', pushBounds)
    }
  }, [pushBounds])

  // Destroy child webviews when unmounting (e.g. switching to Remote / Demo mode)
  useEffect(() => {
    return () => {
      destroyNativeDecks(windowLabel)
    }
  }, [windowLabel])

  // Real-time audio gain / Karaoke <-> Vocal crossfade sync
  useEffect(() => {
    const { volA, volB } = computeGains()
    syncDeckAudio(windowLabel, volA, volB)

    // Instant snap when flipping from Karaoke -> Vocal so original vocal is frame-locked
    if (prevVolBRef.current <= 0.001 && volB > 0.001 && videoBId) {
      snapDeckBOffset(windowLabel, latestTimeRef.current, syncOffsetRef.current)
    }
    prevVolBRef.current = volB
  }, [windowLabel, computeGains, videoBId])

  // Play / Pause sync
  useEffect(() => {
    if (!playInitRef.current) {
      playInitRef.current = true
      return
    }
    lastControlAtRef.current = Date.now()
    setDecksPlaying(windowLabel, isPlaying)
  }, [windowLabel, isPlaying])

  // Playback speed sync
  useEffect(() => {
    setDecksSpeed(windowLabel, playbackSpeed)
  }, [windowLabel, playbackSpeed])

  // Explicit scrub / seek sync
  useEffect(() => {
    if (!seekSignal) return
    lastControlAtRef.current = Date.now()
    endedRef.current = false
    latestTimeRef.current = seekSignal.time
    seekNativeDecks(windowLabel, seekSignal.time, syncOffsetRef.current)
  }, [windowLabel, seekSignal])

  // Immediate Deck B snap when user nudges syncOffsetMs (+/-50ms, +/-100ms)
  useEffect(() => {
    if (!offsetInitRef.current) {
      offsetInitRef.current = true
      return
    }
    if (!videoBId) return
    snapDeckBOffset(windowLabel, latestTimeRef.current, syncOffsetMs)
  }, [windowLabel, syncOffsetMs, videoBId])

  // Heartbeat polling for timecode, drift correction, and track end
  useEffect(() => {
    let active = true
    let inFlight = false

    const tick = async () => {
      if (!active || inFlight) return
      inFlight = true
      try {
        const telemetry = await pollNativeDecks(windowLabel, syncOffsetRef.current)
        if (!active || !telemetry) return

        setReadyA(Boolean(telemetry.readyA))
        setIsAd(Boolean(telemetry.isAd))

        if (telemetry.readyA && !telemetry.isAd) {
          latestTimeRef.current = telemetry.currentTime || 0
          onTimeUpdate?.(telemetry.currentTime || 0, telemetry.duration || 0, telemetry.driftMs || 0)

          if (
            onPlayingChange &&
            Date.now() - lastControlAtRef.current > 1800 &&
            telemetry.isPlaying !== isPlayingRef.current
          ) {
            onPlayingChange(telemetry.isPlaying)
          }

          if (telemetry.ended && !endedRef.current) {
            endedRef.current = true
            onEnded?.()
          }
        }
      } finally {
        inFlight = false
      }
    }

    const timer = setInterval(tick, 450)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [windowLabel, onTimeUpdate, onEnded, onPlayingChange])

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#070706] overflow-hidden select-none flex items-center justify-center"
    >
      {loadError ? (
        <div className="px-6 text-center space-y-3 max-w-sm">
          <p className="text-sm font-medium text-ink">{loadError}</p>
          {onFallbackToDemo && (
            <button
              type="button"
              onClick={onFallbackToDemo}
              className="soft-btn soft-hover inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-card hairline-strong text-xs font-medium text-ink"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Use Demo Stage</span>
            </button>
          )}
        </div>
      ) : hiddenByOverlay ? (
        <div className="flex flex-col items-center gap-2 text-center px-6 text-muted">
          <SlidersHorizontal className="w-5 h-5 text-ink/50" aria-hidden="true" />
          <p className="text-xs text-muted">
            Video tucked behind overlay · audio keeps playing
          </p>
        </div>
      ) : !readyA ? (
        <div className="flex flex-col items-center gap-2.5 text-muted">
          <Loader2 className="w-5 h-5 animate-spin text-coral" aria-hidden="true" />
          <p className="text-xs tracking-wide">
            {isAd ? 'Skipping YouTube ad…' : 'Loading YouTube stage…'}
          </p>
        </div>
      ) : null}
    </div>
  )
}
