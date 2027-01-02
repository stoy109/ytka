import React, { useEffect, useRef, useState } from 'react'
import { Loader2, AlertCircle, Link2 } from 'lucide-react'

let ytApiPromise = null

function loadYoutubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (ytApiPromise) return ytApiPromise

  ytApiPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ytApiPromise = null
      reject(new Error('YouTube IFrame API timed out'))
    }, 9000)

    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout)
      if (typeof prev === 'function') prev()
      resolve(window.YT)
    }

    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      clearTimeout(timeout)
      ytApiPromise = null
      reject(new Error('Failed to load YouTube IFrame API'))
    }
    document.head.appendChild(script)
  })

  return ytApiPromise
}

function buildEmbedUrl(videoId, { controls = 1 } = {}) {
  const params = new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
    controls: String(controls),
  })
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`
}

/**
 * DualYoutubeStage
 *
 * Pre-creates both iframes with explicit `referrerPolicy="strict-origin-when-cross-origin"`
 * (eliminating YouTube Error 153), attaches two synchronized `YT.Player` instances
 * (Karaoke Deck A + Original Vocal Deck B), and handles Error 150/101 embed blocks
 * gracefully with instant swap controls.
 */
export default function DualYoutubeStage({
  videoAId,
  videoBId,
  isPlaying,
  volume,
  isMuted,
  crossfade,
  syncOffsetMs,
  playbackSpeed,
  videoFeed,
  seekSignal,
  silentAudio = false,
  onTimeUpdate,
  onEnded,
  onPlayingChange,
  onOpenPairModal,
  onFallbackToDemo,
}) {
  const hostARef = useRef(null)
  const hostBRef = useRef(null)
  const playerARef = useRef(null)
  const playerBRef = useRef(null)
  const readyARef = useRef(false)
  const readyBRef = useRef(false)

  const [apiError, setApiError] = useState(null)
  const [embedBlockedA, setEmbedBlockedA] = useState(false)
  const [embedBlockedB, setEmbedBlockedB] = useState(false)
  const [loading, setLoading] = useState(true)

  const propsRef = useRef({
    isPlaying,
    volume,
    isMuted,
    crossfade,
    syncOffsetMs,
    playbackSpeed,
    silentAudio,
    onTimeUpdate,
    onEnded,
    onPlayingChange,
  })

  useEffect(() => {
    propsRef.current = {
      isPlaying,
      volume,
      isMuted,
      crossfade,
      syncOffsetMs,
      playbackSpeed,
      silentAudio,
      onTimeUpdate,
      onEnded,
      onPlayingChange,
    }
  }, [
    isPlaying,
    volume,
    isMuted,
    crossfade,
    syncOffsetMs,
    playbackSpeed,
    silentAudio,
    onTimeUpdate,
    onEnded,
    onPlayingChange,
  ])

  const applyVolumes = () => {
    const p = propsRef.current
    const master = p.silentAudio || p.isMuted ? 0 : p.volume
    const volA = Math.round((master * (100 - p.crossfade)) / 100)
    const volB = Math.round((master * p.crossfade) / 100)

    if (playerARef.current && readyARef.current) {
      try {
        if (volA <= 0) {
          playerARef.current.mute()
          playerARef.current.setVolume(0)
        } else {
          playerARef.current.unMute()
          playerARef.current.setVolume(volA)
        }
      } catch {
        // ignore
      }
    }

    if (playerBRef.current && readyBRef.current) {
      try {
        if (volB <= 0) {
          playerBRef.current.mute()
          playerBRef.current.setVolume(0)
        } else {
          playerBRef.current.unMute()
          playerBRef.current.setVolume(volB)
        }
      } catch {
        // ignore
      }
    }
  }

  // Initialize Player A (Karaoke) using pre-built iframe with strict-origin-when-cross-origin
  useEffect(() => {
    if (!videoAId) return
    let cancelled = false
    setLoading(true)
    setApiError(null)
    setEmbedBlockedA(false)
    readyARef.current = false

    loadYoutubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostARef.current) return
        if (playerARef.current) {
          try {
            playerARef.current.destroy()
          } catch {
            // ignore
          }
          playerARef.current = null
        }

        const iframe = document.createElement('iframe')
        iframe.id = `ytka-player-a-${Date.now()}`
        iframe.title = 'Karaoke Video'
        iframe.referrerPolicy = 'strict-origin-when-cross-origin'
        iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
        iframe.allowFullscreen = true
        iframe.style.width = '100%'
        iframe.style.height = '100%'
        iframe.style.border = '0'
        iframe.src = buildEmbedUrl(videoAId, { controls: 1 })

        hostARef.current.innerHTML = ''
        hostARef.current.appendChild(iframe)

        playerARef.current = new YT.Player(iframe, {
          events: {
            onReady: (e) => {
              if (cancelled) return
              readyARef.current = true
              setLoading(false)
              try {
                e.target.setPlaybackRate(propsRef.current.playbackSpeed)
              } catch {
                // ignore
              }
              applyVolumes()
              if (propsRef.current.isPlaying) {
                e.target.playVideo()
              }
            },
            onStateChange: (e) => {
              if (e.data === YT.PlayerState.PLAYING) {
                propsRef.current.onPlayingChange?.(true)
                if (playerBRef.current && readyBRef.current) {
                  try {
                    playerBRef.current.playVideo()
                  } catch {
                    // ignore
                  }
                }
              } else if (e.data === YT.PlayerState.PAUSED) {
                propsRef.current.onPlayingChange?.(false)
                if (playerBRef.current && readyBRef.current) {
                  try {
                    playerBRef.current.pauseVideo()
                  } catch {
                    // ignore
                  }
                }
              } else if (e.data === YT.PlayerState.ENDED) {
                propsRef.current.onEnded?.()
              }
            },
            onError: (e) => {
              setLoading(false)
              if (e.data === 101 || e.data === 150 || e.data === 153 || e.data === 100) {
                setEmbedBlockedA(true)
              }
            },
          },
        })
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false)
          setApiError(err.message)
        }
      })

    return () => {
      cancelled = true
      readyARef.current = false
      if (playerARef.current) {
        try {
          playerARef.current.destroy()
        } catch {
          // ignore
        }
        playerARef.current = null
      }
    }
  }, [videoAId])

  // Initialize Player B (Original Vocal) with strict-origin-when-cross-origin
  useEffect(() => {
    readyBRef.current = false
    setEmbedBlockedB(false)
    if (playerBRef.current) {
      try {
        playerBRef.current.destroy()
      } catch {
        // ignore
      }
      playerBRef.current = null
    }
    if (!videoBId) return

    let cancelled = false

    loadYoutubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostBRef.current) return
        const iframe = document.createElement('iframe')
        iframe.id = `ytka-player-b-${Date.now()}`
        iframe.title = 'Original Vocal Video'
        iframe.referrerPolicy = 'strict-origin-when-cross-origin'
        iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
        iframe.style.width = '100%'
        iframe.style.height = '100%'
        iframe.style.border = '0'
        iframe.src = buildEmbedUrl(videoBId, { controls: 0 })

        hostBRef.current.innerHTML = ''
        hostBRef.current.appendChild(iframe)

        playerBRef.current = new YT.Player(iframe, {
          events: {
            onReady: (e) => {
              if (cancelled) return
              readyBRef.current = true
              try {
                e.target.setPlaybackRate(propsRef.current.playbackSpeed)
              } catch {
                // ignore
              }
              applyVolumes()
              if (playerARef.current && readyARef.current) {
                try {
                  const tA = playerARef.current.getCurrentTime() || 0
                  const targetB = Math.max(0, tA + propsRef.current.syncOffsetMs / 1000)
                  e.target.seekTo(targetB, true)
                } catch {
                  // ignore
                }
              }
              if (propsRef.current.isPlaying) {
                e.target.playVideo()
              }
            },
            onError: (e) => {
              if (e.data === 101 || e.data === 150 || e.data === 153 || e.data === 100) {
                setEmbedBlockedB(true)
              }
            },
          },
        })
      })
      .catch(() => {})

    return () => {
      cancelled = true
      readyBRef.current = false
      if (playerBRef.current) {
        try {
          playerBRef.current.destroy()
        } catch {
          // ignore
        }
        playerBRef.current = null
      }
    }
  }, [videoBId])

  // Sync Play / Pause
  useEffect(() => {
    try {
      if (playerARef.current && readyARef.current) {
        if (isPlaying) playerARef.current.playVideo()
        else playerARef.current.pauseVideo()
      }
      if (playerBRef.current && readyBRef.current) {
        if (isPlaying) playerBRef.current.playVideo()
        else playerBRef.current.pauseVideo()
      }
    } catch {
      // ignore
    }
  }, [isPlaying])

  // Instant Volume & Crossfade updates
  useEffect(() => {
    applyVolumes()
  }, [volume, isMuted, crossfade, silentAudio])

  // Sync Playback Speed
  useEffect(() => {
    try {
      if (playerARef.current && readyARef.current) {
        playerARef.current.setPlaybackRate(playbackSpeed)
      }
      if (playerBRef.current && readyBRef.current) {
        playerBRef.current.setPlaybackRate(playbackSpeed)
      }
    } catch {
      // ignore
    }
  }, [playbackSpeed])

  // Explicit Seek signal
  useEffect(() => {
    if (!seekSignal) return
    try {
      if (playerARef.current && readyARef.current) {
        playerARef.current.seekTo(seekSignal.time, true)
      }
      if (playerBRef.current && readyBRef.current) {
        const targetB = Math.max(0, seekSignal.time + propsRef.current.syncOffsetMs / 1000)
        playerBRef.current.seekTo(targetB, true)
      }
    } catch {
      // ignore
    }
  }, [seekSignal])

  // Immediate re-snap Player B when user nudges syncOffsetMs
  useEffect(() => {
    if (!playerARef.current || !readyARef.current || !playerBRef.current || !readyBRef.current) {
      return
    }
    try {
      const tA = playerARef.current.getCurrentTime() || 0
      const targetB = Math.max(0, tA + syncOffsetMs / 1000)
      playerBRef.current.seekTo(targetB, true)
    } catch {
      // ignore
    }
  }, [syncOffsetMs])

  // Drift-Lock Sync Heartbeat (400ms)
  useEffect(() => {
    const interval = setInterval(() => {
      if (!playerARef.current || !readyARef.current) return
      try {
        const tA = playerARef.current.getCurrentTime() || 0
        const durA = playerARef.current.getDuration() || 0
        let driftMs = 0

        if (playerBRef.current && readyBRef.current) {
          const isActivelyPlaying =
            window.YT?.PlayerState &&
            playerARef.current.getPlayerState?.() === window.YT.PlayerState.PLAYING
          const tB = playerBRef.current.getCurrentTime() || 0
          const targetB = Math.max(0, tA + propsRef.current.syncOffsetMs / 1000)
          const diffSec = Math.abs(tB - targetB)
          driftMs = Math.round(diffSec * 1000)

          if (isActivelyPlaying && diffSec > 0.28) {
            playerBRef.current.seekTo(targetB, true)
            driftMs = 0
          }
        }

        propsRef.current.onTimeUpdate?.(tA, durA, driftMs)
      } catch {
        // ignore
      }
    }, 400)

    return () => clearInterval(interval)
  }, [])

  if (apiError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-card">
        <AlertCircle className="w-6 h-6 text-coral" />
        <p className="text-sm text-ink font-medium">YouTube player unavailable offline</p>
        <p className="text-xs text-muted max-w-[34ch]">{apiError}</p>
        {onFallbackToDemo && (
          <button
            type="button"
            onClick={onFallbackToDemo}
            className="soft-btn px-4 h-9 rounded-full bg-ink text-canvas text-xs font-semibold"
          >
            Switch to Demo Stage
          </button>
        )}
      </div>
    )
  }

  const isSplit = videoFeed === 'split' && Boolean(videoBId)
  const isOriginalFull = videoFeed === 'original' && Boolean(videoBId)
  const isPip = videoFeed === 'pip' && Boolean(videoBId)

  return (
    <div className="relative w-full h-full bg-[#070706] overflow-hidden">
      {loading && (
        <div className="absolute inset-0 z-30 bg-card/85 flex flex-col items-center justify-center gap-2 text-muted pointer-events-none">
          <Loader2 className="w-5 h-5 animate-spin text-coral" />
          <span className="text-xs">Loading dual YouTube streams…</span>
        </div>
      )}

      {/* Embed-blocked recovery notice (YouTube Error 150/101 by label) */}
      {(embedBlockedA || embedBlockedB) && (
        <div className="absolute top-3 inset-x-3 z-40 rounded-2xl bg-card/95 hairline-strong px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="text-ink/90 truncate">
            {embedBlockedA
              ? 'This Karaoke video blocks embedding on YouTube.'
              : 'Original video blocks embedding — pick another match.'}
          </span>
          {onOpenPairModal && (
            <button
              type="button"
              onClick={onOpenPairModal}
              className="soft-btn shrink-0 inline-flex items-center gap-1 px-3 h-7 rounded-full bg-coral text-coral-ink font-semibold"
            >
              <Link2 className="w-3 h-3" />
              <span>Pick Other</span>
            </button>
          )}
        </div>
      )}

      {/* Player A Container (Karaoke) */}
      <div
        className={
          isSplit
            ? 'absolute inset-y-0 left-0 w-1/2 pr-0.5 z-10'
            : isOriginalFull
              ? 'absolute bottom-0 left-0 w-[200px] h-[112px] opacity-[0.01] pointer-events-none'
              : 'absolute inset-0 z-10'
        }
      >
        <div ref={hostARef} className="w-full h-full" />
      </div>

      {/* Player B Container (Original Vocal) */}
      {videoBId && (
        <div
          className={
            isSplit
              ? 'absolute inset-y-0 right-0 w-1/2 pl-0.5 z-10'
              : isOriginalFull
                ? 'absolute inset-0 z-20'
                : isPip
                  ? 'absolute bottom-3 right-3 w-[124px] sm:w-[27%] sm:max-w-[240px] aspect-video rounded-xl sm:rounded-2xl overflow-hidden hairline-strong z-20 bg-canvas'
                  : 'absolute bottom-0 right-0 w-[200px] h-[112px] opacity-[0.01] pointer-events-none'
          }
        >
          <div ref={hostBRef} className="w-full h-full" />
        </div>
      )}
    </div>
  )
}
