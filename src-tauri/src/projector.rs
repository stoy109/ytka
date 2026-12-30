use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

#[tauri::command]
pub fn open_stage_window(app: AppHandle) -> Result<bool, String> {
    if let Some(existing) = app.get_webview_window("stage") {
        let _ = existing.set_focus();
        return Ok(true);
    }

    let monitors = app.available_monitors().unwrap_or_default();
    let primary = app.primary_monitor().ok().flatten();

    // Find an external TV/projector display distinct from the primary laptop monitor
    let external = monitors.iter().find(|m| {
        if let Some(ref p) = primary {
            m.position().x != p.position().x || m.position().y != p.position().y
        } else {
            false
        }
    });

    let mut builder =
        WebviewWindowBuilder::new(&app, "stage", WebviewUrl::App("index.html#stage".into()))
            .title("YTKA — Stage TV")
            .background_color(tauri::window::Color(11, 10, 9, 255));

    if let Some(ext) = external {
        let pos = ext.position();
        let size = ext.size();
        builder = builder
            .position(pos.x as f64, pos.y as f64)
            .inner_size(size.width as f64, size.height as f64)
            .decorations(false)
            .fullscreen(true);
    } else {
        builder = builder
            .inner_size(1120.0, 640.0)
            .min_inner_size(640.0, 360.0)
            .decorations(true)
            .fullscreen(false);
    }

    let stage_win = builder
        .build()
        .map_err(|e| format!("Failed to open Stage TV window: {}", e))?;

    let app_handle = app.clone();
    stage_win.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            let _ = app_handle.emit_to("main", "ytka:stage-closed", true);
        }
    });

    Ok(true)
}

#[tauri::command]
pub fn close_stage_window(app: AppHandle) -> Result<bool, String> {
    if let Some(win) = app.get_webview_window("stage") {
        win.close()
            .map_err(|e| format!("Failed to close Stage TV window: {}", e))?;
    }
    Ok(false)
}

#[tauri::command]
pub fn request_stage_sync(app: AppHandle) -> Result<(), String> {
    if app.get_webview_window("main").is_some() {
        app.emit_to("main", "ytka:stage-ready", true)
            .map_err(|e| format!("Failed to notify main window: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub fn notify_track_ended(app: AppHandle) -> Result<(), String> {
    if app.get_webview_window("main").is_some() {
        app.emit_to("main", "ytka:track-ended", true)
            .map_err(|e| format!("Failed to notify track ended: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub fn sync_deck_to_stage(app: AppHandle, payload: Value) -> Result<(), String> {
    if app.get_webview_window("stage").is_some() {
        app.emit_to("stage", "ytka:deck-sync", payload)
            .map_err(|e| format!("Failed to emit deck sync: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub fn sync_time_to_controller(app: AppHandle, payload: Value) -> Result<(), String> {
    if app.get_webview_window("main").is_some() {
        app.emit_to("main", "ytka:time-sync", payload)
            .map_err(|e| format!("Failed to emit time sync: {}", e))?;
    }
    Ok(())
}
