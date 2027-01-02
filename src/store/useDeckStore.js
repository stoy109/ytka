import { create } from 'zustand'
import { DEMO_CATALOG } from '../data/catalog'
import {
  isTauriRuntime,
  hasLiveBackend,
  openStageWindow,
  closeStageWindow,
  syncDeckToStage,
  loadSavedPairs,
  saveTrackPair,
  deleteTrackPair,
  searchAndPairYoutube,
} from '../lib/tauriBridge'

const initialTrack = DEMO_CATALOG[0]
const initialQueue = DEMO_CATALOG.slice(1, 5)
const liveCapable = hasLiveBackend()

const useDeckStore = create((set, get) => ({
  // Catalog, live search & active track
  catalog: DEMO_CATALOG,
  searchResults: [],
  isSearching: false,
  searchError: null,
  savedPairs: {},
  currentTrack: initialTrack,
  queue: initialQueue,
  history: [],

  // Dual-Video Audio State (Deck A = Karaoke Instrumental, Deck B = Original Vocal)
  audioMode: 'karaoke', // 'karaoke' | 'blend' | 'vocal'
  crossfade: 0, // 0 = 100% Karaoke, 100 = 100% Original
  syncOffsetMs: initialTrack.syncOffsetMs,
  driftMs: 0,

  // Display Routing
  videoFeed: 'pip', // 'karaoke' | 'pip' | 'split' | 'original'
  useLiveEmbed: liveCapable,

  // Transport State
  isPlaying: !liveCapable, // in live YouTube mode, start ready so user gesture cleanly unmutes on mobile
  currentTime: liveCapable ? 0 : 36,
  seekSignal: null, // { time, ts }
  volume: 82,
  isMuted: false,
  playbackSpeed: 1.0,
  repeatMode: 'off', // 'off' | 'one' | 'all'
  isShuffled: false,

  // Screen & Tauri Multi-Window State
  screenMode: 'booth', // 'booth' | 'controller' | 'stage'
  isProjecting: false,

  // UI Overlays
  activeTab: 'queue', // 'queue' | 'catalog'
  searchQuery: '',
  selectedCategory: 'All',
  pairingTarget: null, // { scope, trackId } | null
  showShortcuts: false,
  tuneOpen: false,

  // --- Startup Hydration ---
  initPersistence: async () => {
    const pairs = await loadSavedPairs()
    set((state) => {
      const applySaved = (track) => {
        if (!track) return track
        const saved = pairs[track.deckA?.videoId]
        if (!saved) return track
        return {
          ...track,
          syncOffsetMs: saved.syncOffsetMs,
          deckB: {
            videoId: saved.originalVideoId,
            title: saved.originalTitle,
            channel: saved.originalChannel,
            durationSec: saved.originalDurationSec,
          },
        }
      }
      const nextCurrent = applySaved(state.currentTrack)
      return {
        savedPairs: pairs,
        currentTrack: nextCurrent,
        syncOffsetMs: nextCurrent?.syncOffsetMs ?? state.syncOffsetMs,
        catalog: state.catalog.map(applySaved),
        queue: state.queue.map(applySaved),
      }
    })
  },

  // --- Live YouTube Search + Auto-Pair (Tauri Rust Backend) ---
  runYoutubeSearch: async (query) => {
    const trimmed = query.trim()
    if (!trimmed) {
      set({ searchResults: [], isSearching: false, searchError: null })
      return
    }
    if (!hasLiveBackend()) {
      // Offline file:// preview uses local catalog filter
      set({ searchResults: [], isSearching: false, searchError: null })
      return
    }
    set({ isSearching: true, searchError: null })
    try {
      const results = await searchAndPairYoutube(trimmed, get().savedPairs)
      set({
        searchResults: Array.isArray(results) ? results : [],
        isSearching: false,
      })
    } catch (err) {
      set({
        isSearching: false,
        searchError: typeof err === 'string' ? err : err?.message || 'YouTube search failed',
      })
    }
  },

  // --- Dual-Video Audio Actions ---
  setAudioMode: (mode) => {
    const { currentTrack } = get()
    if (!currentTrack?.deckB && mode !== 'karaoke') {
      set({ pairingTarget: { scope: 'current', trackId: currentTrack.id } })
      return
    }
    const crossfadeMap = { karaoke: 0, blend: 35, vocal: 100 }
    set({
      audioMode: mode,
      crossfade: crossfadeMap[mode] ?? 0,
    })
    get().broadcastToStage()
  },

  flipVocalInstant: () => {
    const { audioMode, setAudioMode } = get()
    setAudioMode(audioMode === 'karaoke' ? 'vocal' : 'karaoke')
  },

  setCrossfade: (value) => {
    const { currentTrack } = get()
    if (!currentTrack?.deckB) return
    const clamped = Math.max(0, Math.min(100, Math.round(value)))
    let mode = 'blend'
    if (clamped <= 5) mode = 'karaoke'
    else if (clamped >= 95) mode = 'vocal'
    set({ crossfade: clamped, audioMode: mode })
    get().broadcastToStage()
  },

  persistCurrentOffset: async (track, offsetMs) => {
    if (!track?.deckA?.videoId || !track?.deckB?.videoId) return
    const updated = await saveTrackPair({
      karaokeVideoId: track.deckA.videoId,
      originalVideoId: track.deckB.videoId,
      originalTitle: track.deckB.title,
      originalChannel: track.deckB.channel || 'YouTube',
      originalDurationSec: track.deckB.durationSec || track.durationSec || 240,
      syncOffsetMs: offsetMs,
    })
    set({ savedPairs: updated })
  },

  nudgeSyncOffset: (deltaMs) => {
    const state = get()
    const next = Math.max(-5000, Math.min(5000, state.syncOffsetMs + deltaMs))
    const nextTrack = state.currentTrack
      ? { ...state.currentTrack, syncOffsetMs: next }
      : null
    set({ syncOffsetMs: next, driftMs: 0, currentTrack: nextTrack })
    get().persistCurrentOffset(nextTrack, next)
    get().broadcastToStage()
  },

  setSyncOffset: (ms) => {
    const clamped = Math.max(-5000, Math.min(5000, Math.round(ms)))
    const state = get()
    const nextTrack = state.currentTrack
      ? { ...state.currentTrack, syncOffsetMs: clamped }
      : null
    set({ syncOffsetMs: clamped, driftMs: 0, currentTrack: nextTrack })
    get().persistCurrentOffset(nextTrack, clamped)
    get().broadcastToStage()
  },

  setVideoFeed: (feed) => {
    const { currentTrack } = get()
    if (!currentTrack?.deckB && feed !== 'karaoke') {
      set({ pairingTarget: { scope: 'current', trackId: currentTrack.id } })
      return
    }
    set({ videoFeed: feed })
    get().broadcastToStage()
  },

  setUseLiveEmbed: (val) => {
    set({ useLiveEmbed: val })
    get().broadcastToStage()
  },

  // --- Transport Actions ---
  togglePlay: () => {
    set((state) => ({ isPlaying: !state.isPlaying }))
    get().broadcastToStage()
  },

  setPlaying: (isPlaying) => {
    set({ isPlaying })
    get().broadcastToStage()
  },

  tickPlayback: (deltaSec) => {
    const { isPlaying, currentTrack, currentTime, playbackSpeed, repeatMode, useLiveEmbed } = get()
    // When live YT.Player is running, the player heartbeat drives currentTime instead
    if (useLiveEmbed || !isPlaying || !currentTrack) return
    const nextTime = currentTime + deltaSec * playbackSpeed
    if (nextTime >= currentTrack.durationSec) {
      if (repeatMode === 'one') {
        set({ currentTime: 0 })
      } else {
        get().playNext()
      }
      return
    }
    set({ currentTime: nextTime })
  },

  updateLivePlayback: (time, duration, driftMs = 0) => {
    set((state) => ({
      currentTime: time,
      driftMs,
      currentTrack:
        state.currentTrack && duration > 0 && Math.abs((state.currentTrack.durationSec || 0) - duration) > 2
          ? { ...state.currentTrack, durationSec: Math.round(duration) }
          : state.currentTrack,
    }))
  },

  seekTo: (seconds) => {
    const { currentTrack } = get()
    if (!currentTrack) return
    const clamped = Math.max(0, Math.min(currentTrack.durationSec || 3600, seconds))
    const signal = { time: clamped, ts: Date.now() }
    set({ currentTime: clamped, seekSignal: signal, driftMs: 0 })
    get().broadcastToStage(signal)
  },

  seekBy: (deltaSec) => {
    const { currentTime, seekTo } = get()
    seekTo(currentTime + deltaSec)
  },

  setVolume: (vol) => {
    const clamped = Math.max(0, Math.min(100, vol))
    set({ volume: clamped, isMuted: clamped === 0 })
    get().broadcastToStage()
  },

  toggleMute: () => {
    set((state) => ({ isMuted: !state.isMuted }))
    get().broadcastToStage()
  },

  setPlaybackSpeed: (speed) => {
    set({ playbackSpeed: speed })
    get().broadcastToStage()
  },

  cycleRepeatMode: () => {
    set((state) => {
      const order = ['off', 'all', 'one']
      return { repeatMode: order[(order.indexOf(state.repeatMode) + 1) % order.length] }
    })
  },

  toggleShuffle: () =>
    set((state) => {
      const nextShuffled = !state.isShuffled
      if (!nextShuffled || state.queue.length < 2) return { isShuffled: nextShuffled }
      const copy = [...state.queue]
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
      }
      return { isShuffled: true, queue: copy }
    }),

  // --- Queue & Track Actions ---
  playTrack: (track) => {
    const { currentTrack, history } = get()
    const hasDeckB = Boolean(track.deckB)
    set({
      currentTrack: track,
      history: currentTrack ? [currentTrack, ...history.slice(0, 19)] : history,
      currentTime: 0,
      seekSignal: { time: 0, ts: Date.now() },
      isPlaying: true,
      syncOffsetMs: track.syncOffsetMs || 0,
      audioMode: 'karaoke',
      crossfade: 0,
      videoFeed: hasDeckB ? get().videoFeed : 'karaoke',
      driftMs: 0,
    })
    get().broadcastToStage()
  },

  playNext: () => {
    const { queue, currentTrack, repeatMode, history } = get()
    if (queue.length > 0) {
      const [next, ...rest] = queue
      const finalQueue = repeatMode === 'all' && currentTrack ? [...rest, currentTrack] : rest
      const hasDeckB = Boolean(next.deckB)
      set({
        currentTrack: next,
        queue: finalQueue,
        history: currentTrack ? [currentTrack, ...history.slice(0, 19)] : history,
        currentTime: 0,
        seekSignal: { time: 0, ts: Date.now() },
        isPlaying: true,
        syncOffsetMs: next.syncOffsetMs || 0,
        audioMode: 'karaoke',
        crossfade: 0,
        videoFeed: hasDeckB ? get().videoFeed : 'karaoke',
        driftMs: 0,
      })
    } else if (repeatMode !== 'off' && currentTrack) {
      const replaySignal = { time: 0, ts: Date.now() }
      set({ currentTime: 0, seekSignal: replaySignal, isPlaying: true })
      get().broadcastToStage(replaySignal)
      return
    } else {
      set({ isPlaying: false })
    }
    get().broadcastToStage()
  },

  addToQueue: (track) => {
    set((state) => ({
      queue: [
        ...state.queue,
        {
          ...track,
          queueUid: `${track.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        },
      ],
    }))
    get().broadcastToStage()
  },

  addCustomUrlTrack: ({ title, artist, deckAId, deckBId, syncOffsetMs = 0 }) => {
    const newTrack = {
      id: `yt-${deckAId}`,
      title: title.trim() || `YouTube Karaoke (${deckAId})`,
      artist: artist.trim() || 'YouTube',
      category: 'YouTube',
      durationSec: 240,
      syncOffsetMs,
      thumbnail: `https://i.ytimg.com/vi/${deckAId}/mqdefault.jpg`,
      coverTone: 'radial-gradient(circle at 30% 25%, #e86b4a 0%, #4b2620 55%, #161312 100%)',
      deckA: {
        videoId: deckAId,
        title: `${title.trim() || deckAId} (Karaoke)`,
        channel: 'YouTube Direct',
        durationSec: 240,
        thumbnail: `https://i.ytimg.com/vi/${deckAId}/mqdefault.jpg`,
      },
      deckB: deckBId
        ? {
            videoId: deckBId,
            title: `${title.trim() || deckBId} (Original Vocal)`,
            channel: 'YouTube Direct',
            durationSec: 240,
            thumbnail: `https://i.ytimg.com/vi/${deckBId}/mqdefault.jpg`,
          }
        : null,
      lyrics: [
        { t: 0, text: title.trim() || 'Direct YouTube Stream' },
        { t: 8, text: 'Switch to Live YT mode in Mix & Sync to play real YouTube video' },
      ],
    }

    if (deckBId) {
      saveTrackPair({
        karaokeVideoId: deckAId,
        originalVideoId: deckBId,
        originalTitle: newTrack.deckB.title,
        originalChannel: 'YouTube Direct',
        originalDurationSec: 240,
        syncOffsetMs,
      }).then((savedPairs) => set({ savedPairs }))
    }

    set((state) => ({
      catalog: [newTrack, ...state.catalog.filter((t) => t.id !== newTrack.id)],
      queue: [...state.queue, { ...newTrack, queueUid: `${newTrack.id}-${Date.now()}` }],
      activeTab: 'queue',
    }))
    get().broadcastToStage()
    return newTrack
  },

  removeFromQueue: (index) => {
    set((state) => ({ queue: state.queue.filter((_, i) => i !== index) }))
    get().broadcastToStage()
  },

  playFromQueue: (index) => {
    const { queue, playTrack } = get()
    const item = queue[index]
    if (!item) return
    set({ queue: queue.filter((_, i) => i !== index) })
    playTrack(item)
  },

  clearQueue: () => {
    set({ queue: [] })
    get().broadcastToStage()
  },

  // --- Pairing Both Slots (Karaoke A + Original B + Swap) ---
  openPairingModal: (scope, trackId) =>
    set({ pairingTarget: { scope, trackId }, tuneOpen: false }),
  closePairingModal: () => set({ pairingTarget: null }),

  saveTrackSlots: async (trackId, { deckA, deckB, syncOffsetMs }) => {
    const patch = (t) => {
      if (!t || t.id !== trackId) return t
      const nextA = deckA || t.deckA
      const nextB = deckB === undefined ? t.deckB : deckB
      const nextOffset = syncOffsetMs ?? t.syncOffsetMs
      return {
        ...t,
        deckA: nextA,
        deckB: nextB,
        durationSec: nextA.durationSec || t.durationSec,
        syncOffsetMs: nextOffset,
      }
    }

    const state = get()
    const isCurrent = state.currentTrack?.id === trackId
    const updatedCurrent = patch(state.currentTrack)
    const targetAfter =
      updatedCurrent?.id === trackId
        ? updatedCurrent
        : state.queue.map(patch).find((t) => t.id === trackId) ||
          state.catalog.map(patch).find((t) => t.id === trackId) ||
          state.searchResults.map(patch).find((t) => t.id === trackId)

    set({
      currentTrack: updatedCurrent,
      queue: state.queue.map(patch),
      catalog: state.catalog.map(patch),
      searchResults: state.searchResults.map(patch),
      syncOffsetMs:
        isCurrent && syncOffsetMs !== undefined ? syncOffsetMs : state.syncOffsetMs,
      audioMode: isCurrent && !updatedCurrent?.deckB ? 'karaoke' : state.audioMode,
      crossfade: isCurrent && !updatedCurrent?.deckB ? 0 : state.crossfade,
      videoFeed: isCurrent && !updatedCurrent?.deckB ? 'karaoke' : state.videoFeed,
      pairingTarget: null,
    })

    if (targetAfter?.deckA?.videoId) {
      if (targetAfter.deckB?.videoId) {
        const savedPairs = await saveTrackPair({
          karaokeVideoId: targetAfter.deckA.videoId,
          originalVideoId: targetAfter.deckB.videoId,
          originalTitle: targetAfter.deckB.title,
          originalChannel: targetAfter.deckB.channel || 'YouTube',
          originalDurationSec: targetAfter.deckB.durationSec || targetAfter.durationSec || 240,
          syncOffsetMs: targetAfter.syncOffsetMs || 0,
        })
        set({ savedPairs })
      } else {
        const savedPairs = await deleteTrackPair(targetAfter.deckA.videoId)
        set({ savedPairs })
      }
    }

    get().broadcastToStage()
  },

  // --- Multi-Window Stage TV Projector ---
  setScreenMode: (mode) => {
    set({ screenMode: mode })
  },

  toggleProjector: async () => {
    const next = !get().isProjecting
    if (next) {
      await openStageWindow()
      set({ isProjecting: true, screenMode: 'controller' })
      // Give the new Tauri window a brief moment to mount, then push initial deck snapshot
      setTimeout(() => get().broadcastToStage(), 450)
      setTimeout(() => get().broadcastToStage(), 1200)
    } else {
      await closeStageWindow()
      set({ isProjecting: false, screenMode: 'booth' })
    }
  },

  handleStageWindowClosed: () => {
    set({ isProjecting: false, screenMode: 'booth' })
  },

  broadcastToStage: (explicitSeek = null) => {
    const s = get()
    if (!s.isProjecting || !isTauriRuntime()) return
    syncDeckToStage({
      currentTrack: s.currentTrack,
      upNext: s.queue[0] || null,
      audioMode: s.audioMode,
      crossfade: s.crossfade,
      syncOffsetMs: s.syncOffsetMs,
      videoFeed: s.videoFeed,
      useLiveEmbed: s.useLiveEmbed,
      isPlaying: s.isPlaying,
      volume: s.volume,
      isMuted: s.isMuted,
      playbackSpeed: s.playbackSpeed,
      seekSignal: explicitSeek || null,
    })
  },

  hydrateFromStageSync: (snapshot) => {
    if (!snapshot) return
    set((state) => ({
      currentTrack: snapshot.currentTrack ?? state.currentTrack,
      queue: snapshot.upNext ? [snapshot.upNext] : [],
      audioMode: snapshot.audioMode ?? state.audioMode,
      crossfade: snapshot.crossfade ?? state.crossfade,
      syncOffsetMs: snapshot.syncOffsetMs ?? state.syncOffsetMs,
      videoFeed: snapshot.videoFeed ?? state.videoFeed,
      useLiveEmbed: snapshot.useLiveEmbed ?? state.useLiveEmbed,
      isPlaying: snapshot.isPlaying ?? state.isPlaying,
      volume: snapshot.volume ?? state.volume,
      isMuted: snapshot.isMuted ?? state.isMuted,
      playbackSpeed: snapshot.playbackSpeed ?? state.playbackSpeed,
      seekSignal: snapshot.seekSignal ?? state.seekSignal,
    }))
  },

  // --- UI Filters ---
  setActiveTab: (tab) => set({ activeTab: tab }),
  setSearchQuery: (q) => set({ searchQuery: q, activeTab: q.trim() ? 'catalog' : get().activeTab }),
  setSelectedCategory: (cat) => set({ selectedCategory: cat }),
  setShowShortcuts: (show) => set({ showShortcuts: show, ...(show ? { tuneOpen: false } : {}) }),
  setTuneOpen: (open) => set({ tuneOpen: open }),
}))

export default useDeckStore
