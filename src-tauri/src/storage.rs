use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedPair {
    pub karaoke_video_id: String,
    pub original_video_id: String,
    pub original_title: String,
    pub original_channel: String,
    pub original_duration_sec: u32,
    pub sync_offset_ms: i32,
}

fn pairs_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data dir: {}", e))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create app data dir: {}", e))?;
    Ok(dir.join("ytka_pairs.json"))
}

pub fn read_all_pairs(app: &AppHandle) -> HashMap<String, SavedPair> {
    let Ok(path) = pairs_file_path(app) else {
        return HashMap::new();
    };
    let Ok(content) = fs::read_to_string(path) else {
        return HashMap::new();
    };
    serde_json::from_str(&content).unwrap_or_default()
}

fn write_all_pairs(app: &AppHandle, pairs: &HashMap<String, SavedPair>) -> Result<(), String> {
    let path = pairs_file_path(app)?;
    let json = serde_json::to_string_pretty(pairs)
        .map_err(|e| format!("Serialize pairs error: {}", e))?;
    fs::write(path, json).map_err(|e| format!("Write pairs error: {}", e))
}

#[tauri::command]
pub fn load_saved_pairs(app: AppHandle) -> HashMap<String, SavedPair> {
    read_all_pairs(&app)
}

#[tauri::command]
pub fn save_track_pair(app: AppHandle, pair: SavedPair) -> Result<HashMap<String, SavedPair>, String> {
    let mut pairs = read_all_pairs(&app);
    pairs.insert(pair.karaoke_video_id.clone(), pair);
    write_all_pairs(&app, &pairs)?;
    Ok(pairs)
}

#[tauri::command]
pub fn delete_track_pair(
    app: AppHandle,
    karaoke_video_id: String,
) -> Result<HashMap<String, SavedPair>, String> {
    let mut pairs = read_all_pairs(&app);
    pairs.remove(&karaoke_video_id);
    write_all_pairs(&app, &pairs)?;
    Ok(pairs)
}
