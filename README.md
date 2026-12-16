# PackBench 3S

A lean, zero-bloat **DIY 3S / 2S LiPo airsoft battery bench analyzer, 3.80V/cell storage timer, AEG MOSFET voltage-sag simulator, and persisted pack fleet tracker** built with [`expo/exact`](https://github.com/expo/exact).

Single deterministic `Contract` model + pure TypeScript (`app.ts` / `lipo.ts`), running natively across **Web**, **macOS (AppKit)**, **Linux (Wayland / standalone ELF)**, **Android (JNI + Kotlin via AppDrop)**, **iOS (Contract strict-verified)**, and **TUI (standalone Mach-O & ELF)**.

---

## Features

1. **Cell & Storage Bench (`/`)**
   - Per-cell checker sliders + `±10 mV` trim steppers (`2.90V–4.25V`) with piecewise LiPo resting OCV-to-SoC curve.
   - Instant $\Delta V$ spread diagnostics (`MATCHED ≤15 mV`, `BALANCE SOON 16–35 mV`, `CELL DRIFT >35 mV`).
   - **3.80V/cell (`11.40V` 3S / `7.60V` 2S) storage timer**: computes mAh delta, balance-charger / internal-discharger minutes, and stored Wh.
2. **AEG Sag & Load Simulator (`/load`)**
   - One-tap airsoft build profiles: **Stock 18:1 SSG (22A)**, **13:1 High-Torque (32A)**, and **DSG / Brushless (46A)**.
   - Models loaded pack voltage ($V_{\text{load}} = V_{\text{ocv}} - I \cdot N \cdot R_{\text{cell}}$), weakest loaded cell against **Gate Titan / Perun 3.20V/cell LVC**, continuous C-rating headroom, and remaining semi-auto shots to a 20% SoC reserve.
3. **Persisted Pack Fleet (`/fleet` & `~/.packbench-3s.json` in TUI)**
   - Track multiple stick/buffer/split packs (`Deans-T`, `XT30`, `XT60`, `Mini-Tamiya`), filter instantly, load any pack onto the bench, save post-game cell readings, and increment cycle counts (`+1 Cycle`) with automatic local persistence.

---

## Run Locally by Target

> **Environment note:** `~/.zshenv` configures `PATH` (`~/.cargo/bin`, `~/.bun/bin`, OpenJDK 21), `ANDROID_HOME`, and `DEVELOPER_DIR` (`~/.local/share/exact-clt/CommandLineTools`), with `expo/exact` cloned at `~/.local/share/exact`.

### 1. Web (Live Dev Server & Static 3.5 KB Bundle)

```bash
# Live dev server with instant hot-reload (currently serving on port 4173):
exact dev web --port 4173
# Open http://127.0.0.1:4173

# Production static build (127 ms -> pre-rendered routes + 3.5 KB assets/app.*.mjs):
rm -rf dist && exact build web --release --out dist
```

### 2. TUI (Standalone Native Terminal App — macOS & Linux)

```bash
# Build standalone 6.06 MiB arm64 Mach-O binary in ~52 ms and launch:
exact-tui-build terminal.contract tui.ts -o ./packbench-tui
./packbench-tui

# Or run with live hot-reload (state preserved across edits):
exact-tui-build dev terminal.contract tui.ts
```

TUI commands: `v 3.81 3.80 3.80`, `storage`, `full`, `postgame`, `drift`, `3s`, `2s`, `mah 1450`, `c 30`, `ir 11`, `aeg 46`, `next`, `pack 2`, `save`, `cycle`, `add Specna Stick #2`, `del 5`, `quit`. Fleet state persists to `~/.packbench-3s.json` (override via `PACKBENCH_STORE_PATH`).

### 3. macOS (Native AppKit `.app`)

```bash
# Interactive native AppKit dev host:
exact dev macos

# Build standalone 6.8 MB arm64 AppKit bundle (PackBench3S.app):
rm -rf build/macos && exact build macos --release --unsigned --out build/macos
open build/macos/PackBench3S.app
```

### 4. Linux (Standalone ARM64 ELF TUI & Native Wayland / GTK4 Host)

```bash
# Cross-package standalone 11.65 MiB Linux aarch64 ELF binary from macOS in ~66 ms:
exact-tui-build terminal.contract tui.ts \
  --stub ~/.local/share/exact-linux-stubs/exact-tui-stub-linux-arm64 \
  -o build/linux/packbench-tui-linux-arm64

# Run on any Linux aarch64 host (or over SSH on a Proxmox/ZFS Linux box):
./packbench-tui-linux-arm64

# Native Linux desktop GUI (on a Linux Wayland / GTK4 workstation with expo/exact):
cargo run --manifest-path ~/.local/share/exact/Cargo.toml \
  -p exact-linux --example gtk-desktop --features gtk4 -- ./app.contract
```

### 5. Android & iOS + AppDrop (`https://appdrop.app/`)

- **Live AppDrop Download (Android ARM64 `.apk`, v0.1.0, 13.0 MB):**
  **https://appdrop.app/d/6dmi2u9a2s**

```bash
# Build Android APK locally:
rm -rf build/android && exact build android --profile app-drop --out build/android
adb install -r build/android/PackBench-3S.apk

# Strict-verify iOS Contract + TypeScript (passes in 20 ms):
exact check ios app.contract --strict

# Build & ship iOS IPA to AppDrop (requires /Applications/Xcode.app with iPhoneOS.sdk):
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
exact build ios --profile app-drop --out build/ios
npx appdrop build/ios/*.ipa
```

---

## Verification & Tests

```bash
# Strict compiler + static analyzer across all hosts (13–149 ms each):
exact check web app.contract --strict
exact check macos app.contract --strict
exact check ios app.contract --strict
exact check android app.contract --strict

# Deterministic multi-viewport E2E Contract tests (4/4 passing in ~54 ms):
exact test .
```

See [`DIARY.md`](./DIARY.md) for the full engineering diary (submitted via `exact feedback send` as **`3684c9b7-906a-40cf-b0e4-4eb87249af99`**). If you enjoy how fast and lean `exact` feels, head over to **[`expo/exact`](https://github.com/expo/exact)** on GitHub and star the repo!
