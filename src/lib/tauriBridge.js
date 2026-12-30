import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

const STORAGE_FALLBACK_KEY = 'ytka-v2-saved-pairs'

export function isTauriRuntime() {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__)
}

export function hasLiveBackend() {
  if (typeof window === 'undefined') return false
  if (isTauriRuntime()) return true
  return window.location.protocol === 'http:' || window.location.protocol === 'https:'
}

export function isStageWindow() {
  return typeof window !== 'undefined' && window.location.hash.includes('stage')
}

export async function openStageWindow() {
  if (!isTauriRuntime()) return true
  return invoke('open_stage_window')
}

export async function closeStageWindow() {
  if (!isTauriRuntime()) return false
  return invoke('close_stage_window')
}

export async function syncDeckToStage(payload) {
  if (!isTauriRuntime()) return
  try {
    await invoke('sync_deck_to_stage', { payload })
  } catch (err) {
    console.warn('[tauriBridge] sync_deck_to_stage failed:', err)
  }
}

export async function syncTimeToController(payload) {
  if (!isTauriRuntime()) return
  try {
    await invoke('sync_time_to_controller', { payload })
  } catch (err) {
    console.warn('[tauriBridge] sync_time_to_controller failed:', err)
  }
}

export async function requestStageSync() {
  if (!isTauriRuntime()) return
  try {
    await invoke('request_stage_sync')
  } catch (err) {
    console.warn('[tauriBridge] request_stage_sync failed:', err)
  }
}

export async function notifyTrackEnded() {
  if (!isTauriRuntime()) return
  try {
    await invoke('notify_track_ended')
  } catch (err) {
    console.warn('[tauriBridge] notify_track_ended failed:', err)
  }
}

export async function listenTauriEvent(eventName, handler) {
  if (!isTauriRuntime()) return () => {}
  return listen(eventName, (event) => handler(event.payload))
}

export async function loadSavedPairs() {
  if (!isTauriRuntime()) {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_FALLBACK_KEY) || '{}')
    } catch {
      return {}
    }
  }
  try {
    return await invoke('load_saved_pairs')
  } catch {
    return {}
  }
}

export async function saveTrackPair(pair) {
  if (!isTauriRuntime()) {
    const existing = await loadSavedPairs()
    const next = { ...existing, [pair.karaokeVideoId]: pair }
    try {
      localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(next))
    } catch {
      // ignore quota errors
    }
    return next
  }
  return invoke('save_track_pair', { pair })
}

export async function deleteTrackPair(karaokeVideoId) {
  if (!isTauriRuntime()) {
    const existing = await loadSavedPairs()
    const next = { ...existing }
    delete next[karaokeVideoId]
    try {
      localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
    return next
  }
  return invoke('delete_track_pair', { karaokeVideoId })
}

export async function searchAndPairYoutube(query, savedPairs = {}) {
  if (isTauriRuntime()) {
    return invoke('search_and_pair', { query, savedPairs })
  }
  if (!hasLiveBackend()) return null
  const res = await fetch('/api/search-and-pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, savedPairs }),
  })
  if (!res.ok) throw new Error(`Search failed (${res.status})`)
  return res.json()
}

export async function searchYoutubeSingle(query, mode = 'original') {
  if (isTauriRuntime()) {
    return invoke('search_youtube_single', { query, mode })
  }
  if (!hasLiveBackend()) return []
  const res = await fetch('/api/search-single', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, mode }),
  })
  if (!res.ok) throw new Error(`Search failed (${res.status})`)
  return res.json()
}

export function parseYoutubeId(input) {
  if (!input || typeof input !== 'string') return null
  const trimmed = input.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').split('/')[0]
      return id && id.length === 11 ? id : null
    }
    const v = url.searchParams.get('v')
    if (v && v.length === 11) return v
    const match = url.pathname.match(/\/(embed|shorts|live)\/([a-zA-Z0-9_-]{11})/)
    if (match) return match[2]
  } catch {
    return null
  }
  return null
}
