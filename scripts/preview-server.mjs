import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.resolve(__dirname, '../dist')
const PORT = Number(process.env.PORT || 4173)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
}

function parseDurationText(text = '') {
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n))
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return 0
}

function cleanBaseQuery(query) {
  let q = query.toLowerCase()
  for (const w of [
    'karaoke',
    'no vocal',
    'minus one',
    'instrumental',
    'lyrics',
    'lirik',
    'official audio',
    'official video',
  ]) {
    q = q.replaceAll(w, ' ')
  }
  const out = q.trim().replace(/\s+/g, ' ')
  return out || query.trim()
}

function parseSongTitleAndArtist(rawTitle, fallbackChannel) {
  let clean = rawTitle.split('||')[0].split('|')[0]
  for (const tag of [
    '(Karaoke Version)',
    '(KARAOKE VERSION)',
    '(Karaoke)',
    '[Karaoke]',
    '(Karaoke No Vocal)',
    '(Karaoke/No Vocal)',
    '(Official Audio)',
    '(Official Music Video)',
    '(Official Video)',
    '(Lyrics)',
    '(Lirik)',
    'WITH LYRICS',
    'Karaoke Version',
    'KARAOKE VERSION',
    'KARAOKE',
    'Karaoke',
    'LIRIK',
    'Lirik',
    'No Vocal',
    'Minus One',
    'Instrumental',
  ]) {
    clean = clean.replaceAll(tag, ' ')
  }
  clean = clean.replace(/\s+/g, ' ').replace(/^[\s\-–|•+/]+|[\s\-–|•+/]+$/g, '')
  const sep = clean.includes(' - ') ? ' - ' : clean.includes(' – ') ? ' – ' : null
  if (sep) {
    const [left, ...rest] = clean.split(sep)
    const artist = left.trim().replace(/^[\s\-–|•+]+|[\s\-–|•+]+$/g, '')
    const title = rest.join(sep).trim().replace(/^[\s\-–|•+]+|[\s\-–|•+]+$/g, '')
    if (artist && title) return { title, artist }
  }
  return {
    title: clean || rawTitle.trim(),
    artist: fallbackChannel.replace(' - Topic', '').trim() || 'YouTube',
  }
}

function scoreKaraoke(v, baseQuery = '') {
  const t = v.title.toLowerCase()
  const c = v.channel.toLowerCase()
  let s = 0
  for (const token of baseQuery.toLowerCase().split(/\s+/).filter((w) => w.length >= 2)) {
    if (t.includes(token)) s += 35
  }
  if (t.includes('karaoke') || c.includes('karaoke')) s += 45
  if (t.includes('instrumental') || t.includes('no vocal') || t.includes('minus one')) s += 15
  if (t.includes('lyric') || t.includes('lirik')) s += 8
  if (c.includes('karaoke music') || c.includes('zoom karaoke') || c.includes('capleo') || c.includes('karafun')) s += 15
  if (c.includes('sing king')) s -= 15
  if (v.durationSec < 70 || v.durationSec > 720) s -= 50
  if (t.includes('#shorts') || t.includes('reaction') || t.includes('1 hour') || t.includes('sped up') || t.includes('slowed')) s -= 80
  return s
}

function scoreOriginal(v, targetDurationSec = 0) {
  const t = v.title.toLowerCase()
  const c = v.channel.toLowerCase()
  let s = 0
  if (c.endsWith('- topic') || t.includes('official audio') || t.includes('audio)')) s += 70
  if (t.includes('official music video') || t.includes('official video') || c.includes('vevo') || c.includes('official')) s += 35
  if (t.includes('lyric video') || t.includes('official lyric')) s += 30
  if (t.includes('karaoke') || t.includes('instrumental') || t.includes('no vocal') || t.includes('minus one')) s -= 120
  if (t.includes('cover') || t.includes('reaction') || t.includes('remix') || t.includes('sped up') || t.includes('slowed') || t.includes('live')) s -= 45
  if (v.durationSec < 70 || v.durationSec > 720) s -= 60
  if (targetDurationSec > 0 && v.durationSec > 0) {
    const diff = Math.abs(v.durationSec - targetDurationSec)
    if (diff <= 6) s += 40
    else if (diff <= 15) s += 20
    else if (diff > 45) s -= 25
  }
  return s
}

async function searchInnerTube(query) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250201.00.00',
          hl: 'en',
          gl: 'ID',
        },
      },
      query,
    }),
  })
  if (!res.ok) throw new Error(`YouTube search HTTP ${res.status}`)
  const data = await res.json()
  const out = []
  const seen = new Set()

  function walk(node) {
    if (!node || typeof node !== 'object') return
    if (node.videoRenderer?.videoId) {
      const vr = node.videoRenderer
      const videoId = vr.videoId
      const title =
        vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || ''
      const channel =
        vr.ownerText?.runs?.map((r) => r.text).join('') ||
        vr.longBylineText?.runs?.map((r) => r.text).join('') ||
        'YouTube'
      const durText = vr.lengthText?.simpleText || ''
      const durationSec = parseDurationText(durText)
      if (title && durationSec > 0 && !seen.has(videoId)) {
        seen.add(videoId)
        const tl = title.toLowerCase()
        const cl = channel.toLowerCase()
        const isOfficialAudio = cl.endsWith('- topic') || tl.includes('official audio')
        const hint = isOfficialAudio
          ? 'Best sync'
          : tl.includes('lyric')
            ? 'Good sync'
            : tl.includes('music video') || tl.includes('official video')
              ? 'May have intro'
              : 'YouTube'
        out.push({
          videoId,
          title,
          channel,
          durationSec,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          isOfficialAudio,
          hint,
        })
      }
    }
    for (const val of Object.values(node)) walk(val)
  }

  walk(data)
  return out
}

async function readJsonBody(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  return raw ? JSON.parse(raw) : {}
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`)

  // API: Live YouTube Dual-Query Search + Auto-Pair (mirrors src-tauri/src/youtube.rs)
  if (req.method === 'POST' && url.pathname === '/api/search-and-pair') {
    try {
      const { query = '', savedPairs = {} } = await readJsonBody(req)
      const trimmed = query.trim()
      if (!trimmed) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end('[]')
        return
      }
      const base = cleanBaseQuery(trimmed)
      const [karaokeRaw, originalRaw] = await Promise.all([
        searchInnerTube(`${base} karaoke`),
        searchInnerTube(`${base} official audio`).catch(() => []),
      ])

      const karaokeList = karaokeRaw
        .sort((a, b) => scoreKaraoke(b, base) - scoreKaraoke(a, base))
        .slice(0, 14)
      const originalPool = originalRaw
        .sort((a, b) => scoreOriginal(b, 0) - scoreOriginal(a, 0))
        .slice(0, 8)

      const results = karaokeList.map((k) => {
        const { title, artist } = parseSongTitleAndArtist(k.title, k.channel)
        const saved = savedPairs[k.videoId]
        if (saved) {
          return {
            id: `yt-${k.videoId}`,
            title,
            artist,
            category: 'YouTube',
            durationSec: k.durationSec,
            syncOffsetMs: saved.syncOffsetMs || 0,
            thumbnail: k.thumbnail,
            deckA: k,
            deckB: {
              videoId: saved.originalVideoId,
              title: saved.originalTitle,
              channel: saved.originalChannel,
              durationSec: saved.originalDurationSec,
              thumbnail: `https://i.ytimg.com/vi/${saved.originalVideoId}/mqdefault.jpg`,
              isOfficialAudio: true,
              hint: 'Saved pair',
            },
            originalCandidates: originalPool.slice(0, 5),
          }
        }

        const rankedOrig = [...originalPool].sort(
          (a, b) => scoreOriginal(b, k.durationSec) - scoreOriginal(a, k.durationSec)
        )
        const bestOrig =
          rankedOrig[0] && scoreOriginal(rankedOrig[0], k.durationSec) > -20
            ? rankedOrig[0]
            : null

        return {
          id: `yt-${k.videoId}`,
          title,
          artist,
          category: 'YouTube',
          durationSec: k.durationSec,
          syncOffsetMs: 0,
          thumbnail: k.thumbnail,
          deckA: k,
          deckB: bestOrig,
          originalCandidates: rankedOrig.slice(0, 5),
        }
      })

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(results))
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: err.message }))
    }
    return
  }

  // API: Single-slot live YouTube search (for 2-tab Edit Song Pair modal)
  if (req.method === 'POST' && url.pathname === '/api/search-single') {
    try {
      const { query = '', mode = 'original' } = await readJsonBody(req)
      const trimmed = query.trim()
      if (!trimmed) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end('[]')
        return
      }
      const base = cleanBaseQuery(trimmed)
      const searchQ =
        mode === 'karaoke'
          ? `${base} karaoke`
          : mode === 'original'
            ? `${base} official audio`
            : trimmed
      const items = await searchInnerTube(searchQ)
      if (mode === 'karaoke') items.sort((a, b) => scoreKaraoke(b) - scoreKaraoke(a))
      else if (mode === 'original') items.sort((a, b) => scoreOriginal(b, 0) - scoreOriginal(a, 0))
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(items.slice(0, 12)))
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: err.message }))
    }
    return
  }

  // Static production dist/ serving
  let reqPath = url.pathname === '/' ? '/index.html' : url.pathname
  const filePath = path.join(DIST_DIR, path.normalize(reqPath).replace(/^(\.\.[/\\])+/, ''))
  const resolved = fs.existsSync(filePath) && fs.statSync(filePath).isFile()
    ? filePath
    : path.join(DIST_DIR, 'index.html')

  const ext = path.extname(resolved)
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
  fs.createReadStream(resolved).pipe(res)
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`YTKA live server running on http://0.0.0.0:${PORT}`)
})
