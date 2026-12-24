//! The deterministic writer of the zip layer.

use std::io::Write;

use flate2::{write::DeflateEncoder, Compression};

use super::{
    CENTRAL_HEADER, END_OF_CENTRAL_DIRECTORY, FLAG_UTF8, HOST_UNIX, LOCAL_HEADER, METHOD_DEFLATE,
    METHOD_STORED, UNIX_REGULAR_FILE,
};
use crate::format::limits;
use crate::Entry;

const DOS_DATE_1980_01_01: u16 = (1 << 5) | 1;

/// Deflate only when it saves space and keeps the entry within the ratio limit.
fn compress(data: &[u8]) -> (u16, Vec<u8>) {
    if !data.is_empty() {
        let mut encoder = DeflateEncoder::new(Vec::new(), Compression::best());
        let deflated = encoder
            .write_all(data)
            .and_then(|()| encoder.finish())
            .expect("deflating into memory cannot fail");
        if deflated.len() < data.len() && data.len() as u64 <= deflated.len() as u64 * limits::RATIO
        {
            return (METHOD_DEFLATE, deflated);
        }
    }
    (METHOD_STORED, data.to_vec())
}

fn u16_le(out: &mut Vec<u8>, value: u16) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn u32_le(out: &mut Vec<u8>, value: u32) {
    out.extend_from_slice(&value.to_le_bytes());
}

/// Writes `entries` in the given order as a deterministic zip archive: fixed modification time,
/// no directory entries, no extra fields, UTF-8 names, Unix regular-file mode.
///
/// # Panics
/// If the archive does not fit the classic zip format (more than 65 535 entries or 4 GiB), which a
/// signed bundle never reaches.
pub fn write_archive(entries: &[Entry]) -> Vec<u8> {
    let count = u16::try_from(entries.len()).expect("too many entries for a zip archive");
    let size32 = |n: usize| u32::try_from(n).expect("bundle too large for a zip archive");
    let mut out = Vec::new();
    let mut central = Vec::new();
    for entry in entries {
        let name = entry.path.as_bytes();
        let (method, payload) = compress(&entry.data);
        let crc = crc32fast::hash(&entry.data);
        let offset = size32(out.len());

        u32_le(&mut out, LOCAL_HEADER);
        u16_le(&mut out, 20);
        u16_le(&mut out, FLAG_UTF8);
        u16_le(&mut out, method);
        u16_le(&mut out, 0);
        u16_le(&mut out, DOS_DATE_1980_01_01);
        u32_le(&mut out, crc);
        u32_le(&mut out, size32(payload.len()));
        u32_le(&mut out, size32(entry.data.len()));
        u16_le(&mut out, name.len() as u16);
        u16_le(&mut out, 0);
        out.extend_from_slice(name);
        out.extend_from_slice(&payload);

        u32_le(&mut central, CENTRAL_HEADER);
        u16_le(&mut central, (HOST_UNIX << 8) | 20);
        u16_le(&mut central, 20);
        u16_le(&mut central, FLAG_UTF8);
        u16_le(&mut central, method);
        u16_le(&mut central, 0);
        u16_le(&mut central, DOS_DATE_1980_01_01);
        u32_le(&mut central, crc);
        u32_le(&mut central, size32(payload.len()));
        u32_le(&mut central, size32(entry.data.len()));
        u16_le(&mut central, name.len() as u16);
        u16_le(&mut central, 0); // extra
        u16_le(&mut central, 0); // comment
        u16_le(&mut central, 0); // disk
        u16_le(&mut central, 0); // internal attributes
        u32_le(&mut central, (UNIX_REGULAR_FILE | 0o644) << 16);
        u32_le(&mut central, offset);
        central.extend_from_slice(name);
    }
    let central_offset = size32(out.len());
    let central_size = size32(central.len());
    out.extend_from_slice(&central);
    u32_le(&mut out, END_OF_CENTRAL_DIRECTORY);
    u16_le(&mut out, 0);
    u16_le(&mut out, 0);
    u16_le(&mut out, count);
    u16_le(&mut out, count);
    u32_le(&mut out, central_size);
    u32_le(&mut out, central_offset);
    u16_le(&mut out, 0);
    out
}
