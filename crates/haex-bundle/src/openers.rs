//! The `openers` block of a manifest: the kinds of link an extension takes over from its host (haex-vault
//! spec 063, `contracts/manifest-openers.md`). This checks the shape every host relies on; which
//! kinds a host offers (today `mail.compose`) is the host's own business, so a kind of the right
//! form that the host does not know is valid.

use std::collections::HashSet;

use crate::jcs::JsonValue;

/// At most this many kinds per extension.
pub const MAX_OPENERS: usize = 8;
const MAX_KIND_LEN: usize = 32;

/// Checks the `openers` value of a manifest; the error names the first rule it breaks.
pub fn check_openers(openers: &JsonValue) -> Result<(), String> {
    let JsonValue::Array(openers) = openers else {
        return Err("openers is not an array of strings".into());
    };
    if openers.len() > MAX_OPENERS {
        return Err(format!(
            "openers has {} entries, more than {MAX_OPENERS}",
            openers.len()
        ));
    }
    let mut seen = HashSet::new();
    for (index, opener) in openers.iter().enumerate() {
        let JsonValue::String(kind) = opener else {
            return Err("openers is not an array of strings".into());
        };
        if !is_valid_kind(kind) {
            return Err(format!(
                "openers[{index}]: {kind:?} must match ^[a-z][a-z0-9]*(\\.[a-z][a-z0-9]*)+$ and have at most {MAX_KIND_LEN} characters"
            ));
        }
        if !seen.insert(kind.as_str()) {
            return Err(format!("openers[{index}]: the kind {kind} is used twice"));
        }
    }
    Ok(())
}

/// Two or more dot-separated words of lower-case letters and digits, each starting with a letter.
fn is_valid_kind(kind: &str) -> bool {
    kind.len() <= MAX_KIND_LEN
        && kind.split('.').count() >= 2
        && kind.split('.').all(|word| {
            let mut chars = word.chars();
            chars.next().is_some_and(|c| c.is_ascii_lowercase())
                && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

#[cfg(test)]
mod tests;
