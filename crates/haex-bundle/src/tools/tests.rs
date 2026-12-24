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
