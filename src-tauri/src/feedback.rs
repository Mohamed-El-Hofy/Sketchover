//! Обращение в ProAnima Hub (ProAnima Brand, `fb-*`): текст, необязательный адрес для ответа,
//! по галочке — картинка холста. Вместе с ними уходят версия, система, архитектура, язык и экран
//! (`fb-meta`). Не зависит от согласия на статистику и уходит только по кнопке «Отправить».
//! Хаб отвечает номером обращения; ошибка приходит кодом (`feedback.rate_limited` и т. п.).

use std::time::Duration;

use serde_json::{json, Value};

const ENDPOINT: &str = "https://hub.proanima.net/v1/sketchover/feedback";
/// Пределы хаба (`pas-Hub`, `feedback::form`): больше он не примет.
pub const MAX_MESSAGE_CHARS: usize = 20_000;
const MAX_EMAIL_BYTES: usize = 254;
const MAX_IMAGE_BYTES: usize = 8 << 20;
const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
/// Форма открывается из «О программе».
const SCREEN: &str = "about";

pub struct Form {
    pub message: String,
    pub email: String,
    pub image: Option<Vec<u8>>,
}

/// Проверка до отправки: интерфейсу не доверяем. Код ошибки — как у хаба.
pub fn check(form: &Form) -> Result<(), &'static str> {
    let message = form.message.trim();
    if message.is_empty() {
        return Err("feedback.message_required");
    }
    if message.chars().count() > MAX_MESSAGE_CHARS {
        return Err("feedback.message_too_long");
    }
    let email = form.email.trim();
    let email_ok = email.is_empty()
        || (email.len() <= MAX_EMAIL_BYTES
            && email.contains('@')
            && !email.chars().any(|c| c.is_whitespace() || c.is_control()));
    if !email_ok {
        return Err("feedback.email_invalid");
    }
    if let Some(image) = &form.image {
        if image.len() > MAX_IMAGE_BYTES {
            return Err("feedback.file_too_large");
        }
        if !image.starts_with(PNG) {
            return Err("feedback.file_type");
        }
    }
    Ok(())
}

/// Сведения о программе по именам хаба (`META_KEYS`).
fn meta(version: &str, language: &str) -> Value {
    json!({
        "version": version,
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "lang": language,
        "screen": SCREEN,
    })
}

fn part(body: &mut Vec<u8>, boundary: &str, head: &str, content: &[u8]) {
    body.extend_from_slice(
        format!("--{boundary}\r\nContent-Disposition: form-data; {head}\r\n\r\n").as_bytes(),
    );
    body.extend_from_slice(content);
    body.extend_from_slice(b"\r\n");
}

/// Тело `multipart/form-data`. Своя сборка вместо функции reqwest: та тянет ещё два пакета.
fn body(boundary: &str, form: &Form, meta: &Value) -> Vec<u8> {
    let mut body = Vec::new();
    part(
        &mut body,
        boundary,
        "name=\"message\"",
        form.message.trim().as_bytes(),
    );
    let email = form.email.trim();
    if !email.is_empty() {
        part(&mut body, boundary, "name=\"email\"", email.as_bytes());
    }
    let meta = meta.to_string();
    part(
        &mut body,
        boundary,
        "name=\"meta\"\r\nContent-Type: application/json",
        meta.as_bytes(),
    );
    if let Some(image) = &form.image {
        part(
            &mut body,
            boundary,
            "name=\"screenshot\"; filename=\"sketchover.png\"\r\nContent-Type: image/png",
            image,
        );
    }
    body.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
    body
}

/// Код ошибки из ответа хаба `{"error":{"code"}}`; нет его — общий.
fn error_code(reply: &Value) -> String {
    reply["error"]["code"]
        .as_str()
        .filter(|c| c.starts_with("feedback.") && c.len() <= 64)
        .unwrap_or("feedback.failed")
        .into()
}

/// Отправить; ответ — номер обращения или код ошибки.
pub async fn send(form: Form, version: &str, language: &str) -> Result<String, String> {
    check(&form).map_err(String::from)?;
    // reqwest собран без своего криптопровайдера — ставим тот же, что плагин обновлений.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let boundary = format!("sketchover-{}", uuid::Uuid::new_v4().simple());
    let failed = |e: reqwest::Error| {
        eprintln!("Обращение не ушло: {e}");
        "feedback.failed".to_string()
    };
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(failed)?;
    let response = client
        .post(ENDPOINT)
        .header(
            "Content-Type",
            format!("multipart/form-data; boundary={boundary}"),
        )
        .body(body(&boundary, &form, &meta(version, language)))
        .send()
        .await
        .map_err(failed)?;
    let accepted = response.status() == reqwest::StatusCode::ACCEPTED;
    let reply: Value = response.json().await.unwrap_or(Value::Null);
    match reply["id"].as_str() {
        Some(id) if accepted && id.len() <= 64 => Ok(id.into()),
        _ => Err(error_code(&reply)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form(message: &str, email: &str) -> Form {
        Form {
            message: message.into(),
            email: email.into(),
            image: None,
        }
    }

    #[test]
    fn only_the_text_is_required() {
        assert_eq!(check(&form("  ", "")), Err("feedback.message_required"));
        assert_eq!(check(&form("Стрелка не тянется", "")), Ok(()));
        assert_eq!(check(&form("ok", "me@example.com")), Ok(()));
        assert_eq!(
            check(&form("ok", "no address")),
            Err("feedback.email_invalid")
        );
        let long = "я".repeat(MAX_MESSAGE_CHARS + 1);
        assert_eq!(check(&form(&long, "")), Err("feedback.message_too_long"));
    }

    #[test]
    fn only_a_png_goes_as_the_picture() {
        let mut f = form("ok", "");
        f.image = Some(b"GIF89a".to_vec());
        assert_eq!(check(&f), Err("feedback.file_type"));
        f.image = Some([PNG, b"rest"].concat());
        assert_eq!(check(&f), Ok(()));
    }

    #[test]
    fn the_body_carries_the_fields_the_hub_reads() {
        let mut f = form(" Привет ", "me@example.com");
        f.image = Some([PNG, b"rest"].concat());
        let text = String::from_utf8_lossy(&body("B", &f, &meta("1.0.0", "ru"))).into_owned();
        assert!(text.starts_with(
            "--B\r\nContent-Disposition: form-data; name=\"message\"\r\n\r\nПривет\r\n"
        ));
        assert!(text.contains("name=\"email\"\r\n\r\nme@example.com\r\n"));
        assert!(text.contains("\"lang\":\"ru\"") && text.contains("\"screen\":\"about\""));
        assert!(text.contains("name=\"screenshot\"; filename=\"sketchover.png\""));
        assert!(text.ends_with("--B--\r\n"));
        let without =
            String::from_utf8_lossy(&body("B", &form("x", ""), &meta("1", "en"))).into_owned();
        assert!(!without.contains("email") && !without.contains("screenshot"));
    }

    #[test]
    fn hub_errors_come_back_as_codes() {
        let reply = json!({ "error": { "code": "feedback.rate_limited", "params": {} } });
        assert_eq!(error_code(&reply), "feedback.rate_limited");
        assert_eq!(
            error_code(&json!({ "error": { "code": "<script>" } })),
            "feedback.failed"
        );
        assert_eq!(error_code(&Value::Null), "feedback.failed");
    }
}
