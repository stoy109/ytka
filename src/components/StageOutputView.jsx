import React, { useEffect, useRef } from 'react'
import { ArrowLeft, Mic, MicOff, Play, Pause } from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import DualYoutubeStage from './DualYoutubeStage'
import NativeDeckStage from './NativeDeckStage'
import { formatTime } from '../data/catalog'
import {
  isStageWindow,
  isTauriRuntime,
  syncTimeToController,
  notifyTrackEnded,
} from '../lib/tauriBridge'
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

export default function StageOutputView() {
  const {
    currentTrack,
    queue,
    currentTime,
    audioMode,
    crossfade,
    syncOffsetMs,
    playbackSpeed,
    volume,
    isMuted,
    videoFeed,
    useLiveEmbed,
    seekSignal,
    setAudioMode,
    setScreenMode,
    isPlaying,
    togglePlay,
    updateLivePlayback,
    playNext,
  } = useDeckStore()

  const lyricRef = useRef(null)
  const glowRef = useRef(null)
  const dedicatedTvWindow = isStageWindow()
  const useNativeDecks = useLiveEmbed && isTauriRuntime()

  const lyrics = currentTrack?.lyrics || []
  const activeIdx = getActiveLyricIndex(lyrics, currentTime)

  useEffect(() => {
    animateFromTo(
      lyricRef.current,
      { opacity: 0.2, y: 20 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }
    )
  }, [activeIdx, currentTrack?.id])

  useEffect(() => {
    animateTo(glowRef.current, {
      '--stage-glow':
        audioMode === 'vocal' ? 'rgba(141, 176, 255, 0.2)' : 'rgba(240, 100, 73, 0.2)',
      duration: 0.65,
      ease: 'power2.out',
    })
  }, [audioMode])

  if (!currentTrack) {
    return (
      <div className="min-h-screen w-full bg-canvas text-ink flex items-center justify-center">
        <p className="font-display text-2xl text-muted">Waiting for a song from Controller…</p>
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
  const upNext = queue[0]

  const handleStageTimeUpdate = (time, duration, driftMs) => {
    updateLivePlayback(time, duration, driftMs)
    if (dedicatedTvWindow) {
      syncTimeToController({ currentTime: time, duration, driftMs })
    }
  }

  const previewHeader = !dedicatedTvWindow && (
    <header className="relative z-20 shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 sm:px-10 py-4 bg-canvas/95 border-b border-ink/8">
      <button
        type="button"
        onClick={() => setScreenMode('booth')}
        className="soft-btn soft-hover inline-flex items-center gap-2 px-4 h-10 rounded-full bg-card/90 hairline-strong text-xs font-medium text-ink"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Stage</span>
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAudioMode(audioMode === 'karaoke' ? 'vocal' : 'karaoke')}
          className={`soft-btn inline-flex items-center gap-1.5 px-4 h-10 rounded-full text-xs font-semibold ${
            audioMode === 'vocal' ? 'bg-vocal text-vocal-ink' : 'bg-coral text-coral-ink'
          }`}
        >
          {audioMode === 'vocal' ? (
            <>
              <Mic className="w-3.5 h-3.5" />
              Vocal On
            </>
          ) : (
            <>
              <MicOff className="w-3.5 h-3.5" />
              Karaoke
            </>
          )}
        </button>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="soft-btn soft-hover inline-flex items-center justify-center w-10 h-10 rounded-full bg-card/90 hairline-strong text-ink"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>
    </header>
  )

  return (
    <div className="h-screen w-screen bg-canvas text-ink flex flex-col justify-between relative overflow-hidden">
      <div
        ref={glowRef}
        aria-hidden="true"
        className="stage-film-wash absolute inset-0 pointer-events-none"
      />

      {useNativeDecks ? (
        <>
          {previewHeader}
          <div className="relative flex-1 min-h-0">
            <NativeDeckStage
              windowLabel={dedicatedTvWindow ? 'stage' : 'main'}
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
              silentAudio={false}
              hiddenByOverlay={false}
              onTimeUpdate={handleStageTimeUpdate}
              onEnded={dedicatedTvWindow ? notifyTrackEnded : playNext}
            />
          </div>
        </>
      ) : (
        <>
          {previewHeader}
          {/* Web preview iframe or Demo lyric stage */}
          {useLiveEmbed ? (
            <div className="absolute inset-0 z-10">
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
                silentAudio={false}
                onTimeUpdate={handleStageTimeUpdate}
                onEnded={dedicatedTvWindow ? notifyTrackEnded : playNext}
              />
            </div>
          ) : (
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 sm:px-16 text-center">
              <div className="max-w-5xl w-full space-y-5">
                {prevLine && (
                  <p className="text-lg sm:text-2xl text-muted/40 line-clamp-1">{prevLine.text}</p>
                )}

                <div ref={lyricRef} className="relative">
                  <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-[-0.03em] leading-[1.18]">
                    {currentLine.text.split(' ').map((word, idx, arr) => {
                      const threshold = idx / Math.max(1, arr.length)
                      const lit = lineProgress >= threshold
                      return (
                        <span
                          key={`${activeIdx}-${idx}`}
                          className={`inline-block mr-[0.26em] transition-colors duration-300 ${
                            lit ? 'text-ink' : 'text-ink/25'
                          }`}
                        >
                          {word}
                        </span>
                      )
                    })}
                  </h1>
                </div>

                {nextLine && (
                  <p className="text-lg sm:text-2xl text-muted/80 line-clamp-1">{nextLine.text}</p>
                )}
              </div>
            </main>
          )}
        </>
      )}

      {/* Subtle Lower-Third on TV */}
      <footer
        className={`relative z-20 shrink-0 px-6 sm:px-10 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs text-muted pointer-events-none ${
          useNativeDecks
            ? 'bg-canvas border-t border-ink/8'
            : 'mt-auto bg-gradient-to-t from-canvas/85 via-canvas/40 to-transparent'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="font-display text-base font-semibold text-ink">
            {currentTrack.title}
          </span>
          <span>{currentTrack.artist}</span>
          <span className="font-mono tabular">
            {formatTime(currentTime)} / {formatTime(currentTrack.durationSec)}
          </span>
        </div>

        {upNext && (
          <span>
            Up Next · <span className="text-ink">{upNext.title}</span> — {upNext.artist}
          </span>
        )}
      </footer>
    </div>
  )
}
