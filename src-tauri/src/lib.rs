#[cfg(target_os = "macos")]
use tauri::Emitter;

#[cfg(target_os = "macos")]
fn menu_pt(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem as P, Submenu};
    let about = AboutMetadata { name: Some("yield".into()), version: Some(app.package_info().version.to_string()), ..Default::default() };
    let updates = MenuItem::with_id(app, "check-updates", "Procurar atualizações…", true, None::<&str>)?;
    let yield_menu = Submenu::with_items(app, "yield", true, &[
        &P::about(app, Some("Sobre o yield"), Some(about))?, &updates, &P::separator(app)?,
        &P::hide(app, Some("Ocultar o yield"))?, &P::hide_others(app, Some("Ocultar outros"))?, &P::show_all(app, Some("Mostrar tudo"))?,
        &P::separator(app)?, &P::quit(app, Some("Sair do yield"))?,
    ])?;
    let edit = Submenu::with_items(app, "Editar", true, &[
        &P::undo(app, Some("Desfazer"))?, &P::redo(app, Some("Refazer"))?, &P::separator(app)?,
        &P::cut(app, Some("Recortar"))?, &P::copy(app, Some("Copiar"))?, &P::paste(app, Some("Colar"))?, &P::select_all(app, Some("Selecionar tudo"))?,
    ])?;
    let window = Submenu::with_items(app, "Janela", true, &[
        &P::minimize(app, Some("Minimizar"))?, &P::maximize(app, Some("Zoom"))?, &P::fullscreen(app, Some("Tela cheia"))?,
        &P::separator(app)?, &P::close_window(app, Some("Fechar janela"))?,
    ])?;
    Menu::with_items(app, &[&yield_menu, &edit, &window])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Menu da barra do macOS em português, com "Procurar atualizações…" (o front escuta o evento e mostra o resultado).
    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu_pt).on_menu_event(|app, event| {
        if event.id() == "check-updates" {
            let _ = app.emit("menu-check-updates", ());
        }
    });
    // sem comandos próprios: os dados vêm do Supabase, o shell só carrega o front e cuida de atualização
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init()) // link com target="_blank" abre no navegador; os endereços aceitos ficam em capabilities/default.json
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
