mod decks;
mod projector;
mod storage;
mod youtube;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            youtube::search_and_pair,
            youtube::search_youtube_single,
            storage::load_saved_pairs,
            storage::save_track_pair,
            storage::delete_track_pair,
            projector::open_stage_window,
            projector::close_stage_window,
            projector::request_stage_sync,
            projector::notify_track_ended,
            projector::sync_deck_to_stage,
            projector::sync_time_to_controller,
            decks::load_native_decks,
            decks::sync_deck_bounds,
            decks::sync_deck_audio,
            decks::set_decks_playing,
            decks::set_decks_speed,
            decks::seek_native_decks,
            decks::snap_deck_b_offset,
            decks::destroy_native_decks,
            decks::poll_native_decks,
            decks::open_youtube_login,
        ])
        .on_window_event(|window, event| {
            // Closing the main controller window also closes Stage TV and YouTube login windows cleanly
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    for label in ["stage", "youtube-auth"] {
                        if let Some(win) = window.app_handle().get_webview_window(label) {
                            let _ = win.close();
                        }
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running YTKA Tauri application");
}
