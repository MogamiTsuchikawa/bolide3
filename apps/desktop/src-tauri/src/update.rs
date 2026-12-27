//! 新しい版の確認と入れ替え。画面側にアップデーターの権限を渡さないよう、ここだけで扱う。

use std::{io::ErrorKind, time::Duration};

use serde::Serialize;
use tauri::{AppHandle, Config, State, ipc::Channel};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

use crate::{Activity, Current};

const CHECK_TIMEOUT: Duration = Duration::from_secs(15);

/// 更新先は正式なビルドの設定 (tauri.release.conf.json) にだけ書く。
/// ほかの人が自分でビルドしたアプリが、公式の版に置き換わらないようにするため。
pub fn is_enabled(config: &Config) -> bool {
    config.plugins.0.contains_key("updater")
}

#[derive(Serialize)]
pub struct AppInfo {
    version: String,
    updatable: bool,
}

#[derive(Serialize)]
pub struct NewVersion {
    pub version: String,
    notes: String,
}

#[tauri::command]
pub fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        updatable: is_enabled(app.config()),
    }
}

/// 配信中は通信もしない
#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    current: State<'_, Current>,
) -> Result<Option<NewVersion>, String> {
    if !is_enabled(app.config()) || current.get() == Activity::Flowing {
        return Ok(None);
    }
    let found = find(&app).await.map_err(explain)?;
    Ok(found.map(|update| NewVersion {
        version: update.version.clone(),
        notes: update.body.clone().unwrap_or_default(),
    }))
}

/// 新しい版に入れ替えて起動し直す。ダウンロードの進み具合を % で知らせる。
/// Windows ではインストーラーを動かすためにここでアプリが終わるので、配信中は始めない。
#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    current: State<'_, Current>,
    progress: Channel<u8>,
) -> Result<(), String> {
    let _updating = current
        .begin(Activity::Updating)
        .map_err(|_| "発表中は更新できません。")?;
    let update = find(&app)
        .await
        .map_err(explain)?
        .ok_or("すでに最新の版です。")?;

    let (mut received, mut shown) = (0u64, 0u8);
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                let percent = total
                    .filter(|total| *total > 0)
                    .map_or(0, |total| (received * 100 / total).min(100) as u8);
                if percent > shown {
                    shown = percent;
                    let _ = progress.send(percent);
                }
            },
            || {},
        )
        .await
        .map_err(explain)?;
    update.install(bytes).map_err(explain)?;
    app.restart()
}

async fn find(app: &AppHandle) -> tauri_plugin_updater::Result<Option<Update>> {
    app.updater_builder()
        .timeout(CHECK_TIMEOUT)
        .build()?
        .check()
        .await
}

fn explain(error: Error) -> String {
    eprintln!("更新の失敗: {error:?}");
    match error {
        Error::Minisign(_)
        | Error::Base64(_)
        | Error::SignatureUtf8(_)
        | Error::SignedVersionMismatch { .. }
        | Error::MissingSignedVersion => {
            "配布元を確かめられなかったため、更新を中止しました。今の版はそのまま使えます。".into()
        }
        // dmg の中や、ダウンロードしたまま移していない場所からは入れ替えられない
        Error::Io(e) if e.kind() == ErrorKind::ReadOnlyFilesystem => {
            "ここからは更新できません。bolide3 を「アプリケーション」フォルダに移して、開き直してください。".into()
        }
        Error::Reqwest(_) | Error::Network(_) | Error::ReleaseNotFound => {
            "更新の情報を取得できませんでした。インターネットにつながっているか確かめてください。"
                .into()
        }
        _ => "更新できませんでした。今の版はそのまま使えます。".into(),
    }
}
