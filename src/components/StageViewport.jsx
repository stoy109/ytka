import React, { useEffect, useRef } from 'react'
import { Play, Columns2, Link2 } from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import DualYoutubeStage from './DualYoutubeStage'
import NativeDeckStage from './NativeDeckStage'
import { formatTime } from '../data/catalog'
import { isTauriRuntime } from '../lib/tauriBridge'
import { animateFromTo, animateTo } from '../lib/motion'

function getActiveLyricIndex(lyrics, currentTime) {
  if (!lyrics || lyrics.length === 0) return -1
  let idx = 0
  for (let i = 0; i < lyrics.length; i += 1) {
    if (currentTime >= lyrics[i].t) idx = i
    else break
  }
  return idx
}

function MiniWave({ active, playing, color }) {
  return (
    <span className="inline-flex items-end gap-[2.5px] h-3" aria-hidden="true">
      {[0.55, 1, 0.7, 0.85].map((scale, i) => (
        <span
          key={i}
          className="w-[2px] rounded-full transition-all duration-300"
          style={{
            height: playing && active ? `${Math.round(scale * 100)}%` : '35%',
            backgroundColor: color,
            opacity: active ? 1 : 0.45,
          }}
        />
      ))}
    </span>
  )
}

export default function StageViewport() {
  const {
    currentTrack,
    currentTime,
    isPlaying,
    togglePlay,
    setPlaying,
    seekTo,
    seekSignal,
    playNext,
    updateLivePlayback,
    audioMode,
    crossfade,
    syncOffsetMs,
    playbackSpeed,
    volume,
    isMuted,
    isProjecting,
    videoFeed,
    setVideoFeed,
    useLiveEmbed,
    setUseLiveEmbed,
    openPairingModal,
    tuneOpen,
    pairingTarget,
    showShortcuts,
  } = useDeckStore()

  const stageRef = useRef(null)
  const glowRef = useRef(null)
  const activeLyricRef = useRef(null)
  const pipRef = useRef(null)

  const lyrics = currentTrack?.lyrics || []
  const activeIdx = getActiveLyricIndex(lyrics, currentTime)

  useEffect(() => {
    animateFromTo(
      stageRef.current,
      { opacity: 0, scale: 0.975, y: 12 },
      { opacity: 1, scale: 1, y: 0, duration: 0.72, ease: 'power3.out' }
    )
  }, [])

  useEffect(() => {
    const glowColor =
      audioMode === 'vocal'
        ? 'rgba(141, 176, 255, 0.17)'
        : audioMode === 'blend'
          ? 'rgba(232, 226, 216, 0.13)'
          : 'rgba(240, 100, 73, 0.18)'

    animateTo(glowRef.current, {
      '--stage-glow': glowColor,
      duration: 0.65,
      ease: 'power2.out',
    })

    if (pipRef.current) {
      animateTo(pipRef.current, {
        scale: audioMode === 'vocal' ? 1.03 : 1,
        duration: 0.42,
        ease: 'power3.out',
      })
    }
  }, [audioMode])

  useEffect(() => {
    animateFromTo(
      activeLyricRef.current,
      { opacity: 0.2, y: 16 },
      { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }
    )
  }, [activeIdx, currentTrack?.id])

  if (!currentTrack) {
    return (
      <div className="flex-1 rounded-[24px] bg-card hairline flex items-center justify-center text-muted text-sm">
        Pick a song to start singing.
      </div>
    )
  }

  const prevLine = activeIdx > 0 ? lyrics[activeIdx - 1] : null
  const currentLine = lyrics[activeIdx] || { t: 0, text: currentTrack.title }
  const nextLine = lyrics[activeIdx + 1]
  const nextTime = nextLine ? nextLine.t : currentTrack.durationSec
  const lineProgress = Math.max(
    0,
    Math.min(1, (currentTime - currentLine.t) / Math.max(1, nextTime - currentLine.t))
  )

  const hasDeckB = Boolean(currentTrack.deckB)
  const weightA = 100 - crossfade
  const weightB = crossfade
  const deckBTime = Math.max(0, currentTime + syncOffsetMs / 1000)
  const totalPct = currentTrack.durationSec
    ? Math.min(100, (currentTime / currentTrack.durationSec) * 100)
    : 0

  const renderOriginalVisual = (compact = false) => {
    const bars = Array.from({ length: compact ? 14 : 24 }, (_, i) => {
      const phase = deckBTime * 3.1 + i * 0.52
      const h = isPlaying ? 26 + Math.abs(Math.sin(phase) * Math.cos(phase * 0.42)) * 66 : 20
      return Math.round(h)
    })

    return (
      <div
        className="relative w-full h-full flex flex-col justify-between overflow-hidden select-none"
        style={{ background: currentTrack.coverTone || '#181615' }}
      >
        <div className="absolute inset-0 bg-canvas/55" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between px-3 py-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-ink/90 font-medium">
            <MiniWave active={weightB > 0} playing={isPlaying} color="var(--vocal-tint)" />
            <span>Original</span>
          </span>
          <span className="font-mono text-[10px] tabular text-ink/70">
            {formatTime(deckBTime)}
          </span>
        </div>

        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 gap-2">
          <div
            aria-hidden="true"
            className={`flex items-end justify-center gap-[3px] w-full max-w-[200px] ${
              compact ? 'h-8' : 'h-14'
            }`}
          >
            {bars.map((h, i) => (
              <span
                key={i}
                className="flex-1 rounded-full transition-colors duration-300"
                style={{
                  height: `${h}%`,
                  backgroundColor: weightB > 0 ? 'var(--ink)' : 'rgba(245,242,235,0.28)',
                }}
              />
            ))}
          </div>
          {!compact && (
            <p className="text-xs text-ink/75 truncate max-w-[32ch]">
              {currentTrack.deckB?.title}
            </p>
          )}
        </div>

        <div className="relative z-10 px-3 py-1.5 flex items-center justify-between text-[10px] text-ink/60">
          <span className="truncate">{currentTrack.deckB?.channel}</span>
          <span className="shrink-0 ml-2">{weightB > 0 ? 'Active' : 'Synced'}</span>
        </div>
      </div>
    )
  }

  return (
    <section
      ref={stageRef}
      aria-label="Karaoke stage"
      className="relative flex-1 min-h-[270px] sm:min-h-[340px] rounded-[24px] bg-card hairline overflow-hidden flex flex-col"
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="stage-film-wash absolute inset-0 pointer-events-none"
      />

      <div className="relative flex-1 min-h-0 flex flex-col">
        {useLiveEmbed ? (
          isTauriRuntime() ? (
            <NativeDeckStage
              windowLabel="main"
              videoAId={currentTrack.deckA.videoId}
              videoBId={currentTrack.deckB?.videoId || null}
              isPlaying={isPlaying}
              volume={volume}
              isMuted={isMuted}
              crossfade={crossfade}
              syncOffsetMs={syncOffsetMs}
              playbackSpeed={playbackSpeed}
              videoFeed={videoFeed}
              seekSignal={seekSignal}
              silentAudio={isProjecting}
              hiddenByOverlay={Boolean(tuneOpen || pairingTarget || showShortcuts)}
              onTimeUpdate={updateLivePlayback}
              onEnded={playNext}
              onPlayingChange={setPlaying}
              onFallbackToDemo={() => setUseLiveEmbed(false)}
            />
          ) : (
            <DualYoutubeStage
              videoAId={currentTrack.deckA.videoId}
              videoBId={currentTrack.deckB?.videoId || null}
              isPlaying={isPlaying}
              volume={volume}
              isMuted={isMuted}
              crossfade={crossfade}
              syncOffsetMs={syncOffsetMs}
              playbackSpeed={playbackSpeed}
              videoFeed={videoFeed}
              seekSignal={seekSignal}
              silentAudio={isProjecting}
              onTimeUpdate={updateLivePlayback}
              onEnded={playNext}
              onPlayingChange={setPlaying}
              onOpenPairModal={() => openPairingModal('current', currentTrack.id)}
              onFallbackToDemo={() => setUseLiveEmbed(false)}
            />
          )
        ) : videoFeed === 'split' && hasDeckB ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 sm:p-5 flex-1 min-h-0">
            <div className="relative rounded-2xl bg-canvas/70 hairline flex flex-col justify-between p-5 overflow-hidden">
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="inline-flex items-center gap-2 text-ink font-medium">
                  <MiniWave active={weightA > 0} playing={isPlaying} color="var(--accent)" />
                  Karaoke
                </span>
                <span className="font-mono tabular text-[11px]">{formatTime(currentTime)}</span>
              </div>
              <div ref={activeLyricRef} className="my-auto text-center px-2 space-y-2">
                <p className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-ink leading-snug">
                  {currentLine.text}
                </p>
                {nextLine && <p className="text-xs sm:text-sm text-muted">{nextLine.text}</p>}
              </div>
              <div className="text-[11px] text-muted flex justify-between">
                <span className="truncate">{currentTrack.deckA.channel}</span>
                <span>{weightA > 0 ? 'Audio On' : 'Muted'}</span>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden hairline">
              {renderOriginalVisual(false)}
            </div>
          </div>
        ) : videoFeed === 'original' && hasDeckB ? (
          <div className="flex-1 min-h-0">{renderOriginalVisual(false)}</div>
        ) : (
          <div className="relative flex-1 min-h-0 flex flex-col justify-between px-6 sm:px-12 pt-5 pb-12">
            <div className="relative z-10 flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-2 text-muted">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full transition-colors duration-300"
                  style={{
                    backgroundColor:
                      audioMode === 'vocal'
                        ? 'var(--vocal-tint)'
                        : audioMode === 'blend'
                          ? 'var(--ink)'
                          : 'var(--accent)',
                  }}
                />
                <span className="text-ink/90 font-medium">
                  {audioMode === 'karaoke'
                    ? 'Karaoke Instrumental'
                    : audioMode === 'vocal'
                      ? 'Original Vocal'
                      : `Vocal Guide · ${crossfade}%`}
                </span>
              </span>

              {hasDeckB ? (
                <button
                  type="button"
                  onClick={() => setVideoFeed(videoFeed === 'split' ? 'pip' : 'split')}
                  className="soft-btn soft-hover inline-flex items-center gap-1.5 px-3 h-8 rounded-full hairline text-xs text-muted hover:text-ink"
                >
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Side by Side</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openPairingModal('current', currentTrack.id)}
                  className="soft-btn soft-hover inline-flex items-center gap-1.5 px-3 h-8 rounded-full hairline text-xs text-muted hover:text-ink"
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pair Vocal Video</span>
                </button>
              )}
            </div>

            <div className="relative z-10 my-auto flex flex-col items-center text-center max-w-2xl mx-auto space-y-3 sm:pb-6">
              {prevLine && (
                <p className="text-sm sm:text-base text-muted/45 transition-opacity duration-500 line-clamp-1">
                  {prevLine.text}
                </p>
              )}

              <div ref={activeLyricRef} className="relative">
                <p className="font-display text-2xl sm:text-4xl xl:text-[42px] font-semibold tracking-[-0.025em] leading-[1.2]">
                  {currentLine.text.split(' ').map((word, idx, arr) => {
                    const threshold = idx / Math.max(1, arr.length)
                    const lit = lineProgress >= threshold
                    return (
                      <span
                        key={`${activeIdx}-${idx}`}
                        className={`inline-block mr-[0.26em] transition-colors duration-300 ${
                          lit ? 'text-ink' : 'text-ink/28'
                        }`}
                      >
                        {word}
                      </span>
                    )
                  })}
                </p>
              </div>

              {nextLine && (
                <p className="text-sm sm:text-lg text-muted/80 line-clamp-1">{nextLine.text}</p>
              )}
            </div>

            {videoFeed === 'pip' && hasDeckB && (
              <button
                ref={pipRef}
                type="button"
                onClick={() => setVideoFeed('split')}
                title="Click to view both videos side by side"
                className={`hidden sm:block absolute bottom-11 right-5 w-[26%] max-w-[210px] aspect-video rounded-2xl overflow-hidden z-20 text-left transition-colors duration-300 ${
                  audioMode === 'vocal'
                    ? 'ring-2 ring-ink/70'
                    : 'hairline-strong opacity-85 hover:opacity-100'
                }`}
              >
                {renderOriginalVisual(true)}
              </button>
            )}
          </div>
        )}

        {!isPlaying && !useLiveEmbed && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Resume playback"
            className="soft-btn absolute inset-0 z-30 bg-canvas/45 flex items-center justify-center"
          >
            <span className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-ink text-canvas">
              <Play className="w-6 h-6 fill-current ml-0.5" />
            </span>
          </button>
        )}
      </div>

      {/* Slim Edge Progress Bar */}
      <div className="relative z-20 px-5 sm:px-6 pb-3.5 pt-1 flex items-center gap-3 bg-card/90">
        <span className="font-mono text-[11px] tabular text-muted w-9 shrink-0">
          {formatTime(currentTime)}
        </span>
        <div className="relative flex-1 flex items-center h-5 group">
          <div className="w-full h-[3px] rounded-full bg-ink/15 overflow-hidden">
            <div
              className="h-full rounded-full transition-colors duration-300"
              style={{
                width: `${totalPct}%`,
                backgroundColor: audioMode === 'vocal' ? 'var(--vocal-tint)' : 'var(--accent)',
              }}
            />
          </div>
          <label htmlFor="ytka-stage-scrubber" className="sr-only">
            Seek playback position
          </label>
          <input
            id="ytka-stage-scrubber"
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
    </section>
  )
}
