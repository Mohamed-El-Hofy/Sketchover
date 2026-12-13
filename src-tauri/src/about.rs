//! «О программе» (ProAnima Brand, `about-*`): ссылки и сведения для обращения.
//! Адреса записаны здесь: интерфейс называет только вид ссылки, открыть чужой адрес он не может.

use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_opener::OpenerExt;

/// Языки страниц сайта студии (бренд, `cross_promo.link.langs`); остальным — английская.
const SITE_LANGS: [(&str, &str); 4] = [("en", "en"), ("ru", "ru"), ("es", "es"), ("zh-Hans", "zh")];
const SITE: &str = "https://proanima.net/{lang}/products/sketchover/";
const CHANGES: &str = "https://github.com/ProAnima/Sketchover/releases";

/// Адрес ссылки по её виду (`site`, `changes`) на языке интерфейса.
pub fn link(kind: &str, language: &str) -> Option<String> {
    match kind {
        "site" => {
            let lang = SITE_LANGS
                .iter()
                .find(|(code, _)| *code == language)
                .map_or("en", |(_, site)| *site);
            Some(SITE.replace("{lang}", lang))
        }
        "changes" => Some(CHANGES.into()),
        _ => None,
    }
}

/// Сведения для обращения (`about-details`): версия, канал, система, архитектура, язык.
pub fn details(version: &str, channel: &str, language: &str) -> String {
    format!(
        "Sketchover {version} ({channel})\n{} {}\n{language}",
        std::env::consts::OS,
        std::env::consts::ARCH
    )
}

pub fn open(app: &AppHandle, url: &str) -> Result<(), String> {
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

pub fn copy(app: &AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn site_follows_the_interface_language() {
        assert_eq!(
            link("site", "ru").as_deref(),
            Some("https://proanima.net/ru/products/sketchover/")
        );
        assert_eq!(
            link("site", "zh-Hans").as_deref(),
            Some("https://proanima.net/zh/products/sketchover/")
        );
        assert_eq!(
            link("site", "de").as_deref(),
            Some("https://proanima.net/en/products/sketchover/"),
            "страницы на немецком нет — английская"
        );
        assert!(link("changes", "en").is_some());
        assert_eq!(
            link("https://example.com", "en"),
            None,
            "чужой адрес не открыть"
        );
    }

    #[test]
    fn details_name_version_channel_and_language() {
        let text = details("1.2.3", "stable", "ar");
        assert!(text.starts_with("Sketchover 1.2.3 (stable)\n"));
        assert!(text.ends_with("\nar"));
    }
}
