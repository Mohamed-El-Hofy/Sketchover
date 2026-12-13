//! Иконка в трее: показать холст и выйти. Подписи приходят из интерфейса на выбранном языке.
//! Знак — одноцветный знак продукта из ProAnima Brand (`sys-tray`, `src-tauri/icons/tray/`,
//! копирует `scripts/brand-assets.mjs`), а не цветная иконка приложения.

use serde::Deserialize;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::overlay;

/// Windows: светлый знак на тёмной панели задач, тёмный — на светлой. Тема панели — своя
/// настройка системы (`SystemUsesLightTheme`), она может отличаться от темы приложений.
#[cfg(windows)]
fn icon() -> Image<'static> {
    if light_taskbar() {
        tauri::include_image!("./icons/tray/idle-light.ico")
    } else {
        tauri::include_image!("./icons/tray/idle-dark.ico")
    }
}

/// macOS: шаблон — цвет под строку меню подбирает система.
#[cfg(target_os = "macos")]
fn icon() -> Image<'static> {
    tauri::include_image!("./icons/tray/idleTemplate@2x.png")
}

/// Linux: тему панели узнать неоткуда, а панели GNOME и KDE по умолчанию тёмные — светлый знак.
#[cfg(not(any(windows, target_os = "macos")))]
fn icon() -> Image<'static> {
    tauri::include_image!("./icons/tray/idle-dark.ico")
}

#[cfg(windows)]
fn light_taskbar() -> bool {
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let key = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize");
    let name = wide("SystemUsesLightTheme");
    let mut value: u32 = 0;
    let mut size = std::mem::size_of::<u32>() as u32;
    // SAFETY: строки оканчиваются нулём, буфер — u32, и его размер передан верно.
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            RRF_RT_REG_DWORD,
            std::ptr::null_mut(),
            (&mut value as *mut u32).cast(),
            &mut size,
        )
    };
    status == 0 && value == 1
}

/// Тема системы сменилась — знак под новую панель задач.
pub fn refresh_icon(app: &AppHandle) {
    if let Some(tray) = app.try_state::<Tray>() {
        let _ = tray.icon.set_icon(Some(icon()));
    }
}

#[derive(Deserialize)]
pub struct Labels {
    show: String,
    quit: String,
}

pub struct Tray {
    show: MenuItem<Wry>,
    quit: MenuItem<Wry>,
    icon: TrayIcon<Wry>,
}

impl Tray {
    pub fn set_labels(&self, labels: &Labels) {
        let _ = self.show.set_text(&labels.show);
        let _ = self.quit.set_text(&labels.quit);
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<Tray> {
    let show = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;
    let icon = TrayIconBuilder::with_id("main")
        .icon(icon())
        .icon_as_template(cfg!(target_os = "macos"))
        .tooltip("Sketchover")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => overlay::show(app),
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
                overlay::show(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(Tray { show, quit, icon })
}
