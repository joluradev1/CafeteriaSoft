use std::sync::{Arc, Mutex};
use tauri::Manager;
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;

struct BackendProcess(Arc<Mutex<Option<CommandChild>>>);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_shell::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      let (_rx, child) = app
        .shell()
        .sidecar("backend-server")
        .expect("Fallo al crear el comando del sidecar")
        .spawn()
        .expect("Fallo al iniciar el servidor backend");

      let child_arc = Arc::new(Mutex::new(Some(child)));
      app.manage(BackendProcess(child_arc));

      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app_handle, event| {
      if let tauri::RunEvent::Exit = event {
        if let Some(backend) = app_handle.try_state::<BackendProcess>() {
          if let Ok(mut lock) = backend.0.lock() {
            if let Some(child) = lock.take() {
              let _ = child.kill();
            }
          }
        }
      }
    });
}
