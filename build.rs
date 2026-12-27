use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::{env, fs};

const EMBEDDED_DIRECTORIES: [&str; 2] = ["public", "resources/views"];

fn main() {
    println!("cargo::rerun-if-changed=database/migrations");
    println!("cargo::rerun-if-changed=database/schema");

    let release = env::var("PROFILE").is_ok_and(|profile| profile == "release");
    let manifest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("cargo sets CARGO_MANIFEST_DIR"));

    let mut files = Vec::new();
    if release {
        for directory in EMBEDDED_DIRECTORIES {
            println!("cargo::rerun-if-changed={directory}");
            collect(&manifest, &manifest.join(directory), &mut files);
        }
        assert!(
            files.iter().any(|(relative, _)| relative == "public/build/manifest.json"),
            "run `npm run build` before `cargo build --release` so the frontend is embedded in the binary"
        );
    }

    let mut source = String::from("pub static FILES: &[(&str, &[u8])] = &[\n");
    for (relative, absolute) in &files {
        writeln!(source, "    ({relative:?}, include_bytes!({:?})),", absolute.display().to_string()).unwrap();
    }
    source.push_str("];\n");

    let out = PathBuf::from(env::var("OUT_DIR").expect("cargo sets OUT_DIR")).join("embedded_files.rs");
    fs::write(out, source).expect("failed to write the embedded file list");
}

fn collect(root: &Path, directory: &Path, files: &mut Vec<(String, PathBuf)>) {
    let Ok(entries) = fs::read_dir(directory) else {
        return;
    };
    let mut entries: Vec<_> = entries.flatten().collect();
    entries.sort_by_key(fs::DirEntry::file_name);

    for entry in entries {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || name == "hot" {
            continue;
        }
        if path.is_dir() {
            collect(root, &path, files);
        } else if let Ok(relative) = path.strip_prefix(root) {
            files.push((relative.to_string_lossy().replace('\\', "/"), path));
        }
    }
}
