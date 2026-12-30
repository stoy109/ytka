import React, { useEffect, useRef, useState } from 'react'
import {
  Search,
  Plus,
  Play,
  Trash2,
  Link2,
  X,
  Link,
  Mic,
  Loader2,
  ArrowLeftRight,
} from 'lucide-react'
import useDeckStore from '../store/useDeckStore'
import { formatTime } from '../data/catalog'
import { parseYoutubeId, hasLiveBackend } from '../lib/tauriBridge'
import { animateFromTo, animateTo } from '../lib/motion'

const CATEGORIES = ['All', 'Indonesian', 'Classics', 'J-Pop']

function VocalSupportedBadge({ paired }) {
  if (!paired) return null
  return (
    <span
      title="Vocal switch supported (Karaoke + Original paired)"
      aria-label="Vocal switch supported"
      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-coral/15 text-coral shrink-0"
    >
      <Mic className="w-2.5 h-2.5" aria-hidden="true" />
    </span>
  )
}

function TrackThumb({ track, indexBadge, isActive, onClick, label }) {
  const thumbUrl = track.thumbnail || track.deckA?.thumbnail
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="relative w-11 h-11 rounded-xl shrink-0 overflow-hidden hairline flex items-center justify-center"
      style={{ background: track.coverTone || '#1f1d1b' }}
    >
      {thumbUrl && (
        <img
          src={thumbUrl}
          alt=""
          width={44}
          height={44}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />
      )}
      {indexBadge && !thumbUrl && (
        <span className="font-mono text-[11px] text-ink/80 group-hover:opacity-0 transition-opacity">
          {indexBadge}
        </span>
      )}
      <span
        className={`relative z-10 inline-flex items-center justify-center w-full h-full transition-opacity ${
          isActive
            ? 'bg-canvas/45 opacity-100'
            : 'bg-canvas/45 opacity-0 group-hover:opacity-100'
        }`}
      >
        <Play className="w-4 h-4 fill-current text-ink" />
      </span>
    </button>
  )
}

export default function LibraryPanel({ searchInputRef, splitMode = false }) {
  const {
    catalog,
    searchResults,
    isSearching,
    searchError,
    runYoutubeSearch,
    currentTrack,
    queue,
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    playTrack,
    addToQueue,
    addCustomUrlTrack,
    removeFromQueue,
    playFromQueue,
    clearQueue,
    openPairingModal,
  } = useDeckStore()

  const [showUrlForm, setShowUrlForm] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [urlTitle, setUrlTitle] = useState('')
  const [urlArtist, setUrlArtist] = useState('')
  const [urlDeckA, setUrlDeckA] = useState('')
  const [urlDeckB, setUrlDeckB] = useState('')
  const [urlError, setUrlError] = useState('')

  const underlineRef = useRef(null)
  const urlFormRef = useRef(null)

  // Debounced live YouTube Search + Auto-Pair when running in Tauri desktop
  useEffect(() => {
    if (!hasLiveBackend()) return
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      runYoutubeSearch('')
      return
    }
    const timer = setTimeout(() => {
      runYoutubeSearch(trimmed)
    }, 420)
    return () => clearTimeout(timer)
  }, [searchQuery, runYoutubeSearch])

  useEffect(() => {
    if (underlineRef.current) {
      animateTo(underlineRef.current, {
        xPercent: activeTab === 'queue' ? 0 : 100,
        duration: 0.34,
        ease: 'power3.out',
      })
    }
  }, [activeTab])

  useEffect(() => {
    if (showUrlForm && urlFormRef.current) {
      animateFromTo(
        urlFormRef.current,
        { opacity: 0, y: -8 },
        { opacity: 1, y: 0, duration: 0.28, ease: 'power3.out' }
      )
    }
  }, [showUrlForm])

  const handleAddDirectUrl = (e) => {
    e.preventDefault()
    const idA = parseYoutubeId(urlDeckA)
    if (!idA) {
      setUrlError('Paste a valid YouTube link or 11-character video ID for Karaoke.')
      return
    }
    const idB = urlDeckB.trim() ? parseYoutubeId(urlDeckB) : null
    if (urlDeckB.trim() && !idB) {
      setUrlError('Original vocal link is not a valid YouTube URL.')
      return
    }
    addCustomUrlTrack({
      title: urlTitle,
      artist: urlArtist,
      deckAId: idA,
      deckBId: idB,
    })
    setUrlTitle('')
    setUrlArtist('')
    setUrlDeckA('')
    setUrlDeckB('')
    setUrlError('')
    setShowUrlForm(false)
  }

  const handleSwapUrlInputs = () => {
    const tmp = urlDeckA
    setUrlDeckA(urlDeckB)
    setUrlDeckB(tmp)
  }

  const q = searchQuery.trim().toLowerCase()
  const showingLiveResults = hasLiveBackend() && q.length > 0
  const displayedSongs = showingLiveResults
    ? searchResults
    : catalog.filter((item) => {
        const matchesCat = selectedCategory === 'All' || item.category === selectedCategory
        const matchesQuery =
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.artist.toLowerCase().includes(q)
        return matchesCat && matchesQuery
      })

  const renderSearchBar = () => (
    <div className="relative flex items-center">
      {isSearching ? (
        <Loader2
          className="w-4 h-4 text-coral animate-spin absolute left-3.5 pointer-events-none"
          aria-hidden="true"
        />
      ) : (
        <Search
          className="w-4 h-4 text-muted absolute left-3.5 pointer-events-none"
          aria-hidden="true"
        />
      )}
      <label htmlFor="ytka-song-search" className="sr-only">
        Search songs or paste YouTube link
      </label>
      <input
        ref={searchInputRef}
        id="ytka-song-search"
        name="song-search"
        type="search"
        autoComplete="off"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={
          hasLiveBackend()
            ? 'Search YouTube (auto-pairs karaoke + vocal)…'
            : 'Search songs or paste YouTube link…'
        }
        className="w-full h-11 pl-10 pr-10 rounded-full bg-card hairline text-sm text-ink placeholder:text-muted focus:border-ink/30"
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => setSearchQuery('')}
          aria-label="Clear search"
          className="soft-btn absolute right-2 inline-flex items-center justify-center w-7 h-7 rounded-full text-muted hover:text-ink"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )

  const renderQueueList = () => (
    <div className="flex-1 flex flex-col min-h-0">
      {queue.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 gap-2">
          <p className="font-display text-lg text-ink">Queue is clear</p>
          <p className="text-xs text-muted max-w-[26ch]">
            Search any song or paste a YouTube Karaoke + Original pair.
          </p>
          {!splitMode && (
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="soft-btn soft-hover mt-3 px-4 h-9 rounded-full hairline-strong text-xs font-medium text-ink"
            >
              Explore Songs
            </button>
          )}
        </div>
      ) : (
        <>
          <ul className="flex-1 overflow-y-auto velvet-scroll space-y-1 pr-1">
            {queue.map((item, idx) => {
              const hasB = Boolean(item.deckB)
              return (
                <li
                  key={item.queueUid || `${item.id}-${idx}`}
                  className="track-row group rounded-2xl px-3 py-2.5 flex items-center gap-3.5 transition-colors"
                >
                  <TrackThumb
                    track={item}
                    indexBadge={String(idx + 1).padStart(2, '0')}
                    isActive={false}
                    onClick={() => playFromQueue(idx)}
                    label={`Play ${item.title} now`}
                  />

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => playFromQueue(idx)}
                      className="text-left w-full"
                    >
                      <p className="text-sm font-medium text-ink truncate">{item.title}</p>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-muted">
                        <span className="truncate">{item.artist}</span>
                        <VocalSupportedBadge paired={hasB} />
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!hasB && (
                      <button
                        type="button"
                        onClick={() => openPairingModal('queue', item.id)}
                        title="Pair original vocal video"
                        className="soft-btn soft-hover px-2.5 h-7 rounded-full hairline text-[11px] text-muted hover:text-ink"
                      >
                        + Vocal
                      </button>
                    )}
                    <span className="font-mono text-[11px] tabular text-muted group-hover:hidden px-1">
                      {formatTime(item.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromQueue(idx)}
                      aria-label={`Remove ${item.title}`}
                      className="soft-btn hidden group-hover:inline-flex items-center justify-center w-8 h-8 rounded-full text-muted hover:text-danger hover:bg-danger/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="pt-3 mt-2 border-t border-ink/8 flex items-center justify-between text-xs text-muted shrink-0">
            <span className="tabular">
              {queue.length} songs · {formatTime(queue.reduce((s, i) => s + (i.durationSec || 0), 0))}
            </span>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearQueue()
                    setConfirmClear(false)
                  }}
                  className="text-danger font-medium"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="hover:text-ink transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )

  const renderCatalogList = () => (
    <div className="flex-1 flex flex-col min-h-0 gap-3">
      {/* Minimal Filter Chips + Paste YouTube Link */}
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        {!showingLiveResults ? (
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  aria-pressed={active}
                  className={`soft-btn px-3 h-7 rounded-full text-xs ${
                    active ? 'bg-ink text-canvas font-medium' : 'text-muted hover:text-ink hairline'
                  }`}
                >
                  {cat}
                </button>
              )
            })}
          </div>
        ) : (
          <span className="text-xs text-muted">
            {isSearching ? 'Searching YouTube & pairing vocals…' : `YouTube results (${displayedSongs.length})`}
          </span>
        )}

        <button
          type="button"
          onClick={() => setShowUrlForm(!showUrlForm)}
          aria-expanded={showUrlForm}
          className={`soft-btn inline-flex items-center gap-1.5 px-3 h-7 rounded-full text-xs ${
            showUrlForm ? 'bg-coral text-coral-ink font-medium' : 'text-ink/85 hairline soft-hover'
          }`}
        >
          <Link className="w-3 h-3" aria-hidden="true" />
          <span>Paste Link</span>
        </button>
      </div>

      {/* Paste Direct YouTube Pair Form with Swap button */}
      {showUrlForm && (
        <form
          ref={urlFormRef}
          onSubmit={handleAddDirectUrl}
          className="p-4 rounded-2xl bg-card hairline-strong space-y-2.5 shrink-0"
        >
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={urlTitle}
              onChange={(e) => setUrlTitle(e.target.value)}
              placeholder="Song title"
              className="h-9 px-3 rounded-xl bg-canvas hairline text-xs text-ink placeholder:text-muted"
            />
            <input
              type="text"
              value={urlArtist}
              onChange={(e) => setUrlArtist(e.target.value)}
              placeholder="Artist"
              className="h-9 px-3 rounded-xl bg-canvas hairline text-xs text-ink placeholder:text-muted"
            />
          </div>
          <div className="space-y-2">
            <input
              type="text"
              value={urlDeckA}
              onChange={(e) => setUrlDeckA(e.target.value)}
              placeholder="1 · Karaoke YouTube URL (No Vocal) *"
              className="w-full h-9 px-3 rounded-xl bg-canvas hairline text-xs text-ink placeholder:text-muted"
            />
            <input
              type="text"
              value={urlDeckB}
              onChange={(e) => setUrlDeckB(e.target.value)}
              placeholder="2 · Original Voice YouTube URL (optional)"
              className="w-full h-9 px-3 rounded-xl bg-canvas hairline text-xs text-ink placeholder:text-muted"
            />
          </div>
          {urlError && <p className="text-xs text-danger">{urlError}</p>}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleSwapUrlInputs}
              className="soft-btn soft-hover inline-flex items-center gap-1 px-2.5 h-8 rounded-full hairline text-xs text-muted hover:text-ink"
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Swap</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUrlForm(false)}
                className="px-3 h-8 text-xs text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="soft-btn px-4 h-8 rounded-full bg-coral text-coral-ink text-xs font-semibold"
              >
                Add to Queue
              </button>
            </div>
          </div>
        </form>
      )}

      {searchError && <p className="text-xs text-danger px-1">{searchError}</p>}

      {/* Editorial Song Rows */}
      <ul className="flex-1 overflow-y-auto velvet-scroll space-y-1 pr-1">
        {!isSearching && displayedSongs.length === 0 ? (
          <li className="py-10 text-center text-sm text-muted">
            No songs found. Try <span className="text-ink">Paste Link</span> to load any YouTube URL.
          </li>
        ) : (
          displayedSongs.map((track) => {
            const isActive = currentTrack?.id === track.id
            const hasB = Boolean(track.deckB)
            return (
              <li
                key={track.id}
                className={`track-row group rounded-2xl px-3 py-2.5 flex items-center gap-3.5 transition-colors ${
                  isActive ? 'bg-card hairline' : ''
                }`}
              >
                <TrackThumb
                  track={track}
                  isActive={isActive}
                  onClick={() => playTrack(track)}
                  label={`Play ${track.title}`}
                />

                <button
                  type="button"
                  onClick={() => playTrack(track)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="text-sm font-medium text-ink truncate">{track.title}</p>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-muted">
                    <span className="truncate">{track.artist}</span>
                    <VocalSupportedBadge paired={hasB} />
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openPairingModal('catalog', track.id)}
                    title={hasB ? 'Edit Karaoke / Original pair' : 'Pair original vocal video'}
                    className={`soft-btn soft-hover inline-flex items-center justify-center w-8 h-8 rounded-full text-muted hover:text-ink ${
                      hasB ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => addToQueue(track)}
                    aria-label={`Add ${track.title} to queue`}
                    title="Add to queue"
                    className="soft-btn soft-hover inline-flex items-center justify-center w-9 h-9 rounded-full hairline text-muted hover:text-ink"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </li>
            )
          })
        )}
      </ul>
    </div>
  )

  if (splitMode) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1 min-h-0">
        <section
          aria-label="Explore songs"
          className="lg:col-span-7 flex flex-col min-h-[340px] lg:min-h-0 gap-4"
        >
          {renderSearchBar()}
          {renderCatalogList()}
        </section>
        <aside
          aria-label="Up Next queue"
          className="lg:col-span-5 flex flex-col min-h-[280px] lg:min-h-0 lg:pl-8 lg:border-l lg:border-ink/8 gap-4"
        >
          <div className="flex items-center justify-between h-11">
            <h2 className="font-display text-lg font-semibold text-ink">Up Next</h2>
            <span className="font-mono text-xs tabular text-muted">{queue.length}</span>
          </div>
          {renderQueueList()}
        </aside>
      </div>
    )
  }

  return (
    <aside
      aria-label="Queue and song discovery"
      className="flex flex-col h-full min-h-[400px] lg:min-h-0 lg:pl-7 lg:border-l lg:border-ink/8 gap-4"
    >
      {renderSearchBar()}

      <div
        role="tablist"
        aria-label="Playlist tabs"
        className="relative grid grid-cols-2 border-b border-ink/8 shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'queue'}
          onClick={() => setActiveTab('queue')}
          className={`pb-3 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            activeTab === 'queue' ? 'text-ink' : 'text-muted hover:text-ink/80'
          }`}
        >
          <span>Up Next</span>
          <span className="font-mono text-xs tabular text-muted">{queue.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'catalog'}
          onClick={() => setActiveTab('catalog')}
          className={`pb-3 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            activeTab === 'catalog' ? 'text-ink' : 'text-muted hover:text-ink/80'
          }`}
        >
          <span>Explore</span>
          <span className="font-mono text-xs tabular text-muted">
            {showingLiveResults ? displayedSongs.length : catalog.length}
          </span>
        </button>

        <span
          ref={underlineRef}
          aria-hidden="true"
          className="absolute bottom-0 left-0 w-1/2 h-[2px] bg-coral rounded-full pointer-events-none"
        />
      </div>

      {activeTab === 'queue' ? renderQueueList() : renderCatalogList()}
    </aside>
  )
}
