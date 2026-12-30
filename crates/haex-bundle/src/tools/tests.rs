use super::check_tools;
use crate::jcs::parse_restricted;

#[test]
fn rejects_unsupported_keywords_in_nested_property_schemas() {
    let manifest = parse_restricted(
        r#"[{"name":"count_unread","title":{"de":"Ungelesene zählen","en":"Count unread"},"description":"Counts unread items.","inputSchema":{"type":"object","properties":{"count":{"type":"integer","minimum":0}}},"effect":"read","examples":{"de":["Wie viele ungelesene habe ich?"],"en":["How many unread do I have?"]}}]"#,
    )
    .unwrap();

    let error = check_tools(&manifest).unwrap_err();
    assert!(error.contains("unknown key minimum"), "{error}");
}

#[test]
fn rejects_unsupported_keywords_in_array_item_schemas() {
    let manifest = parse_restricted(
        r#"[{"name":"count_unread","title":{"de":"Ungelesene zählen","en":"Count unread"},"description":"Counts unread items.","inputSchema":{"type":"object","properties":{"tags":{"type":"array","items":{"type":"string","pattern":".*"}}}},"effect":"read","examples":{"de":["Wie viele ungelesene habe ich?"],"en":["How many unread do I have?"]}}]"#,
    )
    .unwrap();

    let error = check_tools(&manifest).unwrap_err();
    assert!(error.contains("unknown key pattern"), "{error}");
}

fn tool_with(extra: &str) -> crate::jcs::JsonValue {
    parse_restricted(&format!(
        r#"[{{"name":"fetch","title":{{"de":"Holen","en":"Fetch"}},"description":"Fetches.","inputSchema":{{"type":"object"}},"effect":"read","examples":{{"de":["Hole."],"en":["Fetch."]}}{extra}}}]"#
    ))
    .unwrap()
}

#[test]
fn accepts_backend_as_a_boolean_and_nothing_else() {
    assert_eq!(check_tools(&tool_with(r#","backend":true"#)), Ok(()));
    assert_eq!(check_tools(&tool_with(r#","backend":false"#)), Ok(()));
    for value in ["1", r#""yes""#, "null"] {
        let error = check_tools(&tool_with(&format!(r#","backend":{value}"#))).unwrap_err();
        assert!(error.contains("backend is not true or false"), "{error}");
    }
}
