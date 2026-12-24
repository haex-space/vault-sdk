use super::ErrorKind;

#[test]
fn all_lists_every_kind_once() {
    // No wildcard arm: a new kind fails to compile here until it is added to `ALL`.
    let position = |kind: ErrorKind| match kind {
        ErrorKind::ArchiveTooLarge => 0,
        ErrorKind::ArchiveInvalid => 1,
        ErrorKind::EntryPathInvalid => 2,
        ErrorKind::EntryDuplicate => 3,
        ErrorKind::EntryTooLarge => 4,
        ErrorKind::EntryRatio => 5,
        ErrorKind::EntryKind => 6,
        ErrorKind::ManifestNotCanonical => 7,
        ErrorKind::ManifestInvalid => 8,
        ErrorKind::FileMismatch => 9,
        ErrorKind::PublicKeyMismatch => 10,
        ErrorKind::SignatureInvalid => 11,
        ErrorKind::LegacySignatureFormat => 12,
    };
    for (i, kind) in ErrorKind::ALL.into_iter().enumerate() {
        assert_eq!(position(kind), i);
    }
}
