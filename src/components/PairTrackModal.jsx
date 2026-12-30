import React, { useState, useEffect, useRef } from 'react'
import { X, Link2, Unlink, Check, ArrowLeftRight, Search, Loader2, Mic, MicOff } from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import { ORIGINAL_PAIR_CANDIDATES, formatTime, formatOffsetMs } from '../data/catalog'
import { parseYoutubeId, hasLiveBackend, searchYoutubeSingle } from '../lib/tauriBridge'
import { animateFromTo } from '../lib/motion'

export default function PairTrackModal() {
  const {
    pairingTarget,
    closePairingModal,
    currentTrack,
    queue,
    catalog,
    searchResults,
    saveTrackSlots,
  } = useDeckStore()

  const cardRef = useRef(null)

  const targetTrack = pairingTarget
    ? currentTrack?.id === pairingTarget.trackId
      ? currentTrack
      : queue.find((t) => t.id === pairingTarget.trackId) ||
        catalog.find((t) => t.id === pairingTarget.trackId) ||
        searchResults.find((t) => t.id === pairingTarget.trackId)
    : null

  const [slotTab, setSlotTab] = useState('original') // 'karaoke' | 'original'
  const [draftA, setDraftA] = useState(null)
  const [draftB, setDraftB] = useState(null)
  const [offsetMs, setOffsetMs] = useState(0)
  const [customUrl, setCustomUrl] = useState('')
  const [liveQuery, setLiveQuery] = useState('')
  const [liveList, setLiveList] = useState([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (targetTrack) {
      setSlotTab('original')
      setDraftA(targetTrack.deckA)
      setDraftB(targetTrack.deckB || null)
      setOffsetMs(targetTrack.syncOffsetMs || 0)
      setCustomUrl(
        targetTrack.deckB ? `https://www.youtube.com/watch?v=${targetTrack.deckB.videoId}` : ''
      )
      setLiveQuery(`${targetTrack.artist} ${targetTrack.title}`.trim())
      setLiveList([])
      setError('')
      animateFromTo(
        cardRef.current,
        { opacity: 0, y: 14, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'power3.out' }
      )
    }
  }, [targetTrack])

  // Sync URL input when switching tabs
  useEffect(() => {
    const active = slotTab === 'karaoke' ? draftA : draftB
    setCustomUrl(active?.videoId ? `https://www.youtube.com/watch?v=${active.videoId}` : '')
    setError('')
    setLiveList([])
  }, [slotTab, draftA, draftB])

  if (!pairingTarget || !targetTrack || !draftA) return null

  const fallbackOriginals = targetTrack.originalCandidates?.length
    ? targetTrack.originalCandidates
    : ORIGINAL_PAIR_CANDIDATES[targetTrack.id] || [
        {
          videoId: `${targetTrack.id}-audio`.slice(0, 11).padEnd(11, '0'),
          title: `${targetTrack.artist} - ${targetTrack.title} (Official Audio)`,
          channel: `${targetTrack.artist} - Topic`,
          durationSec: targetTrack.durationSec,
          suggestedOffsetMs: 0,
          hint: 'Best sync',
        },
        {
          videoId:
            targetTrack.deckB?.videoId &&
            targetTrack.deckB.videoId !== `${targetTrack.id}-audio`.slice(0, 11).padEnd(11, '0')
              ? targetTrack.deckB.videoId
              : 'dK8gT9q3x1A',
          title: `${targetTrack.artist} - ${targetTrack.title} (Official Music Video)`,
          channel: `${targetTrack.artist} Official`,
          durationSec: targetTrack.durationSec + 3,
          suggestedOffsetMs: targetTrack.syncOffsetMs || 350,
          hint: 'May have intro',
        },
      ]

  const displayedCandidates =
    liveList.length > 0
      ? liveList
      : slotTab === 'original'
        ? fallbackOriginals
        : [
            {
              videoId: draftA.videoId,
              title: draftA.title,
              channel: draftA.channel,
              durationSec: draftA.durationSec || targetTrack.durationSec,
              hint: 'Current karaoke',
            },
          ]

  const handleLiveSearch = async (e) => {
    e.preventDefault()
    if (!liveQuery.trim() || !hasLiveBackend()) return
    setSearching(true)
    setError('')
    try {
      const items = await searchYoutubeSingle(liveQuery, slotTab)
      setLiveList(items || [])
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Search failed')
    } finally {
      setSearching(false)
    }
  }

  const handleSelectCandidate = (cand) => {
    const picked = {
      videoId: cand.videoId,
      title: cand.title,
      channel: cand.channel,
      durationSec: cand.durationSec || targetTrack.durationSec,
      thumbnail: cand.thumbnail || `https://i.ytimg.com/vi/${cand.videoId}/mqdefault.jpg`,
    }
    if (slotTab === 'karaoke') {
      setDraftA(picked)
    } else {
      setDraftB(picked)
      if (cand.suggestedOffsetMs !== undefined) {
        setOffsetMs(cand.suggestedOffsetMs)
      }
    }
  }

  const handleSwapSlots = () => {
    if (!draftB) return
    const prevA = draftA
    setDraftA(draftB)
    setDraftB(prevA)
    setOffsetMs(-offsetMs)
  }

  const handleApplyUrl = () => {
    const id = parseYoutubeId(customUrl)
    if (!id) {
      setError('Enter a valid YouTube link or 11-character video ID.')
      return
    }
    setError('')
    const picked = {
      videoId: id,
      title:
        slotTab === 'karaoke'
          ? `${targetTrack.artist} - ${targetTrack.title} (Karaoke)`
          : `${targetTrack.artist} - ${targetTrack.title} (Original)`,
      channel: 'YouTube Direct',
      durationSec: targetTrack.durationSec,
      thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    }
    if (slotTab === 'karaoke') setDraftA(picked)
    else setDraftB(picked)
  }

  const handleSaveAll = () => {
    saveTrackSlots(targetTrack.id, {
      deckA: draftA,
      deckB: draftB,
      syncOffsetMs: offsetMs,
    })
  }

  const activeId = slotTab === 'karaoke' ? draftA.videoId : draftB?.videoId

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pair-modal-title"
      className="fixed inset-0 z-50 bg-canvas/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={closePairingModal}
    >
      <div
        ref={cardRef}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain rounded-[24px] bg-card hairline-strong p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="pair-modal-title" className="font-display text-xl font-semibold text-ink">
              Edit Song Pair
            </h2>
            <p className="text-xs text-muted truncate mt-1">
              {targetTrack.title} — {targetTrack.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={closePairingModal}
            aria-label="Close modal"
            className="soft-btn soft-hover inline-flex items-center justify-center w-9 h-9 rounded-full hairline text-muted hover:text-ink shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Pair Overview + Quick Swap */}
        <div className="rounded-2xl bg-canvas hairline p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-coral/15 text-coral shrink-0">
                <MicOff className="w-3 h-3" />
              </span>
              <span className="text-muted shrink-0">Karaoke:</span>
              <span className="text-ink truncate font-medium">{draftA.title}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-ink/15 text-ink shrink-0">
                <Mic className="w-3 h-3" />
              </span>
              <span className="text-muted shrink-0">Original:</span>
              <span className="text-ink truncate font-medium">
                {draftB ? draftB.title : 'Not paired yet'}
              </span>
            </div>

            {draftB && (
              <button
                type="button"
                onClick={handleSwapSlots}
                title="Swap Karaoke and Original videos"
                className="soft-btn soft-hover shrink-0 inline-flex items-center gap-1 px-2.5 h-7 rounded-full hairline text-[11px] text-ink"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Swap</span>
              </button>
            )}
          </div>
        </div>

        {/* 2-Tab Selector: Karaoke Video vs Original Voice */}
        <div className="grid grid-cols-2 p-1 rounded-full bg-canvas hairline">
          <button
            type="button"
            onClick={() => setSlotTab('karaoke')}
            className={`h-9 rounded-full text-xs font-medium transition-colors ${
              slotTab === 'karaoke' ? 'bg-coral text-coral-ink font-semibold' : 'text-muted hover:text-ink'
            }`}
          >
            1 · Karaoke Video
          </button>
          <button
            type="button"
            onClick={() => setSlotTab('original')}
            className={`h-9 rounded-full text-xs font-medium transition-colors ${
              slotTab === 'original' ? 'bg-ink text-canvas font-semibold' : 'text-muted hover:text-ink'
            }`}
          >
            2 · Original Voice
          </button>
        </div>

        {/* Live YouTube Search inside Modal (active in Tauri Desktop) */}
        {hasLiveBackend() && (
          <form onSubmit={handleLiveSearch} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={liveQuery}
                onChange={(e) => setLiveQuery(e.target.value)}
                placeholder={
                  slotTab === 'karaoke' ? 'Search karaoke on YouTube…' : 'Search official audio on YouTube…'
                }
                className="w-full h-9 pl-9 pr-3 rounded-full bg-canvas hairline text-xs text-ink placeholder:text-muted"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="soft-btn soft-hover px-3.5 h-9 rounded-full hairline-strong text-xs font-medium text-ink inline-flex items-center gap-1.5"
            >
              {searching && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>Search</span>
            </button>
          </form>
        )}

        {/* Single-Select Candidate List */}
        <div className="space-y-1.5 max-h-48 overflow-y-auto velvet-scroll pr-1">
          {displayedCandidates.map((cand) => {
            const isSelected = activeId === cand.videoId
            return (
              <button
                key={cand.videoId}
                type="button"
                onClick={() => handleSelectCandidate(cand)}
                className={`soft-btn soft-hover w-full rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-left ${
                  isSelected ? 'bg-elevated hairline-strong' : 'bg-canvas hairline'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-ink truncate">{cand.title}</p>
                  <p className="text-[11px] text-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span className="truncate">{cand.channel}</span>
                    <span>·</span>
                    <span className="font-mono tabular">{formatTime(cand.durationSec)}</span>
                    {cand.hint && (
                      <>
                        <span>·</span>
                        <span className={cand.hint === 'Best sync' ? 'text-coral' : 'text-muted'}>
                          {cand.hint}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 h-7 rounded-full text-xs font-medium ${
                    isSelected ? 'bg-ink text-canvas' : 'hairline-strong text-ink'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="w-3 h-3" />
                      Active
                    </>
                  ) : (
                    'Use'
                  )}
                </span>
              </button>
            )
          })}
        </div>

        {/* Paste Direct YouTube URL + Sync Offset */}
        <div className="space-y-2.5 pt-3 border-t border-ink/8">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder={`Paste ${slotTab === 'karaoke' ? 'Karaoke' : 'Original'} YouTube URL…`}
              className="flex-1 h-9 px-3 rounded-xl bg-canvas hairline text-xs text-ink placeholder:text-muted"
            />
            <button
              type="button"
              onClick={handleApplyUrl}
              className="soft-btn soft-hover px-3 h-9 rounded-xl hairline-strong text-xs font-medium text-ink shrink-0"
            >
              Set Link
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-muted">Original Sync Offset ({formatOffsetMs(offsetMs)})</span>
            <input
              type="number"
              step={50}
              min={-5000}
              max={5000}
              value={offsetMs}
              onChange={(e) => setOffsetMs(Number(e.target.value))}
              aria-label="Sync offset in milliseconds"
              className="w-24 h-8 px-2.5 rounded-lg bg-canvas hairline text-right font-mono tabular text-ink"
            />
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-1">
          {draftB ? (
            <button
              type="button"
              onClick={() => setDraftB(null)}
              className="soft-btn inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs text-muted hover:text-danger"
            >
              <Unlink className="w-3.5 h-3.5" />
              Remove original
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={handleSaveAll}
            className="soft-btn inline-flex items-center gap-1.5 px-5 h-10 rounded-full bg-ink text-canvas text-xs font-semibold"
          >
            <Link2 className="w-3.5 h-3.5" />
            Save Pair
          </button>
        </div>
      </div>
    </div>
  )
}
