//! Lists the built web app (`dist/`) so it is compiled into the binary.
//! `SPKLO_DIST` (the Dockerfile sets it) must exist; without it, `../dist` is used if it is there.
use std::{env, fmt::Write, fs, path::Path};

fn walk(root: &Path, dir: &Path, out: &mut String) {
    let mut entries: Vec<_> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().path()).collect();
    entries.sort();
    for path in entries {
        if path.is_dir() {
            walk(root, &path, out);
        } else {
            let url = format!("/{}", path.strip_prefix(root).unwrap().to_str().unwrap());
            writeln!(out, "    ({url:?}, include_bytes!({:?})),", path.to_str().unwrap()).unwrap();
        }
    }
}

fn main() {
    println!("cargo:rerun-if-env-changed=SPKLO_DIST");
    let required = env::var("SPKLO_DIST").ok();
    let dist = required.clone().unwrap_or_else(|| "../dist".into());
    println!("cargo:rerun-if-changed={dist}");
    let mut out = String::from("&[\n");
    match fs::canonicalize(&dist) {
        Ok(root) => walk(&root, &root, &mut out),
        Err(e) if required.is_some() => panic!("SPKLO_DIST={dist}: {e}"),
        Err(_) => println!("cargo:warning=no web app at {dist} (npm run build): serving the API only"),
    }
    out.push(']');
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("files.rs"), out).unwrap();
}
