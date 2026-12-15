# Engineering Diary — Building PackBench 3S with `expo/exact`

- **Authoring Diary v2 ID:** `3684c9b7-906a-40cf-b0e4-4eb87249af99` (`exact feedback send`)
- **Exact Revision:** `c197bc25cbdcc4428436ee7f8821593d0af7cd4d` (`exact 0.1.0`)
- **Host Machine:** Apple Silicon Mac (`aarch64-apple-darwin`), macOS CommandLineTools (no full `Xcode.app`), OpenJDK 21, Android SDK 36 / NDK 27.1, Docker Desktop (`linux/arm64`)

---

## 1. Measured Build & Verification Speeds

| Target / Command | Artifact | Wall Time | Notes |
|---|---|---:|---|
| `exact check android app.contract --strict` | Strict static + layout check | **13 ms** | 0 errors, 0 warnings |
| `exact check ios app.contract --strict` | Strict static + layout check | **20 ms** | 0 errors, 0 warnings |
| `exact check web app.contract --strict` | Strict check + `tsc` + static specialization | **119 ms** | Includes full TypeScript check |
| `exact check macos app.contract --strict` | Strict check + `ibex3` bytecode check | **149 ms** | Includes `exact-ts-build` `.ibc` |
| `exact test .` | 4 multi-viewport E2E tests (`390x844` & `1040x760`) | **54 ms** | Full route, slider, preset & persistence coverage |
| `exact-tui-build terminal.contract tui.ts` | `./packbench-tui` (**6.06 MiB** Mach-O) | **52 ms** | `contract 30 ms, bundle 0 ms, compile 12 ms, package 2 ms` |
| `exact-tui-build ... --stub exact-tui-stub-linux-arm64` | `packbench-tui-linux-arm64` (**11.65 MiB** ELF) | **66 ms** | Cross-OS Linux ELF packaged directly from macOS |
| `exact build web --release --out dist` | 6 static files + **3,533 B** (`3.5 KB`) ESM | **127 ms** | Pre-rendered `/`, `/load`, `/fleet` HTML + zero-framework JS |
| `exact build macos --release --unsigned` | `PackBench3S.app` (**6.8 MB** AppKit bundle) | **109.0 s** | Native Swift/AppKit + `88 KB plan.bin` + `3.7 KB app.ibc` |
| `exact build android --profile app-drop` | `PackBench-3S.apk` (**13.0 MB** ARM64 APK) | **150.5 s** | Cold Cargo NDK (`aarch64-linux-android`) + Kotlin + D8 |

---

## 2. Where `exact` Really Shone (Wins)

1. **Deterministic Snapshot Action Semantics (`analyze-read-after-assign`):**
   When authoring `saveToSelectedPack` and `logCycleOnSelected`, I initially mutated `packRecords` and then interpolated `${selectedPack.name}` into `statusNote` in the same `action`. Exact immediately flagged `analyze-read-after-assign` in 34 ms, explaining that `action` blocks evaluate against a pre-action snapshot so reads after writes do not see post-mutation derived state. Hoisting `let targetId = selectedPack.id` before assigning `packRecords` eliminated a subtle state-ordering bug at compile time.
2. **Compile-Time Accessibility, Layout, and Termination Proofs (`--strict`):**
   `--strict` caught real UI defects before opening a browser or native window:
   - `lower-termination-bound`: required explicit `.slice(0, 256)` bounds on serialized string splits so loop termination (<65,536 steps) is statically guaranteed.
   - `lower-count-plural`: caught `"${n} cycles"` and `"Est. ${n} shots"` missing singular/plural handling in `aria-label` and visible text.
   - `lower-text-px-width`: prevented fixed `px` widths on radio button containers that clip when system font scaling increases (`rem` / flex sizing passed cleanly).
   - `lower-colour-one-scheme`: enforced `light-dark(...)` pairs on every custom color token so light and dark themes never drift.
3. **Static Web Specialization & Sub-100ms TUI Packaging:**
   `exact build web --release` compiled an 840-line multi-route reactive app + TypeScript source down to **3.5 KB** of specialized ESM (`app.ac88a0533204.mjs`) in **127 ms**, and `exact-tui-build` produced standalone single-file macOS Mach-O and Linux ELF binaries in **52–66 ms** with zero runtime dependencies.

---

## 3. Honest Friction Points & Bugs Found (Submitted in `3684c9b7-906a-40cf-b0e4-4eb87249af99`)

1. **`exact build android --profile app-drop` omits `versionCode` / `versionName` for AppDrop (`[n-006]`):**
   `exact build android --profile app-drop` built and signed `app.apk` cleanly, **but** `npx appdrop` rejected the output with `"The APK has invalid Android metadata"`. Inspecting with `aapt2 dump badging` revealed `versionCode='' versionName=''`: `android/hybrid/app/src/main/AndroidManifest.xml` omits `android:versionCode` and `android:versionName` (unlike `android/tool/src/activity.rs`), and `android/hybrid/build.sh` calls `aapt2 link` without `--version-code` / `--version-name`. Re-linking the staged APK with `versionCode="1"` and `versionName="0.1.0"` let `npx appdrop` publish immediately to `https://appdrop.app/d/6dmi2u9a2s`.
2. **`exact verify .` assumes a Rust `data/Cargo.toml` crate (`[n-005]`):**
   On pure Contract + TypeScript (`app.ts`) apps with no Rust `data/` crate, `exact verify .` exits with `cli.internal` (`failed to read .../data/Cargo.toml: No such file or directory`), and `exact verify` without `.` exits with `session.no-app` (whereas `exact build web` and `exact dev web` disallow `.` and operate on `cwd`).
3. **CLI Target Asymmetry Between `exact check`, `exact test`, and `exact build` (`[n-004]`):**
   `exact check web app.contract` takes the `.contract` file path, `exact test .` requires the `.` directory path so sibling `app.ts` sources are bound (passing `app.contract` fails with `session.refused`), and `exact build <host>` takes no path argument. Aligning all verbs to default to `.` when `app.json` + `app.contract` are in `cwd` would remove trial-and-error.
4. **Toolchain Bootstrap on CommandLineTools-Only macOS (`[n-001]`, `[n-002]`):**
   - `exact` expects `$DEVELOPER_DIR/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk` (Xcode layout), whereas CommandLineTools installs `MacOSX.sdk` under `/Library/Developer/CommandLineTools/SDKs/`. Creating a lightweight symlink tree under `~/.local/share/exact-clt/CommandLineTools` let native macOS AppKit `.app` builds succeed without installing full `Xcode.app` (though iOS `.ipa` compilation genuinely requires `iPhoneOS.sdk` from `Xcode.app`, and `--dmg` hit `hdiutil: makehybrid failed - Operation not permitted` in non-GUI shell context).
   - Building `exact` from git source requires populating `~/.cache/exact/ts-tools/` (`esbuild@0.28.2`, `tsgo` `7.0.2`, and `exact-ts-build`); an `exact setup --install-ts-tools` helper would make source-built installs effortless.
5. **First-Class `exact build/dev linux` CLI Plumbing (`[n-009]`):**
   `host/linux` (`exact-linux`) already has a clean pure-Rust Wayland (`xdg_toplevel` + `wl_shm`) + headless software renderer and GTK4 host trial that compiled and passed native tests on Debian Bookworm `aarch64`. Exposing `linux` alongside `macos`/`windows`/`web`/`ios`/`android` in the top-level `exact` CLI will make Linux desktop discovery seamless.
