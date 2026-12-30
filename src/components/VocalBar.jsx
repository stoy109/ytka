import React, { useEffect, useRef, useState } from 'react'
import {
  Play,
  Pause,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Link2,
  Shuffle,
  Repeat,
  Repeat1,
  Columns2,
  X,
} from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import { formatOffsetMs, formatTime } from '../data/catalog'
import { animateFromTo, animateTo } from '../lib/motion'

export default function VocalBar({ showScrubber = false }) {
  const {
    currentTrack,
    currentTime,
    seekTo,
    isPlaying,
    togglePlay,
    playNext,
    audioMode,
    setAudioMode,
    crossfade,
    setCrossfade,
    syncOffsetMs,
    nudgeSyncOffset,
    setSyncOffset,
    videoFeed,
    setVideoFeed,
    useLiveEmbed,
    setUseLiveEmbed,
    volume,
    setVolume,
    isMuted,
    toggleMute,
    playbackSpeed,
    setPlaybackSpeed,
    repeatMode,
    cycleRepeatMode,
    isShuffled,
    toggleShuffle,
    openPairingModal,
  } = useDeckStore()

  const [tuneOpen, setTuneOpen] = useState(false)
  const thumbRef = useRef(null)
  const titleRef = useRef(null)
  const popoverRef = useRef(null)

  const hasDeckB = Boolean(currentTrack?.deckB)
  const isVocal = audioMode === 'vocal'
  const isBlend = audioMode === 'blend'

  // Signature GSAP sliding vocal/karaoke pill animation
  useEffect(() => {
    animateTo(thumbRef.current, {
      xPercent: isVocal ? 100 : 0,
      backgroundColor: isVocal ? '#e8e2d8' : '#f06449',
      duration: 0.42,
      ease: 'power3.out',
    })
  }, [isVocal])

  // Silky track title entrance on song change
  useEffect(() => {
    animateFromTo(
      titleRef.current,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }
    )
  }, [currentTrack?.id])

  // Popover GSAP reveal
  useEffect(() => {
    if (tuneOpen && popoverRef.current) {
      animateFromTo(
        popoverRef.current,
        { opacity: 0, y: 10, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: 'power3.out' }
      )
    }
  }, [tuneOpen])

  if (!currentTrack) return null

  const totalPct = currentTrack.durationSec
    ? Math.min(100, (currentTime / currentTrack.durationSec) * 100)
    : 0

  return (
    <section aria-label="Playback and vocal controls" className="relative pt-3 sm:pt-4 shrink-0">
      {showScrubber && (
        <div className="pb-3 flex items-center gap-3">
          <span className="font-mono text-[11px] tabular text-muted w-9 shrink-0">
            {formatTime(currentTime)}
          </span>
          <div className="relative flex-1 flex items-center h-5">
            <div className="w-full h-[3px] rounded-full bg-ink/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-colors duration-300"
                style={{
                  width: `${totalPct}%`,
                  backgroundColor: isVocal ? 'var(--vocal-tint)' : 'var(--accent)',
                }}
              />
            </div>
            <label htmlFor="ytka-remote-scrubber" className="sr-only">
              Seek playback position
            </label>
            <input
              id="ytka-remote-scrubber"
              type="range"
              min={0}
              max={currentTrack.durationSec || 100}
              step={0.5}
              value={currentTime}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
          <span className="font-mono text-[11px] tabular text-muted w-9 text-right shrink-0">
            {formatTime(currentTrack.durationSec)}
          </span>
        </div>
      )}
      {/* Main Clean Control Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: Song Title & Artist */}
        <div ref={titleRef} className="min-w-0 flex-1 basis-[180px]">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-ink truncate">
              {currentTrack.title}
            </h2>
            {isBlend && (
              <span className="shrink-0 text-[11px] font-mono tabular px-2 py-0.5 rounded-full bg-elevated text-ink/85 hairline">
                Mix {crossfade}%
              </span>
            )}
          </div>
          <p className="text-sm text-muted truncate mt-0.5">
            {currentTrack.artist}
            {!hasDeckB && (
              <button
                type="button"
                onClick={() => openPairingModal('current', currentTrack.id)}
                className="ml-2 text-xs text-coral hover:underline"
              >
                + Pair vocal video
              </button>
            )}
          </p>
        </div>

        {/* Center: Iconic Sculptural Karaoke <-> Vocal Pill + Play/Next */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Play / Pause + Next */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="soft-btn inline-flex items-center justify-center w-12 h-12 rounded-full bg-ink text-canvas"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={playNext}
              aria-label="Next song"
              title="Next song"
              className="soft-btn soft-hover inline-flex items-center justify-center w-10 h-10 rounded-full hairline text-muted hover:text-ink"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* THE HERO CONTROL: 2-Video Karaoke <-> Original Vocal Toggle */}
          <div
            role="group"
            aria-label="Switch between Karaoke and Original Vocal"
            className="relative grid grid-cols-2 p-1 rounded-full bg-card hairline-strong w-[212px] sm:w-[232px]"
          >
            <div
              ref={thumbRef}
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)] rounded-full pointer-events-none"
              style={{ backgroundColor: '#f06449' }}
            />

            <button
              type="button"
              onClick={() => setAudioMode('karaoke')}
              aria-pressed={!isVocal}
              className={`relative z-10 h-10 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors duration-200 ${
                !isVocal ? 'text-coral-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <MicOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Karaoke</span>
            </button>

            <button
              type="button"
              onClick={() => setAudioMode('vocal')}
              aria-pressed={isVocal}
              className={`relative z-10 h-10 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors duration-200 ${
                isVocal ? 'text-vocal-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Vocal</span>
            </button>
          </div>
        </div>

        {/* Right: Volume + Progressive-Disclosure Tune Popover */}
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-2 px-3 h-10 rounded-full bg-card hairline">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="text-muted hover:text-ink transition-colors"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <label htmlFor="ytka-volume" className="sr-only">
              Volume
            </label>
            <input
              id="ytka-volume"
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="velvet-range w-16"
            />
          </div>

          <button
            type="button"
            onClick={() => setTuneOpen(!tuneOpen)}
            aria-expanded={tuneOpen}
            className={`soft-btn inline-flex items-center gap-2 px-4 h-10 rounded-full text-xs font-medium ${
              tuneOpen
                ? 'bg-ink text-canvas font-semibold'
                : 'bg-card hairline-strong text-ink soft-hover'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mix & Sync</span>
          </button>
        </div>
      </div>

      {/* Progressive-Disclosure Tune Popover (Bottom sheet on mobile, anchored popover on desktop) */}
      {tuneOpen && (
        <>
          <div
            className="fixed inset-0 z-30 bg-canvas/55 sm:bg-transparent"
            onClick={() => setTuneOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Dual-video mix and sync controls"
            className="fixed inset-x-3 bottom-3 max-h-[82vh] overflow-y-auto sm:inset-auto sm:absolute sm:right-0 sm:bottom-full sm:mb-3 sm:w-[360px] z-40 rounded-[22px] bg-card hairline-strong p-5 space-y-5 overscroll-contain"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-ink">Mix & Sync</h3>
              <button
                type="button"
                onClick={() => setTuneOpen(false)}
                aria-label="Close mix settings"
                className="soft-btn soft-hover inline-flex items-center justify-center w-8 h-8 rounded-full text-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Vocal Blend Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Vocal Guide Blend</span>
                <span className="font-mono tabular text-ink">
                  {crossfade === 0
                    ? '100% Karaoke'
                    : crossfade === 100
                      ? '100% Original'
                      : `${100 - crossfade}% Inst · ${crossfade}% Vocal`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={crossfade}
                disabled={!hasDeckB}
                onChange={(e) => setCrossfade(Number(e.target.value))}
                aria-label="Vocal guide blend"
                className="velvet-range w-full disabled:opacity-40"
              />
            </div>

            {/* Sync Offset Nudge */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Original Sync Offset</span>
                <button
                  type="button"
                  disabled={!hasDeckB}
                  onClick={() => setSyncOffset(0)}
                  className="font-mono tabular text-ink hover:text-coral transition-colors disabled:opacity-40"
                >
                  {formatOffsetMs(syncOffsetMs)}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[-100, -50, 50, 100].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    disabled={!hasDeckB}
                    onClick={() => nudgeSyncOffset(delta)}
                    className="soft-btn soft-hover h-9 rounded-xl bg-canvas hairline font-mono text-xs tabular text-ink disabled:opacity-40"
                  >
                    {delta > 0 ? `+${delta}ms` : `${delta}ms`}
                  </button>
                ))}
              </div>
            </div>

            {/* Display Mode (clear, self-explanatory labels) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Display</span>
                <span className="text-[11px] text-muted/75">
                  {videoFeed === 'karaoke'
                    ? 'Audio only in background'
                    : videoFeed === 'pip'
                      ? 'Karaoke + corner preview'
                      : videoFeed === 'split'
                        ? 'Both videos together'
                        : 'Music video fullscreen'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'karaoke', label: 'Karaoke Only' },
                  { id: 'pip', label: 'Mini MV' },
                  { id: 'split', label: 'Side by Side' },
                  { id: 'original', label: 'Original MV' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!hasDeckB && opt.id !== 'karaoke'}
                    onClick={() => setVideoFeed(opt.id)}
                    aria-pressed={videoFeed === opt.id}
                    className={`soft-btn h-9 rounded-xl text-xs font-medium disabled:opacity-35 ${
                      videoFeed === opt.id
                        ? 'bg-ink text-canvas font-semibold'
                        : 'bg-canvas hairline text-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Secondary Utilities: Speed, Shuffle, Repeat, Pair, Live Embed */}
            <div className="pt-3 border-t border-ink/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-pressed={isShuffled}
                  title="Shuffle queue"
                  className={`soft-btn inline-flex items-center justify-center w-9 h-9 rounded-full hairline ${
                    isShuffled ? 'bg-coral text-coral-ink border-transparent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeatMode}
                  title={`Repeat: ${repeatMode}`}
                  className={`soft-btn inline-flex items-center justify-center w-9 h-9 rounded-full hairline ${
                    repeatMode !== 'off'
                      ? 'bg-coral text-coral-ink border-transparent'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-3.5 h-3.5" />
                  ) : (
                    <Repeat className="w-3.5 h-3.5" />
                  )}
                </button>
                <select
                  aria-label="Playback speed"
                  value={playbackSpeed}
                  onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                  className="h-9 px-2.5 rounded-full bg-canvas hairline font-mono text-xs tabular text-ink cursor-pointer"
                >
                  {[0.75, 0.9, 1.0, 1.1, 1.25].map((s) => (
                    <option key={s} value={s}>
                      {s}x
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUseLiveEmbed(!useLiveEmbed)}
                  className={`soft-btn px-3 h-9 rounded-full text-xs font-medium hairline ${
                    useLiveEmbed ? 'bg-ink text-canvas font-semibold' : 'text-muted hover:text-ink'
                  }`}
                >
                  {useLiveEmbed ? 'YT Live' : 'Demo'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTuneOpen(false)
                    openPairingModal('current', currentTrack.id)
                  }}
                  className="soft-btn soft-hover inline-flex items-center gap-1.5 px-3 h-9 rounded-full bg-elevated hairline-strong text-xs font-medium text-ink"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{hasDeckB ? 'Swap Vocal' : 'Pair Vocal'}</span>
                </button>
              </div>
            </div>

            {hasDeckB && (
              <div className="flex items-center gap-2 text-[11px] text-muted pt-1">
                <Columns2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Paired: {currentTrack.deckB.title}</span>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
