//! The `backend` block of a manifest: the WebAssembly component an extension ships and the interface
//! version it was built for (haex-vault spec 110, `contracts/manifest-backend.md`; vault-sdk spec 002).
//! This checks the shape every host relies on and that the component is a file of the bundle. Whether
//! the file is a valid component, and which interface versions a host supports, is the host's own
//! business, as the opener kinds are (`openers.rs`), so a version of the right form that no host
//! supports is valid here.

use crate::format::path_rule_violation;
use crate::jcs::JsonValue;
use crate::sign::SignedFile;

/// The keys of the block.
const BLOCK_KEYS: [&str; 4] = ["component", "world", "resources", "background"];
/// The keys of `resources`: what the extension would like, per invocation.
const RESOURCE_KEYS: [&str; 3] = ["wallClockMs", "memoryMiB", "fuel"];

/// Checks the `backend` value of a manifest; the error names the first rule it breaks. `files` are
/// the files of the bundle, as `signature.json` lists them.
pub fn check_backend(backend: &JsonValue, files: &[SignedFile]) -> Result<(), String> {
    let Some(block) = backend.as_object() else {
        return Err("backend is not an object".into());
    };
    if let Some(key) = block.keys().find(|key| !BLOCK_KEYS.contains(&key.as_str())) {
        return Err(format!("backend has the unknown key {key:?}"));
    }

    let Some(component) = block.get("component").and_then(JsonValue::as_str) else {
        return Err("backend.component is missing or not a string".into());
    };
    if let Some(reason) = path_rule_violation(component) {
        return Err(format!(
            "backend.component {component:?} is not a valid bundle path ({reason})"
        ));
    }
    if !component.ends_with(".wasm") {
        return Err(format!("backend.component {component:?} must end in .wasm"));
    }
    if !files.iter().any(|file| file.path == component) {
        return Err(format!(
            "backend.component {component:?} is not a file of the bundle"
        ));
    }

    let Some(world) = block.get("world").and_then(JsonValue::as_str) else {
        return Err("backend.world is missing or not a string".into());
    };
    if !is_valid_world(world) {
        return Err("backend.world must have the form haex:<name>@<major>.<minor>.<patch>".into());
    }

    // Whether the host may run the backend without a page of the extension (haex-vault spec 132).
    if block
        .get("background")
        .is_some_and(|value| !matches!(value, JsonValue::Bool(_)))
    {
        return Err("backend.background is not true or false".into());
    }

    if let Some(resources) = block.get("resources") {
        let Some(resources) = resources.as_object() else {
            return Err("backend.resources is not an object".into());
        };
        for (key, value) in resources {
            if !RESOURCE_KEYS.contains(&key.as_str()) {
                return Err(format!("backend.resources has the unknown key {key:?}"));
            }
            // The format's JSON has integers only, so this is a positive whole number.
            if !value.as_int().is_some_and(|number| number > 0) {
                return Err(format!(
                    "backend.resources.{key} must be a positive integer"
                ));
            }
        }
    }
    Ok(())
}

/// `haex:<name>@<major>.<minor>.<patch>`: a name of lower-case letters, digits and hyphens that
/// starts with a letter, and three numbers of ASCII digits.
fn is_valid_world(world: &str) -> bool {
    let Some((name, version)) = world.strip_prefix("haex:").and_then(|w| w.split_once('@')) else {
        return false;
    };
    let mut chars = name.chars();
    let name_ok = chars.next().is_some_and(|c| c.is_ascii_lowercase())
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    let parts: Vec<&str> = version.split('.').collect();
    name_ok
        && parts.len() == 3
        && parts
            .iter()
            .all(|part| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit()))
}

#[cfg(test)]
mod tests;
