// PackBench 3S — Standalone TUI Runtime Module (`tui.ts`)
// Shares electrical physics & codec with `lipo.ts` and persists fleet state
// to `~/.packbench-3s.json` (override with `PACKBENCH_STORE_PATH`).

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  analyzeBench,
  appendPackRecord,
  buildBenchCard,
  getDefaultPackRecords,
  listFleet,
  removePackRecord,
  updatePackReading,
} from "./lipo";

interface PersistedFile {
  version: number;
  selectedId: string;
  cellCount: number;
  c1Mv: number;
  c2Mv: number;
  c3Mv: number;
  capacityMah: number;
  cRating: number;
  irMohm: number;
  chargerMa: number;
  aegDrawAmps: number;
  packRecords: string[];
}

interface TuiStore extends PersistedFile {
  statusMsg: string;
}

function resolveStorePath(): string {
  const override = process.env.PACKBENCH_STORE_PATH;
  if (override && override.trim().length > 0) {
    return override.trim();
  }
  return path.join(os.homedir(), ".packbench-3s.json");
}

const STORE_PATH = resolveStorePath();

function defaultState(): TuiStore {
  return {
    version: 1,
    selectedId: "p1",
    cellCount: 3,
    c1Mv: 3804,
    c2Mv: 3798,
    c3Mv: 3801,
    capacityMah: 1200,
    cRating: 25,
    irMohm: 13,
    chargerMa: 1200,
    aegDrawAmps: 28,
    packRecords: getDefaultPackRecords(),
    statusMsg: "Ready — type `v 4.18 4.19 4.17`, `full`, `drift`, `aeg 46`, `save`, `cycle`, or `quit`",
  };
}

function loadFromDisk(): TuiStore {
  const fallback = defaultState();
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return fallback;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedFile>;
    return {
      ...fallback,
      ...parsed,
      packRecords:
        Array.isArray(parsed.packRecords) && parsed.packRecords.length > 0
          ? parsed.packRecords
          : fallback.packRecords,
      statusMsg: `Loaded persisted fleet (${Array.isArray(parsed.packRecords) ? parsed.packRecords.length : fallback.packRecords.length} packs) from ${STORE_PATH}`,
    };
  } catch {
    return fallback;
  }
}

function saveToDisk(st: TuiStore): void {
  try {
    const payload: PersistedFile = {
      version: 1,
      selectedId: st.selectedId,
      cellCount: st.cellCount,
      c1Mv: st.c1Mv,
      c2Mv: st.c2Mv,
      c3Mv: st.c3Mv,
      capacityMah: st.capacityMah,
      cRating: st.cRating,
      irMohm: st.irMohm,
      chargerMa: st.chargerMa,
      aegDrawAmps: st.aegDrawAmps,
      packRecords: st.packRecords,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(payload, null, 2), "utf8");
  } catch (err) {
    st.statusMsg = `Disk write warning: ${String(err)}`;
  }
}

const state: TuiStore = tui.hot.state<TuiStore>(
  "packbench-tui",
  loadFromDisk,
  (prev: unknown) => {
    const base = loadFromDisk();
    if (!prev || typeof prev !== "object") return base;
    return { ...base, ...(prev as Partial<TuiStore>) };
  },
);

function toneHex(tone: string): string {
  if (tone === "danger") return "#ff7b72";
  if (tone === "warn") return "#d29922";
  if (tone === "info") return "#58a6ff";
  return "#7ee787";
}

function renderCellBar(mv: number): string {
  const ratio = Math.max(0, Math.min(1, (mv - 3200) / 1000));
  const width = 14;
  const filled = Math.round(ratio * width);
  return `[${"█".repeat(filled)}${"░".repeat(width - filled)}]`;
}

function parseCellInputToMv(token: string): number | null {
  const n = Number(token);
  if (!Number.isFinite(n)) return null;
  // Accept volts (e.g. 3.81) or millivolts (e.g. 3810)
  const mv = n < 20 ? Math.round(n * 1000) : Math.round(n);
  if (mv < 2700 || mv > 4300) return null;
  return mv;
}

export function getSnapshot() {
  const fleet = listFleet(state.packRecords, "", state.selectedId);
  const report = analyzeBench(
    state.cellCount,
    state.c1Mv,
    state.c2Mv,
    state.c3Mv,
    state.capacityMah,
    state.cRating,
    state.irMohm,
    state.chargerMa,
    state.aegDrawAmps,
  );
  const card = buildBenchCard(
    fleet.selected.name,
    state.cellCount,
    state.c1Mv,
    state.c2Mv,
    state.c3Mv,
    state.capacityMah,
    state.cRating,
    state.irMohm,
    state.chargerMa,
    state.aegDrawAmps,
  );

  const cells = report.cells.map((c) => {
    const cellTone =
      c.mv < 3000 || c.mv > 4220
        ? "danger"
        : c.mv >= 3780 && c.mv <= 3850
          ? "good"
          : c.mv < 3550
            ? "warn"
            : "info";
    return {
      id: `c-${c.index}`,
      label: c.label,
      bar: renderCellBar(c.mv),
      volts: `${c.voltsText} (${c.socPct}%)`,
      zone: c.status,
      toneColor: toneHex(cellTone),
    };
  });

  const fleetRows = fleet.packs.map((p) => ({
    id: p.id,
    marker: p.id === fleet.selected.id ? "▸" : " ",
    title: `${p.id}: ${p.name}`,
    metrics: `${p.cells}S ${p.capacityMah}mAh ${p.cRating}C · ${p.packVoltsText} · Δ${p.deltaMv}mV · ${p.cycles} cyc`,
    badge: p.healthBadge,
    badgeColor: toneHex(p.healthTone),
  }));

  return {
    packTitle: fleet.selected.name,
    specSubtitle: `${state.cellCount}S (${report.nominalText}) · ${state.capacityMah} mAh ${state.cRating}C · IR ${state.irMohm} mΩ/c · Charger ${(state.chargerMa / 1000).toFixed(2)}A · ${fleet.selected.cycles} cycles`,
    totalVolts: report.packVoltsText,
    socAndDelta: `${report.packSocPct}% SoC · Δ${report.deltaMv} mV`,
    balanceBadge: report.balanceBadge,
    balanceColor: toneHex(report.balanceTone),
    balanceAdvice: report.balanceAdvice,
    storageAction: report.storageAction.toUpperCase(),
    storageEta: report.storageMinutes === 0 ? "0 min (Ready)" : `~${report.storageMinutes} min (${report.storageDeltaMah} mAh)`,
    storageDetail: report.storageSummary,
    aegHeadline: `AEG Load @ ${state.aegDrawAmps}A: ${report.loadedPackVoltsText} (drop -${report.sagDropVoltsText}) · Weakest ${report.loadedWeakCellVoltsText} · ~${report.estSemiShots} shots`,
    aegVerdict: report.mosfetVerdict,
    aegColor: toneHex(report.mosfetTone),
    exportLine: card.exportLine,
    storePath: STORE_PATH,
    statusMsg: state.statusMsg,
    hotTag: tui.hot.enabled ? `hot:gen${tui.hot.generation}` : "standalone",
    cells,
    fleet: fleetRows,
  };
}

function loadPackIntoBench(id: string): boolean {
  const fleet = listFleet(state.packRecords, "", id);
  const found = fleet.packs.find((p) => p.id.toLowerCase() === id.toLowerCase());
  if (!found) return false;
  state.selectedId = found.id;
  state.cellCount = found.cells;
  state.capacityMah = found.capacityMah;
  state.cRating = found.cRating;
  state.c1Mv = found.c1Mv;
  state.c2Mv = found.c2Mv;
  state.c3Mv = found.c3Mv;
  state.irMohm = found.irMohm;
  state.chargerMa = Math.max(300, Math.min(3000, found.capacityMah));
  saveToDisk(state);
  state.statusMsg = `Loaded ${found.name} (${found.specLine}) into bench`;
  return true;
}

export function executeCommand(rawInput: string) {
  const raw = rawInput.trim().replace(/^\//, "");
  if (!raw) return { ok: true };
  const parts = raw.split(/\s+/);
  const cmd = (parts[0] || "").toLowerCase();

  if (cmd === "q" || cmd === "quit" || cmd === "exit") {
    saveToDisk(state);
    process.exit(0);
    return { ok: true };
  }

  if (cmd === "storage") {
    state.c1Mv = 3802;
    state.c2Mv = 3800;
    state.c3Mv = 3798;
    state.statusMsg = "Applied 3.80V/cell storage resting preset";
  } else if (cmd === "full") {
    state.c1Mv = 4198;
    state.c2Mv = 4194;
    state.c3Mv = 4196;
    state.statusMsg = "Applied 4.20V/cell full-charge preset";
  } else if (cmd === "postgame" || cmd === "low") {
    state.c1Mv = 3665;
    state.c2Mv = 3652;
    state.c3Mv = 3658;
    state.statusMsg = "Applied post-skirmish depleted preset (~11% SoC)";
  } else if (cmd === "drift") {
    state.c1Mv = 3820;
    state.c2Mv = 3762;
    state.c3Mv = 3814;
    state.statusMsg = "Simulated 58 mV weak-cell drift on Cell 2";
  } else if (cmd === "2s") {
    state.cellCount = 2;
    state.statusMsg = "Switched bench to 2S (7.4V) topology";
  } else if (cmd === "3s") {
    state.cellCount = 3;
    state.statusMsg = "Switched bench to 3S (11.1V) topology";
  } else if (cmd === "v" && parts.length >= 3) {
    const v1 = parseCellInputToMv(parts[1] || "");
    const v2 = parseCellInputToMv(parts[2] || "");
    const v3 = parts[3] ? parseCellInputToMv(parts[3]) : state.c3Mv;
    if (v1 !== null && v2 !== null && v3 !== null) {
      state.c1Mv = v1;
      state.c2Mv = v2;
      if (parts[3]) {
        state.cellCount = 3;
        state.c3Mv = v3;
      } else {
        state.cellCount = 2;
      }
      state.statusMsg = `Updated cells -> C1:${(state.c1Mv / 1000).toFixed(3)}V C2:${(state.c2Mv / 1000).toFixed(3)}V${state.cellCount === 3 ? ` C3:${(state.c3Mv / 1000).toFixed(3)}V` : ""}`;
    } else {
      state.statusMsg = "Usage: v <c1> <c2> [c3] in V (3.80) or mV (3800), range 2.70V..4.30V";
    }
  } else if ((cmd === "c1" || cmd === "c2" || cmd === "c3") && parts[1]) {
    const mv = parseCellInputToMv(parts[1]);
    if (mv !== null) {
      if (cmd === "c1") state.c1Mv = mv;
      if (cmd === "c2") state.c2Mv = mv;
      if (cmd === "c3") state.c3Mv = mv;
      state.statusMsg = `Set ${cmd.toUpperCase()} to ${(mv / 1000).toFixed(3)}V`;
    } else {
      state.statusMsg = `Invalid voltage "${parts[1]}" (expected 2.70..4.30V or 2700..4300mV)`;
    }
  } else if (cmd === "mah" && parts[1]) {
    const mah = Math.round(Number(parts[1]));
    if (Number.isFinite(mah) && mah >= 300 && mah <= 6000) {
      state.capacityMah = mah;
      state.statusMsg = `Set pack capacity to ${mah} mAh (1C = ${(mah / 1000).toFixed(2)}A)`;
    }
  } else if (cmd === "c" && parts[1]) {
    const cRate = Math.round(Number(parts[1]));
    if (Number.isFinite(cRate) && cRate >= 10 && cRate <= 100) {
      state.cRating = cRate;
      state.statusMsg = `Set continuous discharge rating to ${cRate}C`;
    }
  } else if (cmd === "ir" && parts[1]) {
    const ir = Math.round(Number(parts[1]));
    if (Number.isFinite(ir) && ir >= 2 && ir <= 80) {
      state.irMohm = ir;
      state.statusMsg = `Set internal resistance to ${ir} mΩ/cell`;
    }
  } else if (cmd === "aeg" && parts[1]) {
    const amps = Math.round(Number(parts[1]));
    if (Number.isFinite(amps) && amps >= 5 && amps <= 80) {
      state.aegDrawAmps = amps;
      state.statusMsg = `Set AEG motor load to ${amps}A`;
    }
  } else if (cmd === "next") {
    const fleet = listFleet(state.packRecords, "", state.selectedId);
    const idx = fleet.packs.findIndex((p) => p.id === fleet.selected.id);
    const nextPack = fleet.packs[(idx + 1) % fleet.packs.length];
    if (nextPack) loadPackIntoBench(nextPack.id);
  } else if (cmd === "pack" && parts[1]) {
    const arg = parts[1].startsWith("p") ? parts[1] : `p${parts[1]}`;
    if (!loadPackIntoBench(arg)) {
      state.statusMsg = `Pack "${parts[1]}" not found`;
    }
  } else if (cmd === "save") {
    state.packRecords = updatePackReading(
      state.packRecords,
      state.selectedId,
      state.cellCount,
      state.c1Mv,
      state.c2Mv,
      state.c3Mv,
      state.irMohm,
      0,
    );
    saveToDisk(state);
    state.statusMsg = `Saved current voltages to ${STORE_PATH}`;
  } else if (cmd === "cycle") {
    state.packRecords = updatePackReading(
      state.packRecords,
      state.selectedId,
      state.cellCount,
      state.c1Mv,
      state.c2Mv,
      state.c3Mv,
      state.irMohm,
      1,
    );
    saveToDisk(state);
    state.statusMsg = `Logged +1 skirmish cycle and persisted to ${STORE_PATH}`;
  } else if (cmd === "add") {
    const label = parts.slice(1).join(" ").trim() || `Airsoft ${state.cellCount}S ${state.capacityMah}mAh`;
    state.packRecords = appendPackRecord(
      state.packRecords,
      label,
      state.cellCount,
      state.capacityMah,
      state.cRating,
      "Deans-T",
      state.c1Mv,
      state.c2Mv,
      state.c3Mv,
      state.irMohm,
    );
    const newest = listFleet(state.packRecords, "", state.selectedId).packs.slice(-1)[0];
    if (newest) state.selectedId = newest.id;
    saveToDisk(state);
    state.statusMsg = `Added "${label}" (${state.selectedId}) to ${STORE_PATH}`;
  } else if (cmd === "del" && parts[1]) {
    const targetId = parts[1].startsWith("p") ? parts[1] : `p${parts[1]}`;
    state.packRecords = removePackRecord(state.packRecords, targetId);
    const fleet = listFleet(state.packRecords, "", state.selectedId);
    state.selectedId = fleet.selected.id;
    saveToDisk(state);
    state.statusMsg = `Removed ${targetId} (active: ${state.selectedId})`;
  } else {
    state.statusMsg = `Unknown command "${raw}". Try: v 3.81 3.80 3.80 | storage | full | drift | aeg 46 | next | save | cycle | add <name> | quit`;
  }

  tui.invalidate("getSnapshot");
  return { ok: true };
}
