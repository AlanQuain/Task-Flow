#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};
use tauri::Manager;

const DEFAULT_API_BASE_URL: &str = "http://127.0.0.1:8000";
const CLIENT_CONFIG_FILE: &str = "TaskFlow.config.json";

#[derive(Debug, Serialize, Deserialize)]
struct ClientConfig {
    api_base_url: String,
}

#[derive(Debug, Serialize)]
struct ClientConfigResponse {
    api_base_url: String,
    config_path: String,
}

fn executable_config_path() -> Result<PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let dir = exe
        .parent()
        .ok_or_else(|| "Cannot resolve executable directory".to_string())?;
    Ok(dir.join(CLIENT_CONFIG_FILE))
}

fn user_config_path() -> Option<PathBuf> {
    dirs::config_dir().map(|dir| dir.join("TaskFlow").join(CLIENT_CONFIG_FILE))
}

fn default_client_config() -> ClientConfig {
    ClientConfig {
        api_base_url: DEFAULT_API_BASE_URL.to_string(),
    }
}

fn write_default_config(path: &PathBuf) {
    if path.exists() {
        return;
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(&default_client_config()) {
        let _ = fs::write(path, format!("{json}\n"));
    }
}

fn read_config_from(path: &PathBuf) -> Option<ClientConfig> {
    fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str::<ClientConfig>(&text).ok())
}

fn normalize_api_base_url(value: &str) -> String {
    let mut url = value.trim().trim_end_matches('/').to_string();
    if url.is_empty() {
        return DEFAULT_API_BASE_URL.to_string();
    }
    if !url.starts_with("http://") && !url.starts_with("https://") {
        url = format!("http://{url}");
    }
    if url.to_lowercase().ends_with("/api") {
        url.truncate(url.len() - 4);
    }
    url
}

fn candidate_config_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    if let Ok(current_dir) = std::env::current_dir() {
        paths.push(current_dir.join(CLIENT_CONFIG_FILE));
    }
    if let Ok(exe_path) = executable_config_path() {
        paths.push(exe_path);
    }
    if let Some(user_path) = user_config_path() {
        paths.push(user_path);
    }
    paths
}

#[tauri::command]
fn get_client_config() -> Result<ClientConfigResponse, String> {
    let paths = candidate_config_paths();
    let fallback_path = paths
        .last()
        .cloned()
        .unwrap_or_else(|| PathBuf::from(CLIENT_CONFIG_FILE));

    let (path, config) = paths
        .iter()
        .find_map(|path| read_config_from(path).map(|config| (path.clone(), config)))
        .unwrap_or_else(|| {
            write_default_config(&fallback_path);
            (fallback_path, default_client_config())
        });

    let api_base_url = normalize_api_base_url(&config.api_base_url);

    Ok(ClientConfigResponse {
        api_base_url,
        config_path: path.display().to_string(),
    })
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![get_client_config])
        .setup(|app| {
            #[cfg(desktop)]
            setup_tray(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running TaskFlow desktop client");
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[cfg(desktop)]
fn setup_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

    let show = MenuItem::with_id(app, "show", "显示 TaskFlow", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;

    let mut builder = TrayIconBuilder::with_id("taskflow-tray")
        .tooltip("TaskFlow")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
