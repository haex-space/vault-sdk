//! An example backend for a haextension, for the interface `haex:backend@0.1.0` (`wit/world.wit`).
//!
//! The host runs the component once per call from the extension's frame and drops it afterwards: nothing
//! in memory survives to the next call, so anything to keep goes to the extension's storage or database
//! (`host::storage_*`). The operations are `echo`, `parse` and `count`.

mod host;

use serde_json::{json, Value};

wit_bindgen::generate!({
    path: "wit",
    world: "backend",
});

struct Backend;

impl Guest for Backend {
    /// `invocation` is `{"kind":"call","name":"<operation>","payload":<JSON>}`; the result is JSON.
    fn handle(invocation: String) -> Result<String, String> {
        let invocation: Value = serde_json::from_str(&invocation).map_err(|e| format!("not JSON: {e}"))?;
        match invocation["kind"].as_str() {
            Some("call") => {}
            other => return Err(format!("unknown kind {other:?}")),
        }
        let payload = &invocation["payload"];
        let result = match invocation["name"].as_str() {
            Some("echo") => Ok(payload.clone()),
            Some("parse") => parse(payload),
            Some("count") => count(),
            other => Err(format!("unknown operation {other:?}")),
        }?;
        Ok(result.to_string())
    }
}

/// `{"text": "..."}` to the number of words, lines and characters.
fn parse(payload: &Value) -> Result<Value, String> {
    let text = payload["text"].as_str().ok_or("the payload needs a text")?;
    Ok(json!({
        "words": text.split_whitespace().count(),
        "lines": text.lines().count(),
        "chars": text.chars().count(),
    }))
}

/// Counts the calls of this operation in the extension's storage, to show that state lives there and not in
/// the component. The first host request of a call is the one that may prompt; there is no write before it.
fn count() -> Result<Value, String> {
    let current = host::storage_get("backend-echo.calls")
        .map_err(|e| e.message)?
        .and_then(|value| value.parse::<u64>().ok())
        .unwrap_or(0);
    let next = current + 1;
    host::storage_set("backend-echo.calls", &next.to_string()).map_err(|e| e.message)?;
    Ok(json!({ "calls": next }))
}

export!(Backend);
