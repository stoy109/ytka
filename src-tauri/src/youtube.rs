use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoCandidate {
    pub video_id: String,
    pub title: String,
    pub channel: String,
    pub duration_sec: u32,
    pub thumbnail: String,
    pub is_official_audio: bool,
    pub hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairedSearchResult {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub category: String,
    pub duration_sec: u32,
    pub sync_offset_ms: i32,
    pub thumbnail: String,
    pub deck_a: VideoCandidate,
    pub deck_b: Option<VideoCandidate>,
    pub original_candidates: Vec<VideoCandidate>,
}

const PIPED_FALLBACKS: &[&str] = &[
    "https://api.piped.private.coffee",
    "https://pipedapi.kavin.rocks",
    "https://pipedapi.adminforge.de",
];

fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(9))
        .user_agent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))
}

fn parse_duration_text(text: &str) -> u32 {
    let parts: Vec<u32> = text
        .trim()
        .split(':')
        .filter_map(|p| p.parse::<u32>().ok())
        .collect();
    match parts.as_slice() {
        [m, s] => m * 60 + s,
        [h, m, s] => h * 3600 + m * 60 + s,
        _ => 0,
    }
}

fn clean_base_query(query: &str) -> String {
    let lowered = query.to_lowercase();
    let strip_words = [
        "karaoke",
        "no vocal",
        "minus one",
        "instrumental",
        "lyrics",
        "lirik",
        "official audio",
        "official video",
    ];
    let mut cleaned = lowered;
    for w in strip_words {
        cleaned = cleaned.replace(w, " ");
    }
    let compact: Vec<&str> = cleaned.split_whitespace().collect();
    if compact.is_empty() {
        query.trim().to_string()
    } else {
        compact.join(" ")
    }
}

fn parse_song_title_and_artist(raw_title: &str, fallback_channel: &str) -> (String, String) {
    let primary_segment = raw_title
        .split("||")
        .next()
        .unwrap_or(raw_title)
        .split('|')
        .next()
        .unwrap_or(raw_title);

    let mut clean = primary_segment.to_string();
    for tag in [
        "(Karaoke Version)",
        "(KARAOKE VERSION)",
        "(Karaoke)",
        "[Karaoke]",
        "(Karaoke No Vocal)",
        "(Karaoke/No Vocal)",
        "(Official Audio)",
        "(Official Music Video)",
        "(Official Video)",
        "(Lyrics)",
        "(Lirik)",
        "WITH LYRICS",
        "Karaoke Version",
        "KARAOKE VERSION",
        "KARAOKE",
        "Karaoke",
        "LIRIK",
        "Lirik",
        "No Vocal",
        "Minus One",
        "Instrumental",
    ] {
        clean = clean.replace(tag, " ");
    }

    let clean = clean
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim_matches(|c| matches!(c, '-' | '–' | '|' | '•' | '+' | '/' | ' '))
        .to_string();

    let split_pair = clean.split_once(" - ").or_else(|| clean.split_once(" – "));

    if let Some((left, right)) = split_pair {
        let artist = left
            .trim()
            .trim_matches(|c| matches!(c, '-' | '–' | '|' | '•' | '+' | ' '))
            .to_string();
        let title = right
            .trim()
            .trim_matches(|c| matches!(c, '-' | '–' | '|' | '•' | '+' | ' '))
            .to_string();
        if !title.is_empty() && !artist.is_empty() {
            return (title, artist);
        }
    }

    let artist = fallback_channel.replace(" - Topic", "").trim().to_string();
    let title = if clean.is_empty() {
        raw_title.trim().to_string()
    } else {
        clean
    };
    (title, artist)
}

fn score_karaoke_candidate(v: &VideoCandidate, base_query: &str) -> i32 {
    let t = v.title.to_lowercase();
    let c = v.channel.to_lowercase();
    let mut score = 0;

    for token in base_query.to_lowercase().split_whitespace().filter(|w| w.len() >= 2) {
        if t.contains(token) {
            score += 35;
        }
    }
    if t.contains("karaoke") || c.contains("karaoke") {
        score += 45;
    }
    if t.contains("instrumental") || t.contains("no vocal") || t.contains("minus one") {
        score += 15;
    }
    if t.contains("lyric") || t.contains("lirik") {
        score += 8;
    }
    if c.contains("karaoke music") || c.contains("zoom karaoke") || c.contains("capleo") || c.contains("karafun") {
        score += 15;
    }
    // Sing King frequently disables third-party iframe embeds (YouTube Error 150)
    if c.contains("sing king") {
        score -= 15;
    }
    if v.duration_sec < 70 || v.duration_sec > 720 {
        score -= 50;
    }
    if t.contains("#shorts") || t.contains("reaction") || t.contains("1 hour") || t.contains("sped up") || t.contains("slowed") {
        score -= 80;
    }
    score
}

fn score_original_candidate(v: &VideoCandidate, target_duration_sec: u32) -> i32 {
    let t = v.title.to_lowercase();
    let c = v.channel.to_lowercase();
    let mut score = 0;

    // Strongly prefer YouTube Auto-Generated "- Topic" / Official Audio (minimal intro mismatch!)
    if c.ends_with("- topic") || t.contains("official audio") || t.contains("audio)") {
        score += 70;
    }
    if t.contains("official music video") || t.contains("official video") || c.contains("vevo") || c.contains("official") {
        score += 35;
    }
    if t.contains("lyric video") || t.contains("official lyric") {
        score += 30;
    }

    // Penalize non-original / karaoke / altered versions
    if t.contains("karaoke") || t.contains("instrumental") || t.contains("no vocal") || t.contains("minus one") {
        score -= 120;
    }
    if t.contains("cover") || t.contains("reaction") || t.contains("remix") || t.contains("sped up") || t.contains("slowed") || t.contains("8d") || t.contains("live") {
        score -= 45;
    }
    if v.duration_sec < 70 || v.duration_sec > 720 {
        score -= 60;
    }

    // Reward close duration match with the karaoke track
    if target_duration_sec > 0 && v.duration_sec > 0 {
        let diff = (v.duration_sec as i32 - target_duration_sec as i32).abs();
        if diff <= 6 {
            score += 40;
        } else if diff <= 15 {
            score += 20;
        } else if diff > 45 {
            score -= 25;
        }
    }

    score
}

fn extract_text(val: &Value) -> String {
    if let Some(simple) = val.get("simpleText").and_then(|v| v.as_str()) {
        return simple.to_string();
    }
    if let Some(runs) = val.get("runs").and_then(|v| v.as_array()) {
        return runs
            .iter()
            .filter_map(|r| r.get("text").and_then(|t| t.as_str()))
            .collect::<Vec<_>>()
            .join("");
    }
    String::new()
}

fn collect_video_renderers(node: &Value, out: &mut Vec<VideoCandidate>) {
    match node {
        Value::Object(map) => {
            if let Some(vr) = map.get("videoRenderer") {
                if let Some(video_id) = vr.get("videoId").and_then(|v| v.as_str()) {
                    let title = vr.get("title").map(extract_text).unwrap_or_default();
                    let channel = vr
                        .get("ownerText")
                        .or_else(|| vr.get("longBylineText"))
                        .map(extract_text)
                        .unwrap_or_else(|| "YouTube".to_string());
                    let dur_text = vr.get("lengthText").map(extract_text).unwrap_or_default();
                    let duration_sec = parse_duration_text(&dur_text);

                    // Skip livestreams (no lengthText) or empty titles
                    if !title.is_empty() && duration_sec > 0 {
                        let t_low = title.to_lowercase();
                        let c_low = channel.to_lowercase();
                        let is_official_audio =
                            c_low.ends_with("- topic") || t_low.contains("official audio");
                        let hint = if is_official_audio {
                            "Best sync".to_string()
                        } else if t_low.contains("lyric") {
                            "Good sync".to_string()
                        } else if t_low.contains("music video") || t_low.contains("official video") {
                            "May have intro".to_string()
                        } else {
                            "YouTube".to_string()
                        };

                        out.push(VideoCandidate {
                            video_id: video_id.to_string(),
                            title,
                            channel,
                            duration_sec,
                            thumbnail: format!("https://i.ytimg.com/vi/{}/mqdefault.jpg", video_id),
                            is_official_audio,
                            hint,
                        });
                    }
                }
            }
            for (_, v) in map {
                collect_video_renderers(v, out);
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_video_renderers(item, out);
            }
        }
        _ => {}
    }
}

async fn search_innertube(client: &Client, query: &str) -> Result<Vec<VideoCandidate>, String> {
    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB",
                "clientVersion": "2.20250201.00.00",
                "hl": "en",
                "gl": "ID"
            }
        },
        "query": query
    });

    let res = client
        .post("https://www.youtube.com/youtubei/v1/search?prettyPrint=false")
        .header("Content-Type", "application/json")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("InnerTube request failed: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("InnerTube status {}", res.status()));
    }

    let body: Value = res
        .json()
        .await
        .map_err(|e| format!("InnerTube JSON parse error: {}", e))?;

    let mut videos = Vec::new();
    collect_video_renderers(&body, &mut videos);

    // Deduplicate by video_id preserving order
    let mut seen = std::collections::HashSet::new();
    videos.retain(|v| seen.insert(v.video_id.clone()));
    Ok(videos)
}

async fn search_piped_fallback(client: &Client, query: &str) -> Result<Vec<VideoCandidate>, String> {
    let encoded = urlencoding::encode(query);
    for instance in PIPED_FALLBACKS {
        let url = format!("{}/search?q={}&filter=videos", instance, encoded);
        if let Ok(resp) = client.get(&url).send().await {
            if !resp.status().is_success() {
                continue;
            }
            if let Ok(body) = resp.json::<Value>().await {
                if let Some(items) = body.get("items").and_then(|v| v.as_array()) {
                    let mut out = Vec::new();
                    for item in items {
                        if item.get("type").and_then(|t| t.as_str()) != Some("stream") {
                            continue;
                        }
                        let raw_url = item.get("url").and_then(|u| u.as_str()).unwrap_or("");
                        let video_id = raw_url
                            .split("v=")
                            .nth(1)
                            .map(|s| s.split('&').next().unwrap_or(s))
                            .unwrap_or("")
                            .to_string();
                        if video_id.len() != 11 {
                            continue;
                        }
                        let title = item
                            .get("title")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        let channel = item
                            .get("uploaderName")
                            .and_then(|v| v.as_str())
                            .unwrap_or("YouTube")
                            .to_string();
                        let duration_sec = item
                            .get("duration")
                            .and_then(|v| v.as_u64())
                            .unwrap_or(0) as u32;
                        if title.is_empty() || duration_sec == 0 {
                            continue;
                        }
                        let is_official_audio = channel.to_lowercase().ends_with("- topic")
                            || title.to_lowercase().contains("official audio");
                        out.push(VideoCandidate {
                            video_id: video_id.clone(),
                            title,
                            channel,
                            duration_sec,
                            thumbnail: format!("https://i.ytimg.com/vi/{}/mqdefault.jpg", video_id),
                            is_official_audio,
                            hint: if is_official_audio {
                                "Best sync".to_string()
                            } else {
                                "YouTube".to_string()
                            },
                        });
                    }
                    if !out.is_empty() {
                        return Ok(out);
                    }
                }
            }
        }
    }
    Err("All YouTube search providers failed".to_string())
}

async fn search_raw(client: &Client, query: &str) -> Result<Vec<VideoCandidate>, String> {
    match search_innertube(client, query).await {
        Ok(list) if !list.is_empty() => Ok(list),
        _ => search_piped_fallback(client, query).await,
    }
}

#[tauri::command]
pub async fn search_youtube_single(
    query: String,
    mode: String,
) -> Result<Vec<VideoCandidate>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let client = build_client()?;
    let base = clean_base_query(trimmed);

    let search_q = if mode == "karaoke" {
        format!("{} karaoke", base)
    } else if mode == "original" {
        format!("{} official audio", base)
    } else {
        trimmed.to_string()
    };

    let mut items = search_raw(&client, &search_q).await?;
    if mode == "karaoke" {
        items.sort_by_key(|v| -score_karaoke_candidate(v, &base));
    } else if mode == "original" {
        items.sort_by_key(|v| -score_original_candidate(v, 0));
    }
    items.truncate(12);
    Ok(items)
}

#[tauri::command]
pub async fn search_and_pair(
    query: String,
    saved_pairs: std::collections::HashMap<String, crate::storage::SavedPair>,
) -> Result<Vec<PairedSearchResult>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let client = build_client()?;
    let base = clean_base_query(trimmed);

    let karaoke_q = format!("{} karaoke", base);
    let original_q = format!("{} official audio", base);

    let (karaoke_res, original_res) = tokio::join!(
        search_raw(&client, &karaoke_q),
        search_raw(&client, &original_q)
    );

    let mut karaoke_list = karaoke_res?;
    karaoke_list.sort_by_key(|v| -score_karaoke_candidate(v, &base));
    karaoke_list.truncate(14);

    let mut original_pool = original_res.unwrap_or_default();
    original_pool.sort_by_key(|v| -score_original_candidate(v, 0));
    original_pool.truncate(8);

    let results = karaoke_list
        .into_iter()
        .map(|k| {
            let (clean_title, clean_artist) = parse_song_title_and_artist(&k.title, &k.channel);

            // Check if the user already saved a custom Original pair + sync offset for this Karaoke video
            if let Some(saved) = saved_pairs.get(&k.video_id) {
                let saved_b = VideoCandidate {
                    video_id: saved.original_video_id.clone(),
                    title: saved.original_title.clone(),
                    channel: saved.original_channel.clone(),
                    duration_sec: saved.original_duration_sec,
                    thumbnail: format!(
                        "https://i.ytimg.com/vi/{}/mqdefault.jpg",
                        saved.original_video_id
                    ),
                    is_official_audio: true,
                    hint: "Saved pair".to_string(),
                };
                return PairedSearchResult {
                    id: format!("yt-{}", k.video_id),
                    title: clean_title,
                    artist: clean_artist,
                    category: "YouTube".to_string(),
                    duration_sec: k.duration_sec,
                    sync_offset_ms: saved.sync_offset_ms,
                    thumbnail: k.thumbnail.clone(),
                    deck_a: k,
                    deck_b: Some(saved_b),
                    original_candidates: original_pool.clone(),
                };
            }

            // Pick best matching Original Vocal candidate by score + closest duration
            let mut ranked_orig = original_pool.clone();
            ranked_orig.sort_by_key(|o| -score_original_candidate(o, k.duration_sec));
            let best_orig = ranked_orig
                .first()
                .filter(|o| score_original_candidate(o, k.duration_sec) > -20)
                .cloned();

            PairedSearchResult {
                id: format!("yt-{}", k.video_id),
                title: clean_title,
                artist: clean_artist,
                category: "YouTube".to_string(),
                duration_sec: k.duration_sec,
                sync_offset_ms: 0,
                thumbnail: k.thumbnail.clone(),
                deck_a: k,
                deck_b: best_orig,
                original_candidates: ranked_orig.into_iter().take(5).collect(),
            }
        })
        .collect();

    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_video(title: &str, channel: &str, duration_sec: u32) -> VideoCandidate {
        VideoCandidate {
            video_id: "abcdefghijk".to_string(),
            title: title.to_string(),
            channel: channel.to_string(),
            duration_sec,
            thumbnail: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg".to_string(),
            is_official_audio: channel.ends_with("- Topic"),
            hint: "YouTube".to_string(),
        }
    }

    #[test]
    fn parses_durations() {
        assert_eq!(parse_duration_text("3:35"), 215);
        assert_eq!(parse_duration_text("1:02:05"), 3725);
        assert_eq!(parse_duration_text("invalid"), 0);
    }

    #[test]
    fn cleans_karaoke_titles() {
        let (title, artist) = parse_song_title_and_artist(
            "TULUS - MONOKROM LIRIK + KARAOKE || ORIGINAL TONE",
            "Karaoke Channel",
        );
        assert_eq!(artist, "TULUS");
        assert_eq!(title, "MONOKROM");
    }

    #[test]
    fn prefers_query_match_and_embed_friendly_karaoke() {
        let matching = sample_video("Tulus - Monokrom (Karaoke Version)", "Karaoke Music", 215);
        let off_topic = sample_video("Tulus - Jatuh Suka (Karaoke No Vocal)", "Sing King", 215);
        assert!(
            score_karaoke_candidate(&matching, "Tulus Monokrom")
                > score_karaoke_candidate(&off_topic, "Tulus Monokrom")
        );
    }

    #[test]
    fn prefers_official_audio_over_karaoke_for_original_slot() {
        let official = sample_video("Monokrom", "Tulus - Topic", 215);
        let karaoke = sample_video("Tulus - Monokrom (Karaoke)", "Karaoke Music", 215);
        assert!(score_original_candidate(&official, 215) > score_original_candidate(&karaoke, 215));
    }
}
