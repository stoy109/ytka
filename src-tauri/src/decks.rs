use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::webview::WebviewBuilder;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl,
    WebviewWindowBuilder,
};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckBoundsPayload {
    pub window_label: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub visible: bool,
    pub video_feed: String, // "karaoke" | "pip" | "split" | "original"
    pub has_deck_b: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DeckTelemetry {
    pub current_time: f64,
    pub duration: f64,
    pub is_playing: bool,
    pub ended: bool,
    pub is_ad: bool,
    pub drift_ms: i64,
    pub ready_a: bool,
    pub ready_b: bool,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RawVideoState {
    #[serde(default)]
    time: f64,
    #[serde(default)]
    duration: f64,
    #[serde(default = "default_true")]
    paused: bool,
    #[serde(default)]
    ended: bool,
    #[serde(default)]
    is_ad: bool,
    #[serde(default)]
    ready: bool,
}

fn default_true() -> bool {
    true
}

/// Shared persistent browser data directory so YouTube Account login cookies
/// apply automatically to both Deck A (Karaoke) and Deck B (Original Vocal).
fn youtube_profile_dir(app: &AppHandle) -> PathBuf {
    let base = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("ytka"));
    let profile = base.join("youtube-profile");
    let _ = std::fs::create_dir_all(&profile);
    profile
}

fn deck_label(window_label: &str, deck: &str) -> String {
    format!("ytka-{}-{}", deck, window_label)
}

/// Initialization script injected into YouTube watch pages on Deck A & Deck B.
/// Strips all YouTube chrome/sidebar/comments so only the clean fullscreen `<video>`
/// remains, disables native autoplay, auto-skips ads, and applies initial gain/mute
/// immediately before the first audio frame plays.
fn build_youtube_init_script(
    initial_volume: f64,
    initial_muted: bool,
    initial_playing: bool,
) -> String {
    let vol = initial_volume.clamp(0.0, 1.0);
    let muted_js = if initial_muted { "true" } else { "false" };
    let auto_pause_js = if initial_playing { "false" } else { "true" };
    format!(
        r#"
(function() {{
  if (window.__ytkaInitDone) return;
  window.__ytkaInitDone = true;
  window.__ytkaVol = {vol};
  window.__ytkaMuted = {muted_js};
  window.__ytkaRate = 1.0;
  window.__ytkaAutoPause = {auto_pause_js};

  const CSS = `
    html, body {{
      overflow: hidden !important;
      background: #070706 !important;
      margin: 0 !important;
      padding: 0 !important;
    }}
    #masthead-container, ytd-masthead, #masthead,
    #secondary, #related, #below, #comments, #info, #meta,
    #above-the-fold, #actions, #menu, #cinematics, #cinematics-renderer,
    ytd-watch-next-secondary-results-renderer, ytd-comments,
    ytd-popup-container, tp-yt-paper-dialog,
    .ytp-chrome-top, .ytp-chrome-bottom, .ytp-gradient-top, .ytp-gradient-bottom,
    .ytp-pause-overlay, .ytp-ce-element, .ytp-cards-teaser, .ytp-cards-button,
    .ytp-endscreen-content, .html5-endscreen, .ytp-watermark, .ytp-youtube-button,
    .ytp-bezel, .ytp-cued-thumbnail-overlay, .ytp-paid-content-overlay,
    .ytp-autonav-overlay, .ytp-suggestion-set, ytd-consent-bump-v2-lightbox {{
      display: none !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }}
    #player, #player-container, #player-container-outer, #player-container-inner,
    #ytd-player, #container, .html5-video-player, .html5-video-container {{
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #070706 !important;
      z-index: 9999 !important;
    }}
    video, .html5-main-video {{
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      left: 0 !important;
      top: 0 !important;
      object-fit: contain !important;
      background: #070706 !important;
      display: block !important;
      visibility: visible !important;
      opacity: 1 !important;
    }}
  `;

  function injectStyle() {{
    if (document.getElementById('ytka-clean-style')) return;
    const style = document.createElement('style');
    style.id = 'ytka-clean-style';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }}

  function enforceAudioAndClean() {{
    injectStyle();
    const v = document.querySelector('video');
    if (v) {{
      if (typeof window.__ytkaVol === 'number') v.volume = window.__ytkaVol;
      if (typeof window.__ytkaMuted === 'boolean') v.muted = window.__ytkaMuted;
      if (typeof window.__ytkaRate === 'number' && v.playbackRate !== window.__ytkaRate) {{
        v.playbackRate = window.__ytkaRate;
      }}
      if (window.__ytkaAutoPause && !v.paused) {{
        v.pause();
      }}
    }}
    // Disable YouTube native autonav so YTKA queue controls next track
    const autonav = document.querySelector('.ytp-autonav-toggle-button');
    if (autonav && autonav.getAttribute('aria-checked') === 'true') {{
      autonav.click();
    }}
    // Auto-skip ads if user is not on YouTube Premium
    const skip = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button');
    if (skip) skip.click();
  }}

  if (document.readyState === 'loading') {{
    document.addEventListener('DOMContentLoaded', enforceAudioAndClean, {{ once: true }});
  }} else {{
    enforceAudioAndClean();
  }}

  setInterval(enforceAudioAndClean, 450);
}})();
"#
    )
}

fn ensure_deck_webview(
    app: &AppHandle,
    window_label: &str,
    deck: &str,
    video_id: &str,
    initial_volume: f64,
    initial_muted: bool,
    initial_playing: bool,
) -> Result<Webview, String> {
    let label = deck_label(window_label, deck);
    let url_str = format!("https://www.youtube.com/watch?v={}", video_id);
    let parsed_url = Url::parse(&url_str).map_err(|e| format!("Invalid YouTube URL: {}", e))?;

    if let Some(existing) = app.get_webview(&label) {
        let vol = initial_volume.clamp(0.0, 1.0);
        let muted = if initial_muted { "true" } else { "false" };
        let auto_pause = if initial_playing { "false" } else { "true" };
        let _ = existing.eval(format!(
            "window.__ytkaVol = {vol}; window.__ytkaMuted = {muted}; window.__ytkaAutoPause = {auto_pause}; const v = document.querySelector('video'); if (v) {{ v.volume = {vol}; v.muted = {muted}; }}"
        ));
        existing
            .navigate(parsed_url)
            .map_err(|e| format!("Failed to navigate {}: {}", label, e))?;
        return Ok(existing);
    }

    let window = app
        .get_window(window_label)
        .ok_or_else(|| format!("Parent window '{}' not found", window_label))?;

    let profile = youtube_profile_dir(app);
    let init_script = build_youtube_init_script(initial_volume, initial_muted, initial_playing);

    let builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed_url))
        .data_directory(profile)
        .initialization_script(init_script);

    // Create off-size initially; frontend immediately positions it via sync_deck_bounds
    let wv = window
        .add_child(
            builder,
            LogicalPosition::new(0.0, 0.0),
            LogicalSize::new(320.0, 180.0),
        )
        .map_err(|e| format!("Failed to create native child webview '{}': {}", label, e))?;

    if initial_muted && deck == "b" {
        let _ = wv.hide();
    }

    Ok(wv)
}

#[tauri::command]
pub fn load_native_decks(
    app: AppHandle,
    window_label: String,
    video_a_id: String,
    video_b_id: Option<String>,
    vol_a: f64,
    vol_b: f64,
    auto_play: Option<bool>,
) -> Result<(), String> {
    let should_play = auto_play.unwrap_or(true);
    let _ = ensure_deck_webview(
        &app,
        &window_label,
        "a",
        &video_a_id,
        vol_a,
        vol_a <= 0.001,
        should_play,
    )?;

    let label_b = deck_label(&window_label, "b");
    if let Some(vid_b) = video_b_id.filter(|s| !s.trim().is_empty()) {
        let _ = ensure_deck_webview(
            &app,
            &window_label,
            "b",
            &vid_b,
            vol_b,
            vol_b <= 0.001,
            should_play,
        )?;
    } else if let Some(wv_b) = app.get_webview(&label_b) {
        let _ = wv_b.eval(
            "window.__ytkaAutoPause = true; const v = document.querySelector('video'); if (v) { v.pause(); v.muted = true; }",
        );
        let _ = wv_b.hide();
    }

    Ok(())
}

#[tauri::command]
pub fn sync_deck_bounds(app: AppHandle, bounds: DeckBoundsPayload) -> Result<(), String> {
    let wv_a = app.get_webview(&deck_label(&bounds.window_label, "a"));
    let wv_b = app.get_webview(&deck_label(&bounds.window_label, "b"));

    if !bounds.visible || bounds.width < 40.0 || bounds.height < 40.0 {
        if let Some(a) = wv_a {
            let _ = a.hide();
        }
        if let Some(b) = wv_b {
            let _ = b.hide();
        }
        return Ok(());
    }

    let mode = if bounds.has_deck_b {
        bounds.video_feed.as_str()
    } else {
        "karaoke"
    };

    match mode {
        "split" => {
            let half_w = (bounds.width - 2.0).max(40.0) / 2.0;
            if let Some(a) = wv_a {
                let _ = a.set_position(LogicalPosition::new(bounds.x, bounds.y));
                let _ = a.set_size(LogicalSize::new(half_w, bounds.height));
                let _ = a.show();
            }
            if let Some(b) = wv_b {
                let _ = b.set_position(LogicalPosition::new(bounds.x + half_w + 2.0, bounds.y));
                let _ = b.set_size(LogicalSize::new(half_w, bounds.height));
                let _ = b.show();
            }
        }
        "original" => {
            if let Some(a) = wv_a {
                let _ = a.hide();
            }
            if let Some(b) = wv_b {
                let _ = b.set_position(LogicalPosition::new(bounds.x, bounds.y));
                let _ = b.set_size(LogicalSize::new(bounds.width, bounds.height));
                let _ = b.show();
            }
        }
        "pip" => {
            if let Some(a) = wv_a {
                let _ = a.set_position(LogicalPosition::new(bounds.x, bounds.y));
                let _ = a.set_size(LogicalSize::new(bounds.width, bounds.height));
                let _ = a.show();
            }
            if let Some(b) = wv_b {
                let pip_w = (bounds.width * 0.27).clamp(140.0, 260.0);
                let pip_h = pip_w * 9.0 / 16.0;
                let margin = 14.0;
                let pip_x = (bounds.x + bounds.width - pip_w - margin).max(bounds.x);
                let pip_y = (bounds.y + bounds.height - pip_h - margin).max(bounds.y);
                let _ = b.set_position(LogicalPosition::new(pip_x, pip_y));
                let _ = b.set_size(LogicalSize::new(pip_w, pip_h));
                let _ = b.show();
            }
        }
        _ => {
            // "karaoke": Deck A fills stage; Deck B stays hidden & warm for 0ms vocal switch
            if let Some(a) = wv_a {
                let _ = a.set_position(LogicalPosition::new(bounds.x, bounds.y));
                let _ = a.set_size(LogicalSize::new(bounds.width, bounds.height));
                let _ = a.show();
            }
            if let Some(b) = wv_b {
                let _ = b.hide();
            }
        }
    }

    Ok(())
}

#[tauri::command]
pub fn sync_deck_audio(
    app: AppHandle,
    window_label: String,
    vol_a: f64,
    vol_b: f64,
) -> Result<(), String> {
    let va = vol_a.clamp(0.0, 1.0);
    let vb = vol_b.clamp(0.0, 1.0);
    let ma = if va <= 0.001 { "true" } else { "false" };
    let mb = if vb <= 0.001 { "true" } else { "false" };

    if let Some(a) = app.get_webview(&deck_label(&window_label, "a")) {
        let _ = a.eval(format!(
            "window.__ytkaVol = {va}; window.__ytkaMuted = {ma}; const v = document.querySelector('video'); if (v) {{ v.volume = {va}; v.muted = {ma}; }}"
        ));
    }
    if let Some(b) = app.get_webview(&deck_label(&window_label, "b")) {
        let _ = b.eval(format!(
            "window.__ytkaVol = {vb}; window.__ytkaMuted = {mb}; const v = document.querySelector('video'); if (v) {{ v.volume = {vb}; v.muted = {mb}; }}"
        ));
    }
    Ok(())
}

#[tauri::command]
pub fn set_decks_playing(
    app: AppHandle,
    window_label: String,
    is_playing: bool,
) -> Result<(), String> {
    let js = if is_playing {
        "window.__ytkaAutoPause = false; const v = document.querySelector('video'); if (v) v.play().catch(()=>{});"
    } else {
        "window.__ytkaAutoPause = true; const v = document.querySelector('video'); if (v) v.pause();"
    };
    if let Some(a) = app.get_webview(&deck_label(&window_label, "a")) {
        let _ = a.eval(js);
    }
    if let Some(b) = app.get_webview(&deck_label(&window_label, "b")) {
        let _ = b.eval(js);
    }
    Ok(())
}

#[tauri::command]
pub fn set_decks_speed(
    app: AppHandle,
    window_label: String,
    speed: f64,
) -> Result<(), String> {
    let rate = speed.clamp(0.5, 2.0);
    let js = format!(
        "window.__ytkaRate = {rate}; const v = document.querySelector('video'); if (v) v.playbackRate = {rate};"
    );
    if let Some(a) = app.get_webview(&deck_label(&window_label, "a")) {
        let _ = a.eval(&js);
    }
    if let Some(b) = app.get_webview(&deck_label(&window_label, "b")) {
        let _ = b.eval(&js);
    }
    Ok(())
}

#[tauri::command]
pub fn seek_native_decks(
    app: AppHandle,
    window_label: String,
    time_sec: f64,
    sync_offset_ms: i32,
) -> Result<(), String> {
    let t_a = time_sec.max(0.0);
    let t_b = (t_a + (sync_offset_ms as f64 / 1000.0)).max(0.0);
    if let Some(a) = app.get_webview(&deck_label(&window_label, "a")) {
        let _ = a.eval(format!(
            "const v = document.querySelector('video'); if (v) v.currentTime = {t_a};"
        ));
    }
    if let Some(b) = app.get_webview(&deck_label(&window_label, "b")) {
        let _ = b.eval(format!(
            "const v = document.querySelector('video'); if (v) v.currentTime = {t_b};"
        ));
    }
    Ok(())
}

#[tauri::command]
pub fn snap_deck_b_offset(
    app: AppHandle,
    window_label: String,
    time_a_sec: f64,
    sync_offset_ms: i32,
) -> Result<(), String> {
    let t_b = (time_a_sec + (sync_offset_ms as f64 / 1000.0)).max(0.0);
    if let Some(b) = app.get_webview(&deck_label(&window_label, "b")) {
        let _ = b.eval(format!(
            "const v = document.querySelector('video'); if (v) v.currentTime = {t_b};"
        ));
    }
    Ok(())
}

#[tauri::command]
pub fn destroy_native_decks(app: AppHandle, window_label: String) -> Result<(), String> {
    for deck in ["a", "b"] {
        if let Some(wv) = app.get_webview(&deck_label(&window_label, deck)) {
            let _ = wv.close();
        }
    }
    Ok(())
}

async fn read_video_state(wv: &Webview) -> Option<RawVideoState> {
    let (tx, rx) = tokio::sync::oneshot::channel::<String>();
    let tx_guard = Arc::new(Mutex::new(Some(tx)));
    let probe_js = r#"
(function() {
  const v = document.querySelector('video');
  const isAd = !!(
    document.querySelector('.ad-interrupting') ||
    document.querySelector('.ytp-ad-player-overlay')
  );
  if (!v) return JSON.stringify({ ready: false, paused: true });
  return JSON.stringify({
    ready: v.readyState >= 1,
    time: Number.isFinite(v.currentTime) ? v.currentTime : 0,
    duration: Number.isFinite(v.duration) ? v.duration : 0,
    paused: Boolean(v.paused),
    ended: Boolean(v.ended),
    isAd: isAd
  });
})()
"#;

    let tx_clone = Arc::clone(&tx_guard);
    if wv
        .eval_with_callback(probe_js, move |raw| {
            if let Ok(mut guard) = tx_clone.lock() {
                if let Some(sender) = guard.take() {
                    let _ = sender.send(raw);
                }
            }
        })
        .is_err()
    {
        return None;
    }

    let raw = tokio::time::timeout(Duration::from_millis(350), rx)
        .await
        .ok()?
        .ok()?;

    // eval_with_callback serializes the JS string result as a JSON string literal
    let unwrapped = serde_json::from_str::<String>(&raw).unwrap_or(raw);
    serde_json::from_str::<RawVideoState>(&unwrapped).ok()
}

#[tauri::command]
pub async fn poll_native_decks(
    app: AppHandle,
    window_label: String,
    sync_offset_ms: i32,
) -> Result<DeckTelemetry, String> {
    let wv_a = app.get_webview(&deck_label(&window_label, "a"));
    let wv_b = app.get_webview(&deck_label(&window_label, "b"));

    let state_a = match wv_a {
        Some(ref a) => read_video_state(a).await.unwrap_or_default(),
        None => return Ok(DeckTelemetry::default()),
    };

    let mut drift_ms: i64 = 0;
    let mut ready_b = false;

    if let Some(ref b) = wv_b {
        if let Some(state_b) = read_video_state(b).await {
            ready_b = state_b.ready;
            // Sync Deck B play/pause & drift ONLY when Deck A is actively playing non-ad content
            if state_a.ready && !state_a.is_ad && !state_b.is_ad {
                if !state_a.paused {
                    if state_b.paused {
                        let _ = b.eval("const v = document.querySelector('video'); if (v) v.play().catch(()=>{});");
                    }
                    let target_b = (state_a.time + (sync_offset_ms as f64 / 1000.0)).max(0.0);
                    let diff_sec = (state_b.time - target_b).abs();
                    drift_ms = (diff_sec * 1000.0).round() as i64;
                    if diff_sec > 0.32 {
                        let _ = b.eval(format!(
                            "const v = document.querySelector('video'); if (v) v.currentTime = {target_b};"
                        ));
                        drift_ms = 0;
                    }
                } else if !state_b.paused {
                    let _ = b.eval("const v = document.querySelector('video'); if (v) v.pause();");
                }
            }
        }
    }

    let near_end =
        !state_a.is_ad && state_a.duration > 5.0 && state_a.time >= state_a.duration - 0.8;

    Ok(DeckTelemetry {
        current_time: state_a.time,
        duration: state_a.duration,
        is_playing: !state_a.paused,
        ended: state_a.ended || near_end,
        is_ad: state_a.is_ad,
        drift_ms,
        ready_a: state_a.ready,
        ready_b,
    })
}

/// Opens a dedicated YouTube sign-in window sharing the exact same browser
/// `youtube-profile` data directory as Deck A & Deck B (for YouTube Premium / ad-free).
#[tauri::command]
pub fn open_youtube_login(app: AppHandle) -> Result<bool, String> {
    if let Some(existing) = app.get_webview_window("youtube-auth") {
        let _ = existing.set_focus();
        return Ok(true);
    }

    let profile = youtube_profile_dir(&app);
    let url = Url::parse("https://www.youtube.com/")
        .map_err(|e| format!("Invalid YouTube URL: {}", e))?;

    let auth_win = WebviewWindowBuilder::new(&app, "youtube-auth", WebviewUrl::External(url))
        .title("YTKA — Sign in to YouTube (Shared Session)")
        .inner_size(1040.0, 720.0)
        .min_inner_size(640.0, 480.0)
        .data_directory(profile)
        .build()
        .map_err(|e| format!("Failed to open YouTube sign-in window: {}", e))?;

    let app_handle = app.clone();
    auth_win.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            // Refresh any active YouTube deck webviews so fresh login cookies apply immediately
            for label in ["ytka-a-main", "ytka-b-main", "ytka-a-stage", "ytka-b-stage"] {
                if let Some(wv) = app_handle.get_webview(label) {
                    let _ = wv.eval("window.location.reload();");
                }
            }
        }
    });

    Ok(true)
}
