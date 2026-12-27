use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, Monitor, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
    menu::{MenuBuilder, MenuItemBuilder},
    tray::TrayIconBuilder,
};

const MAIN: &str = "main";
const OVERLAY: &str = "overlay";
const CONTROL: &str = "control";
const TRAY: &str = "flow";
const CONTROL_SIZE: (f64, f64) = (300.0, 200.0);
const CONTROL_MARGIN: f64 = 24.0;

/// 見本を流しているだけかどうか
#[derive(Default)]
struct TestFlow(AtomicBool);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Display {
    index: usize,
    name: String,
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    /// 物理ピクセルを画面上の大きさに直す倍率
    scale: f64,
    primary: bool,
}

fn monitors(app: &AppHandle) -> Result<Vec<Monitor>, String> {
    app.available_monitors().map_err(|e| e.to_string())
}

fn primary_index(app: &AppHandle, all: &[Monitor]) -> usize {
    let primary = app.primary_monitor().ok().flatten();
    primary
        .and_then(|p| all.iter().position(|m| m.position() == p.position()))
        .unwrap_or(0)
}

#[tauri::command]
fn list_displays(app: AppHandle) -> Result<Vec<Display>, String> {
    let all = monitors(&app)?;
    let primary = primary_index(&app, &all);
    Ok(all
        .iter()
        .enumerate()
        .map(|(index, m)| Display {
            index,
            name: m.name().cloned().unwrap_or_default(),
            width: m.size().width,
            height: m.size().height,
            x: m.position().x,
            y: m.position().y,
            scale: m.scale_factor(),
            primary: index == primary,
        })
        .collect())
}

/// 指定したディスプレイに透明な画面を重ね、コメントを流しはじめる。
/// ディスプレイが外されていたときはメインに出す。
/// Windows ではウィンドウ作成を同期コマンドで行うと固まるため async にしている。
#[tauri::command]
async fn start_flow(app: AppHandle, display: Option<usize>, test: bool) -> Result<(), String> {
    if app.get_webview_window(OVERLAY).is_some() {
        return Ok(());
    }
    app.state::<TestFlow>().0.store(test, Ordering::Relaxed);
    let result = open_flow_windows(&app, display);
    if result.is_err() {
        close_flow_windows(&app);
    }
    result
}

#[tauri::command]
fn is_test_flow(state: tauri::State<'_, TestFlow>) -> bool {
    state.0.load(Ordering::Relaxed)
}

/// 通常アプリのままだと、他のアプリの全画面表示にコメントを重ねられない。
/// 配信中だけ Dock に出ないアプリとして動かす。
#[cfg(target_os = "macos")]
fn set_flowing(app: &AppHandle, flowing: bool) {
    let policy = if flowing {
        tauri::ActivationPolicy::Accessory
    } else {
        tauri::ActivationPolicy::Regular
    };
    let _ = app.set_activation_policy(policy);
}
#[cfg(not(target_os = "macos"))]
fn set_flowing(_app: &AppHandle, _flowing: bool) {}

fn open_flow_windows(app: &AppHandle, display: Option<usize>) -> Result<(), String> {
    set_flowing(app, true);
    let all = monitors(app)?;
    let target = display
        .and_then(|i| all.get(i))
        .or_else(|| all.get(primary_index(app, &all)))
        .ok_or("ディスプレイが見つかりません。")?;

    let overlay = WebviewWindowBuilder::new(app, OVERLAY, WebviewUrl::App("index.html".into()))
        .title("bolide3 コメント")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(false)
        .focusable(false)
        .visible_on_all_workspaces(true)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    cover(&overlay, target)?;
    overlay
        .set_ignore_cursor_events(true)
        .map_err(|e| e.to_string())?;
    #[cfg(target_os = "macos")]
    raise_above_fullscreen(&overlay)?;

    let control = WebviewWindowBuilder::new(app, CONTROL, WebviewUrl::App("index.html".into()))
        .title("bolide3 配信中")
        .inner_size(CONTROL_SIZE.0, CONTROL_SIZE.1)
        .decorations(false)
        .resizable(false)
        .maximizable(false)
        .always_on_top(true)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    place_control(&control, &all, target)?;
    #[cfg(target_os = "macos")]
    raise_above_fullscreen(&control)?;
    show_tray(app).map_err(|e| e.to_string())?;
    // 操作パネルが閉じたら配信も終える
    let handle = app.clone();
    control.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            close_flow_windows(&handle);
        }
    });

    overlay.show().map_err(|e| e.to_string())?;
    control.show().map_err(|e| e.to_string())?;
    if let Some(main) = app.get_webview_window(MAIN) {
        main.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 発表の邪魔にならないよう、別のディスプレイがあればその中央、なければ左下のすみに置く。
fn place_control(
    window: &WebviewWindow,
    all: &[Monitor],
    presenting: &Monitor,
) -> Result<(), String> {
    let other = all.iter().find(|m| m.position() != presenting.position());
    let monitor = other.unwrap_or(presenting);
    let area = monitor.work_area();
    let px = |v: f64| (v * monitor.scale_factor()).round() as i32;
    let (width, height) = (px(CONTROL_SIZE.0), px(CONTROL_SIZE.1));
    let (area_width, area_height) = (area.size.width as i32, area.size.height as i32);
    let (dx, dy) = if other.is_some() {
        ((area_width - width) / 2, (area_height - height) / 2)
    } else {
        (
            px(CONTROL_MARGIN),
            area_height - height - px(CONTROL_MARGIN),
        )
    };
    window
        .set_position(PhysicalPosition::new(
            area.position.x + dx,
            area.position.y + dy,
        ))
        .map_err(|e| e.to_string())
}

/// 操作パネルを隠していても操作できるよう、配信中はメニューバー (Windows ではタスクトレイ) に出す。
fn show_tray(app: &AppHandle) -> tauri::Result<()> {
    let panel = MenuItemBuilder::with_id("panel", "操作パネルを出す").build(app)?;
    let pause = MenuItemBuilder::with_id("pause", "一時停止 / 再開").build(app)?;
    let stop = MenuItemBuilder::with_id("stop", "終了").build(app)?;
    let menu = MenuBuilder::new(app)
        .items(&[&panel, &pause])
        .separator()
        .item(&stop)
        .build()?;
    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip("bolide3 配信中")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "panel" => {
                if let Some(control) = app.get_webview_window(CONTROL) {
                    let _ = control.show();
                    let _ = control.set_focus();
                }
            }
            "pause" => {
                let _ = app.emit("flow-pause", serde_json::Value::Null);
            }
            "stop" => close_flow_windows(app),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[tauri::command]
fn hide_control(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window(CONTROL) {
        Some(control) => control.hide().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// ディスプレイ全体を覆う。macOS ではサイズを変えると上に伸びて位置がずれるため、位置は最後に決める。
/// Windows では画面とぴったり同じ大きさだと全画面アプリとみなされ、通知などが抑えられるため、1px だけ低くする。
fn cover(window: &WebviewWindow, monitor: &Monitor) -> Result<(), String> {
    let mut size = *monitor.size();
    if cfg!(windows) {
        size.height -= 1;
    }
    // 倍率の違うディスプレイへ移ると大きさが変わるため、移動してから大きさを決め、位置を合わせ直す
    window
        .set_position(*monitor.position())
        .and_then(|()| {
            if cfg!(target_os = "macos") {
                window.set_size(size.to_logical::<f64>(monitor.scale_factor()))
            } else {
                window.set_size(size)
            }
        })
        .and_then(|()| window.set_position(*monitor.position()))
        .map_err(|e| e.to_string())
}

/// 標準の設定だけでは他のアプリの全画面表示に重ならないため、直接指定する。
#[cfg(target_os = "macos")]
fn raise_above_fullscreen(window: &WebviewWindow) -> Result<(), String> {
    use objc2_app_kit::{NSScreenSaverWindowLevel, NSWindow, NSWindowCollectionBehavior};
    let target = window.clone();
    window
        .run_on_main_thread(move || {
            let Ok(ptr) = target.ns_window() else { return };
            // SAFETY: Tauri が保持している有効な NSWindow を、メインスレッドで参照する
            let ns: &NSWindow = unsafe { &*ptr.cast() };
            ns.setLevel(NSScreenSaverWindowLevel);
            ns.setCollectionBehavior(
                NSWindowCollectionBehavior::CanJoinAllSpaces
                    | NSWindowCollectionBehavior::FullScreenAuxiliary
                    | NSWindowCollectionBehavior::Stationary
                    | NSWindowCollectionBehavior::IgnoresCycle,
            );
            ns.setHidesOnDeactivate(false);
        })
        .map_err(|e| e.to_string())
}

fn close_flow_windows(app: &AppHandle) {
    let _ = app.remove_tray_by_id(TRAY);
    for label in [OVERLAY, CONTROL] {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.destroy();
        }
    }
    set_flowing(app, false);
    show_main(app);
}

fn show_main(app: &AppHandle) {
    if let Some(main) = app.get_webview_window(MAIN) {
        let _ = main.show();
        let _ = main.set_focus();
        let _ = main.emit("flow-stopped", ());
    }
}

#[tauri::command]
async fn stop_flow(app: AppHandle) {
    close_flow_windows(&app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if app.get_webview_window(OVERLAY).is_none() {
                show_main(app);
            }
        }))
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .manage(TestFlow::default())
        .setup(|app| {
            #[cfg(debug_assertions)]
            smoke::run_if_requested(app.handle());
            let _ = app;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_displays,
            start_flow,
            stop_flow,
            is_test_flow,
            hide_control
        ])
        .on_window_event(|window, event| {
            // 設定画面を閉じたらアプリを終える
            if window.label() == MAIN && matches!(event, WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("bolide3 を起動できませんでした");
}

/// 開発ビルドで BOLIDE3_SMOKE=秒数 を付けて起動すると、見本を流して状態を JSON で出し、自動で終わる。
/// 画面を操作できない CI で、透明ウィンドウが作れることを確かめるために使う。
#[cfg(debug_assertions)]
mod smoke {
    use super::*;
    use std::time::Duration;

    pub fn run_if_requested(app: &AppHandle) {
        let Some(seconds) = std::env::var("BOLIDE3_SMOKE")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
        else {
            return;
        };
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            std::thread::sleep(Duration::from_secs(2));
            let started = start_flow(app.clone(), None, true).await;
            std::thread::sleep(Duration::from_secs(seconds));
            let report = |label: &str| {
                app.get_webview_window(label).map(|w| {
                    serde_json::json!({
                        "visible": w.is_visible().ok(),
                        "focused": w.is_focused().ok(),
                        "onTop": w.is_always_on_top().ok(),
                        "position": w.outer_position().ok(),
                        "size": w.outer_size().ok(),
                    })
                })
            };
            // 最小化してもオーバーレイは残り、メニューバーから操作できること
            let control_position = report(CONTROL);
            let _ = hide_control(app.clone());
            std::thread::sleep(Duration::from_millis(300));
            let hidden = serde_json::json!({
                "control": report(CONTROL),
                "overlay": report(OVERLAY),
                "tray": app.tray_by_id(TRAY).is_some(),
            });
            let running = serde_json::json!({
                "started": started.is_ok(),
                "error": started.err(),
                "overlay": report(OVERLAY),
                "control": control_position,
                "hidden": hidden,
                "main": report(MAIN),
            });
            stop_flow(app.clone()).await;
            std::thread::sleep(Duration::from_secs(1));
            let stopped = serde_json::json!({ "overlay": report(OVERLAY), "main": report(MAIN), "tray": app.tray_by_id(TRAY).is_some() });
            println!(
                "{}",
                serde_json::json!({ "running": running, "stopped": stopped })
            );
            app.exit(0);
        });
    }
}
