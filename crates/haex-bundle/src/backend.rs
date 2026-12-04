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
const BLOCK_KEYS: [&str; 3] = ["component", "world", "resources"];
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
mod tests {
    use super::check_backend;
    use crate::jcs::parse_restricted;
    use crate::sign::SignedFile;

    const BUNDLE: &[&str] = &["index.html", "backend/backend.wasm", "backend/other.txt"];

    fn files() -> Vec<SignedFile> {
        BUNDLE
            .iter()
            .map(|path| SignedFile {
                path: (*path).to_owned(),
                sha256: "0".repeat(64),
                size: 1,
            })
            .collect()
    }

    fn check(json: &str) -> Result<(), String> {
        check_backend(&parse_restricted(json).unwrap(), &files())
    }

    fn block(extra: &str) -> String {
        format!(r#"{{"component":"backend/backend.wasm","world":"haex:backend@0.1.0"{extra}}}"#)
    }

    #[test]
    fn accepts_a_valid_block_with_and_without_resources() {
        assert_eq!(check(&block("")), Ok(()));
        assert_eq!(
            check(&block(
                r#","resources":{"wallClockMs":5000,"memoryMiB":128,"fuel":2000000000}"#
            )),
            Ok(())
        );
        assert_eq!(check(&block(r#","resources":{}"#)), Ok(()));
        assert_eq!(check(&block(r#","resources":{"fuel":1}"#)), Ok(()));
    }

    #[test]
    fn rejects_what_is_not_an_object() {
        for json in ["[]", r#""backend""#, "1", "true"] {
            assert_eq!(
                check(json).unwrap_err(),
                "backend is not an object",
                "{json}"
            );
        }
    }

    #[test]
    fn rejects_an_unknown_key_in_the_block_and_names_it() {
        let error = check(&block(r#","extra":1"#)).unwrap_err();
        assert_eq!(error, r#"backend has the unknown key "extra""#);
    }

    #[test]
    fn rejects_a_component_that_is_missing_or_not_a_string() {
        for json in [
            r#"{"world":"haex:backend@0.1.0"}"#,
            r#"{"component":1,"world":"haex:backend@0.1.0"}"#,
            r#"{"component":null,"world":"haex:backend@0.1.0"}"#,
        ] {
            let error = check(json).unwrap_err();
            assert_eq!(
                error, "backend.component is missing or not a string",
                "{json}"
            );
        }
    }

    #[test]
    fn rejects_a_component_path_that_breaks_the_bundle_path_rule() {
        for path in [
            "/backend/backend.wasm",
            "../backend.wasm",
            "backend//b.wasm",
            "back\\\\end.wasm",
            "",
        ] {
            let json = format!(r#"{{"component":"{path}","world":"haex:backend@0.1.0"}}"#);
            let error = check(&json).unwrap_err();
            assert!(
                error.starts_with("backend.component ")
                    && error.contains(" is not a valid bundle path ("),
                "{path}: {error}"
            );
        }
    }

    #[test]
    fn rejects_a_component_that_does_not_end_in_wasm() {
        let json = r#"{"component":"backend/other.txt","world":"haex:backend@0.1.0"}"#;
        assert_eq!(
            check(json).unwrap_err(),
            r#"backend.component "backend/other.txt" must end in .wasm"#
        );
    }

    #[test]
    fn rejects_a_component_that_is_not_a_file_of_the_bundle() {
        let json = r#"{"component":"backend/missing.wasm","world":"haex:backend@0.1.0"}"#;
        assert_eq!(
            check(json).unwrap_err(),
            r#"backend.component "backend/missing.wasm" is not a file of the bundle"#
        );
    }

    #[test]
    fn accepts_a_world_of_the_right_form_whatever_the_host_supports() {
        for world in [
            "haex:backend@0.1.0",
            "haex:a-b2@10.20.30",
            "haex:x@9.9.9",
            "haex:backend@01.2.3",
        ] {
            let json = format!(r#"{{"component":"backend/backend.wasm","world":"{world}"}}"#);
            assert_eq!(check(&json), Ok(()), "{world}");
        }
    }

    #[test]
    fn rejects_a_world_that_is_missing_or_not_a_string() {
        for json in [
            r#"{"component":"backend/backend.wasm"}"#,
            r#"{"component":"backend/backend.wasm","world":3}"#,
        ] {
            assert_eq!(
                check(json).unwrap_err(),
                "backend.world is missing or not a string",
                "{json}"
            );
        }
    }

    #[test]
    fn rejects_a_world_off_the_pattern() {
        for world in [
            "",
            "haex:backend",
            "haex:backend@1.2",
            "haex:backend@1.2.3.4",
            "haex:Backend@1.2.3",
            "haex:@1.2.3",
            "haex:1ab@1.2.3",
            "haex:back_end@1.2.3",
            "backend@0.1.0",
            "haex:backend@a.b.c",
            "haex:backend@1.2.x",
            "haex:backend@1..3",
            "haex:backend@-1.2.3",
            " haex:backend@0.1.0",
            "haex:backend@0.1.0 ",
        ] {
            let json = format!(r#"{{"component":"backend/backend.wasm","world":"{world}"}}"#);
            let error = check(&json).unwrap_err();
            assert_eq!(
                error, "backend.world must have the form haex:<name>@<major>.<minor>.<patch>",
                "{world:?}"
            );
        }
    }

    #[test]
    fn rejects_resources_that_are_not_an_object() {
        for extra in [
            r#","resources":[]"#,
            r#","resources":5"#,
            r#","resources":"x""#,
        ] {
            let error = check(&block(extra)).unwrap_err();
            assert_eq!(error, "backend.resources is not an object", "{extra}");
        }
    }

    #[test]
    fn rejects_an_unknown_resource_key_and_names_it() {
        let error = check(&block(r#","resources":{"cpuMs":5}"#)).unwrap_err();
        assert_eq!(error, r#"backend.resources has the unknown key "cpuMs""#);
    }

    #[test]
    fn rejects_a_resource_that_is_not_a_positive_integer_and_names_the_key() {
        // The format's JSON has integers only (`jcs.rs`), so a fraction never gets this far.
        for value in ["0", "-1", r#""5""#, "true", "null", "[]", "{}"] {
            let extra = format!(r#","resources":{{"memoryMiB":{value}}}"#);
            let error = check(&block(&extra)).unwrap_err();
            assert_eq!(
                error, "backend.resources.memoryMiB must be a positive integer",
                "{value}"
            );
        }
    }

    #[test]
    fn names_the_first_broken_rule_when_several_are_broken() {
        // Not an object comes before keys, keys before component, component before world,
        // world before resources.
        let json = r#"{"extra":1,"world":"nope","resources":{"fuel":0}}"#;
        assert_eq!(
            check(json).unwrap_err(),
            r#"backend has the unknown key "extra""#
        );
        let json = r#"{"world":"nope","resources":{"fuel":0}}"#;
        assert_eq!(
            check(json).unwrap_err(),
            "backend.component is missing or not a string"
        );
        let json = r#"{"component":"backend/backend.wasm","world":"nope","resources":{"fuel":0}}"#;
        assert!(check(json)
            .unwrap_err()
            .starts_with("backend.world must have the form"));
    }
}
