// Pure zero-dependency 2S/3S LiPo electrical telemetry, storage timing,
// AEG MOSFET voltage-sag model, and deterministic pack fleet serialization.
// Shared across Web, macOS, iOS, Android, Linux, and Terminal TUI.

export interface CellTelemetry {
  index: number;
  label: string;
  mv: number;
  voltsText: string;
  socPct: number;
  barRatio: string;
  deltaFromMinMv: number;
  deltaLabel: string;
  status: string;
}

export interface BenchReport {
  packVoltsText: string;
  nominalText: string;
  avgVoltsText: string;
  minVoltsText: string;
  maxVoltsText: string;
  packSocPct: number;
  socProgressRatio: string;
  deltaMv: number;
  balanceBadge: string;
  balanceTone: string;
  balanceAdvice: string;
  storageTargetText: string;
  storageAction: string;
  storageDeltaMah: number;
  storageMinutes: number;
  storageSummary: string;
  safeOneCAmpsText: string;
  energyTotalWhText: string;
  energyStoredWhText: string;
  contLimitAmpsText: string;
  burstLimitAmpsText: string;
  headroomPct: number;
  sagDropVoltsText: string;
  loadedPackVoltsText: string;
  loadedWeakCellVoltsText: string;
  mosfetVerdict: string;
  mosfetTone: string;
  mosfetDetail: string;
  estSemiShots: number;
  irHealthBadge: string;
  cells: CellTelemetry[];
}

export interface PackItem {
  id: string;
  name: string;
  cells: number;
  capacityMah: number;
  cRating: number;
  connector: string;
  c1Mv: number;
  c2Mv: number;
  c3Mv: number;
  irMohm: number;
  cycles: number;
  packVoltsText: string;
  socPct: number;
  deltaMv: number;
  healthBadge: string;
  healthTone: string;
  specLine: string;
  cellSummary: string;
}

export interface FleetView {
  packs: PackItem[];
  totalCount: number;
  storageReadyCount: number;
  attentionCount: number;
  selected: PackItem;
}

export function getDefaultPackRecords(): string[] {
  return [
    "p1|Turnigy Nano-Tech Stick|3|1200|25|Deans-T|3804|3798|3801|13|14",
    "p2|Gens Ace 25C Buffer|3|1450|30|XT30|4192|4186|4190|10|8",
    "p3|Matrix High-ROF Brick|3|1000|20|Deans-T|3685|3728|3642|24|31",
    "p4|Nuprol Backup Split|2|1500|20|Mini-Tamiya|3812|3806|3800|16|19",
  ];
}

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

function lerpSoc(
  mv: number,
  loMv: number,
  hiMv: number,
  loSoc: number,
  hiSoc: number,
): number {
  return Math.round(loSoc + ((mv - loMv) * (hiSoc - loSoc)) / (hiMv - loMv));
}

export function formatVoltsFromMv(mv: number, decimals = 2): string {
  const safe = Number.isFinite(mv) ? mv : 0;
  return `${(safe / 1000).toFixed(decimals)}V`;
}

export function cellMvToSocPct(mv: number): number {
  if (mv >= 4200) return 100;
  if (mv >= 4150) return lerpSoc(mv, 4150, 4200, 95, 100);
  if (mv >= 4110) return lerpSoc(mv, 4110, 4150, 90, 95);
  if (mv >= 4080) return lerpSoc(mv, 4080, 4110, 85, 90);
  if (mv >= 4020) return lerpSoc(mv, 4020, 4080, 80, 85);
  if (mv >= 3980) return lerpSoc(mv, 3980, 4020, 75, 80);
  if (mv >= 3950) return lerpSoc(mv, 3950, 3980, 70, 75);
  if (mv >= 3910) return lerpSoc(mv, 3910, 3950, 65, 70);
  if (mv >= 3870) return lerpSoc(mv, 3870, 3910, 60, 65);
  if (mv >= 3850) return lerpSoc(mv, 3850, 3870, 55, 60);
  if (mv >= 3820) return lerpSoc(mv, 3820, 3850, 45, 55);
  if (mv >= 3800) return lerpSoc(mv, 3800, 3820, 38, 45);
  if (mv >= 3770) return lerpSoc(mv, 3770, 3800, 30, 38);
  if (mv >= 3750) return lerpSoc(mv, 3750, 3770, 24, 30);
  if (mv >= 3730) return lerpSoc(mv, 3730, 3750, 18, 24);
  if (mv >= 3710) return lerpSoc(mv, 3710, 3730, 14, 18);
  if (mv >= 3690) return lerpSoc(mv, 3690, 3710, 10, 14);
  if (mv >= 3610) return lerpSoc(mv, 3610, 3690, 5, 10);
  if (mv > 3300) return lerpSoc(mv, 3300, 3610, 0, 5);
  return 0;
}

export function analyzeBench(
  cellCountRaw: number,
  c1Raw: number,
  c2Raw: number,
  c3Raw: number,
  capacityMahRaw: number,
  cRatingRaw: number,
  irMohmRaw: number,
  chargerMaRaw: number,
  aegDrawAmpsRaw: number,
): BenchReport {
  const cellCount = cellCountRaw === 2 ? 2 : 3;
  const c1 = clamp(Math.round(c1Raw), 2700, 4300);
  const c2 = clamp(Math.round(c2Raw), 2700, 4300);
  const c3 = clamp(Math.round(c3Raw), 2700, 4300);
  const activeMvs = cellCount === 2 ? [c1, c2] : [c1, c2, c3];

  const capacityMah = clamp(Math.round(capacityMahRaw), 300, 6000);
  const cRating = clamp(Math.round(cRatingRaw), 10, 100);
  const irMohm = clamp(Math.round(irMohmRaw), 2, 80);
  const chargerMa = clamp(Math.round(chargerMaRaw), 100, 5000);
  const aegDrawAmps = clamp(Math.round(aegDrawAmpsRaw), 5, 80);

  const minMv = Math.min(...activeMvs);
  const maxMv = Math.max(...activeMvs);
  const sumMv = activeMvs.reduce((a, b) => a + b, 0);
  const avgMv = Math.round(sumMv / cellCount);
  const deltaMv = maxMv - minMv;

  const cells: CellTelemetry[] = activeMvs.map((mv, idx) => {
    const soc = cellMvToSocPct(mv);
    const ratio = clamp((mv - 3200) / 1000, 0.04, 1);
    const diff = mv - minMv;
    let status = "Nominal";
    if (mv < 3000) status = "CRITICAL LOW";
    else if (mv > 4220) status = "OVERCHARGE";
    else if (mv >= 3780 && mv <= 3850) status = "Storage Zone";
    else if (mv >= 4150) status = "Full Charge";
    else if (mv < 3550) status = "Depleted";
    return {
      index: idx + 1,
      label: `Cell ${idx + 1}`,
      mv,
      voltsText: formatVoltsFromMv(mv, 3),
      socPct: soc,
      barRatio: ratio.toFixed(3),
      deltaFromMinMv: diff,
      deltaLabel: diff === 0 ? "LOWEST" : `+${diff} mV`,
      status,
    };
  });

  // Pack SoC is bottlenecked by the weakest cell on non-BMS airsoft packs
  const minCellSoc = cellMvToSocPct(minMv);
  const avgCellSoc = Math.round(
    cells.reduce((acc, c) => acc + c.socPct, 0) / cells.length,
  );
  const packSocPct = minMv < 3500 ? minCellSoc : avgCellSoc;

  let balanceBadge = "MATCHED";
  let balanceTone = "good";
  let balanceAdvice =
    "Cells are tightly matched (<=12 mV). Safe for high-ROF semi & burst play.";

  if (minMv < 3000 || maxMv > 4220) {
    balanceBadge = "UNSAFE CELL";
    balanceTone = "danger";
    balanceAdvice =
      minMv < 3000
        ? "One or more cells dropped below 3.00V. Quarantine in LiPo bag; inspect for puffing and do NOT fast-charge."
        : "Cell exceeds 4.22V safe ceiling. Discharge immediately on a verified balance charger.";
  } else if (deltaMv > 45) {
    balanceBadge = "CRITICAL DRIFT";
    balanceTone = "danger";
    balanceAdvice = `Cell spread is ${deltaMv} mV (>45 mV). Weakest cell risks reverse-polarization under AEG stall draw; balance at 0.5C and re-check IR.`;
  } else if (deltaMv > 25) {
    balanceBadge = "BALANCE NEEDED";
    balanceTone = "warn";
    balanceAdvice = `Cell spread is ${deltaMv} mV. Run a full balance-charge or storage cycle at <=1C before skirmish day.`;
  } else if (deltaMv > 12) {
    balanceBadge = "BALANCED";
    balanceTone = "good";
    balanceAdvice = `Normal field spread (${deltaMv} mV). Keep using balance lead on every charge.`;
  }

  // Storage target: 3800 mV/cell (38% SoC)
  const storageTargetPackMv = cellCount * 3800;
  const storageSocTarget = 38;
  const socDelta = storageSocTarget - avgCellSoc;
  const storageDeltaMah = Math.round(
    (Math.abs(socDelta) / 100) * capacityMah,
  );

  let storageAction = "AT STORAGE";
  let storageMinutes = 0;
  let storageSummary =
    "Pack is sitting in the ideal 3.78V-3.85V/cell storage window. Store cool in a LiPo-safe bag.";

  if (avgMv < 3780) {
    storageAction = "STORAGE CHARGE";
    storageMinutes = Math.max(
      4,
      Math.round((storageDeltaMah / chargerMa) * 60 + 5),
    );
    storageSummary = `Add ~${storageDeltaMah} mAh to reach ${formatVoltsFromMv(storageTargetPackMv, 2)} (${(chargerMa / 1000).toFixed(2)}A balance charge -> ~${storageMinutes} min).`;
  } else if (avgMv > 3850) {
    storageAction = "STORAGE DISCHARGE";
    // Most hobby chargers (SkyRC B6 / ISDT) cap internal balance discharge to ~300-600 mA
    const effectiveDischargeMa = Math.min(chargerMa, 600);
    storageMinutes = Math.max(
      5,
      Math.round((storageDeltaMah / effectiveDischargeMa) * 60 + 6),
    );
    storageSummary = `Bleed ~${storageDeltaMah} mAh down to ${formatVoltsFromMv(storageTargetPackMv, 2)} (~${storageMinutes} min at ${(effectiveDischargeMa / 1000).toFixed(2)}A discharge cap).`;
  }

  const nominalV = cellCount * 3.7;
  const capacityAh = capacityMah / 1000;
  const totalWh = nominalV * capacityAh;
  const storedWh = totalWh * (packSocPct / 100);
  const safeOneCAmps = capacityAh;

  // AEG Load & MOSFET LVC sag simulation
  const contLimitAmps = capacityAh * cRating;
  const burstLimitAmps = contLimitAmps * 1.8;
  const headroomPct = Math.round(
    ((contLimitAmps - aegDrawAmps) / Math.max(1, contLimitAmps)) * 100,
  );

  const totalIrOhms = (cellCount * irMohm) / 1000;
  const sagDropMv = Math.round(aegDrawAmps * totalIrOhms * 1000);
  const loadedPackMv = Math.max(0, sumMv - sagDropMv);
  const cellSagMv = Math.round((aegDrawAmps * irMohm));
  const loadedWeakCellMv = Math.max(0, minMv - cellSagMv);

  let mosfetVerdict = "READY FOR AEG";
  let mosfetTone = "good";
  let mosfetDetail = `Weakest cell holds ${formatVoltsFromMv(loadedWeakCellMv, 2)} at ${aegDrawAmps}A draw (above 3.20V MOSFET LVC threshold).`;

  if (loadedWeakCellMv < 3200) {
    mosfetVerdict = "LVC CUTOFF RISK";
    mosfetTone = "danger";
    mosfetDetail = `Weakest cell sags to ${formatVoltsFromMv(loadedWeakCellMv, 2)} under ${aegDrawAmps}A draw (<3.20V). Gate Titan / Perun MOSFET will trip low-voltage cutoff.`;
  } else if (aegDrawAmps > contLimitAmps) {
    mosfetVerdict = "OVER C-RATING";
    mosfetTone = "warn";
    mosfetDetail = `${aegDrawAmps}A draw exceeds ${contLimitAmps.toFixed(1)}A continuous pack rating. Expect pack heating on sustained semi/auto strings.`;
  } else if (loadedWeakCellMv < 3400) {
    mosfetVerdict = "LOW MARGIN";
    mosfetTone = "warn";
    mosfetDetail = `Weakest cell sags to ${formatVoltsFromMv(loadedWeakCellMv, 2)} under ${aegDrawAmps}A draw. Recharge soon to avoid field LVC trip.`;
  }

  // ~1.35 mAh per AEG cycle at 28A, scaled by draw; keep 20% SoC reserve
  const usablePct = Math.max(0, packSocPct - 20);
  const usableMah = (usablePct / 100) * capacityMah;
  const mahPerShot = 1.0 + aegDrawAmps * 0.018;
  const estSemiShots = Math.max(0, Math.round(usableMah / mahPerShot));

  let irHealthBadge = "FRESH LOW-IR";
  if (irMohm > 28) irHealthBadge = "AGED HIGH-IR";
  else if (irMohm > 18) irHealthBadge = "SEASONED";

  return {
    packVoltsText: formatVoltsFromMv(sumMv, 2),
    nominalText: `${cellCount}S · ${nominalV.toFixed(1)}V`,
    avgVoltsText: formatVoltsFromMv(avgMv, 3),
    minVoltsText: formatVoltsFromMv(minMv, 3),
    maxVoltsText: formatVoltsFromMv(maxMv, 3),
    packSocPct,
    socProgressRatio: clamp(packSocPct / 100, 0, 1).toFixed(3),
    deltaMv,
    balanceBadge,
    balanceTone,
    balanceAdvice,
    storageTargetText: formatVoltsFromMv(storageTargetPackMv, 2),
    storageAction,
    storageDeltaMah,
    storageMinutes,
    storageSummary,
    safeOneCAmpsText: `${safeOneCAmps.toFixed(2)}A`,
    energyTotalWhText: `${totalWh.toFixed(1)} Wh`,
    energyStoredWhText: `${storedWh.toFixed(1)} Wh`,
    contLimitAmpsText: `${contLimitAmps.toFixed(1)}A`,
    burstLimitAmpsText: `${burstLimitAmps.toFixed(0)}A`,
    headroomPct,
    sagDropVoltsText: `-${formatVoltsFromMv(sagDropMv, 2)}`,
    loadedPackVoltsText: formatVoltsFromMv(loadedPackMv, 2),
    loadedWeakCellVoltsText: formatVoltsFromMv(loadedWeakCellMv, 2),
    mosfetVerdict,
    mosfetTone,
    mosfetDetail,
    estSemiShots,
    irHealthBadge,
    cells,
  };
}

export function parsePackRecord(raw: string, fallbackIdx = 1): PackItem {
  const [
    rawId = "",
    rawName = "",
    rawCells = "",
    rawMah = "",
    rawC = "",
    rawConn = "",
    rawC1 = "",
    rawC2 = "",
    rawC3 = "",
    rawIr = "",
    rawCycles = "",
  ] = raw.split("|");
  const id = (rawId || `p${fallbackIdx}`).trim();
  const name = (rawName || `Pack ${fallbackIdx}`).trim();
  const cells = Number(rawCells) === 2 ? 2 : 3;
  const capacityMah = clamp(Math.round(Number(rawMah) || 1200), 300, 6000);
  const cRating = clamp(Math.round(Number(rawC) || 25), 10, 100);
  const connector = (rawConn || "Deans-T").trim();
  const c1Mv = clamp(Math.round(Number(rawC1) || 3800), 2700, 4300);
  const c2Mv = clamp(Math.round(Number(rawC2) || 3800), 2700, 4300);
  const c3Mv = clamp(Math.round(Number(rawC3) || 3800), 2700, 4300);
  const irMohm = clamp(Math.round(Number(rawIr) || 14), 2, 80);
  const cycles = Math.max(0, Math.round(Number(rawCycles) || 0));

  const active = cells === 2 ? [c1Mv, c2Mv] : [c1Mv, c2Mv, c3Mv];
  const minMv = Math.min(...active);
  const maxMv = Math.max(...active);
  const sumMv = active.reduce((a, b) => a + b, 0);
  const avgMv = Math.round(sumMv / cells);
  const deltaMv = maxMv - minMv;
  const socPct = Math.round(
    active.reduce((acc, v) => acc + cellMvToSocPct(v), 0) / active.length,
  );

  let healthBadge = "STORAGE READY";
  let healthTone = "good";
  if (minMv < 3000 || maxMv > 4220 || deltaMv > 45) {
    healthBadge = `DRIFT ${deltaMv}mV`;
    healthTone = "danger";
  } else if (deltaMv > 25) {
    healthBadge = `BAL ${deltaMv}mV`;
    healthTone = "warn";
  } else if (avgMv > 3850) {
    healthBadge = `CHARGED ${socPct}%`;
    healthTone = "info";
  } else if (avgMv < 3780) {
    healthBadge = `LOW ${socPct}%`;
    healthTone = "warn";
  }

  const cellSummary =
    cells === 2
      ? `${formatVoltsFromMv(c1Mv, 2)} · ${formatVoltsFromMv(c2Mv, 2)}`
      : `${formatVoltsFromMv(c1Mv, 2)} · ${formatVoltsFromMv(c2Mv, 2)} · ${formatVoltsFromMv(c3Mv, 2)}`;

  return {
    id,
    name,
    cells,
    capacityMah,
    cRating,
    connector,
    c1Mv,
    c2Mv,
    c3Mv,
    irMohm,
    cycles,
    packVoltsText: formatVoltsFromMv(sumMv, 2),
    socPct,
    deltaMv,
    healthBadge,
    healthTone,
    specLine: `${cells}S · ${capacityMah} mAh · ${cRating}C · ${connector}`,
    cellSummary,
  };
}

export function serializePackItem(item: {
  id: string;
  name: string;
  cells: number;
  capacityMah: number;
  cRating: number;
  connector: string;
  c1Mv: number;
  c2Mv: number;
  c3Mv: number;
  irMohm: number;
  cycles: number;
}): string {
  const cleanName = item.name.replace(/\|/g, "/").trim() || "Airsoft LiPo";
  const cleanConn = item.connector.replace(/\|/g, "/").trim() || "Deans-T";
  const cells = item.cells === 2 ? 2 : 3;
  return [
    item.id.replace(/\|/g, "").trim() || "p1",
    cleanName,
    cells,
    clamp(Math.round(item.capacityMah), 300, 6000),
    clamp(Math.round(item.cRating), 10, 100),
    cleanConn,
    clamp(Math.round(item.c1Mv), 2700, 4300),
    clamp(Math.round(item.c2Mv), 2700, 4300),
    clamp(Math.round(item.c3Mv), 2700, 4300),
    clamp(Math.round(item.irMohm), 2, 80),
    Math.max(0, Math.round(item.cycles)),
  ].join("|");
}

export function listFleet(
  records: string[],
  filterQuery: string,
  selectedId: string,
): FleetView {
  const defaults = getDefaultPackRecords();
  const source = records.length > 0 ? records : defaults;
  const all = source.map((r, i) => parsePackRecord(r, i + 1));
  const q = filterQuery.trim().toLowerCase();
  const filtered =
    q === ""
      ? all
      : all.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.connector.toLowerCase().includes(q) ||
            `${p.cells}s`.includes(q),
        );

  let storageReadyCount = 0;
  let attentionCount = 0;
  for (const p of all) {
    if (p.healthBadge === "STORAGE READY") storageReadyCount += 1;
    if (p.healthTone === "danger" || p.healthTone === "warn") {
      attentionCount += 1;
    }
  }

  const [firstPack] = all;
  const [firstDefault = ""] = defaults;
  const selected =
    all.find((p) => p.id === selectedId) ||
    firstPack ||
    parsePackRecord(firstDefault, 1);

  return {
    packs: filtered,
    totalCount: all.length,
    storageReadyCount,
    attentionCount,
    selected,
  };
}

export function updatePackReading(
  records: string[],
  selectedId: string,
  cells: number,
  c1Mv: number,
  c2Mv: number,
  c3Mv: number,
  irMohm: number,
  cycleDelta: number,
): string[] {
  const source = records.length > 0 ? records : getDefaultPackRecords();
  const parsed = source.map((r, i) => parsePackRecord(r, i + 1));
  let matched = false;
  const updated = parsed.map((p) => {
    if (p.id !== selectedId) return serializePackItem(p);
    matched = true;
    return serializePackItem({
      ...p,
      cells: cells === 2 ? 2 : 3,
      c1Mv,
      c2Mv,
      c3Mv,
      irMohm,
      cycles: Math.max(0, p.cycles + cycleDelta),
    });
  });
  if (!matched && updated.length > 0) {
    const [first] = parsed;
    if (first) {
      return [
        serializePackItem({
          ...first,
          cells: cells === 2 ? 2 : 3,
          c1Mv,
          c2Mv,
          c3Mv,
          irMohm,
          cycles: Math.max(0, first.cycles + cycleDelta),
        }),
        ...updated.slice(1),
      ];
    }
  }
  return updated;
}

export function appendPackRecord(
  records: string[],
  name: string,
  cells: number,
  capacityMah: number,
  cRating: number,
  connector: string,
  c1Mv: number,
  c2Mv: number,
  c3Mv: number,
  irMohm: number,
): string[] {
  const source = records.length > 0 ? records : getDefaultPackRecords();
  const parsed = source.map((r, i) => parsePackRecord(r, i + 1));
  let maxNum = 0;
  for (const p of parsed) {
    if (p.id.startsWith("p")) {
      const n = Number(p.id.slice(1));
      if (Number.isFinite(n)) maxNum = Math.max(maxNum, n);
    }
  }
  const nextId = `p${maxNum + 1}`;
  const encoded = serializePackItem({
    id: nextId,
    name: name.trim() || `Airsoft ${cells === 2 ? "2S" : "3S"} Pack`,
    cells: cells === 2 ? 2 : 3,
    capacityMah,
    cRating,
    connector: connector.trim() || "Deans-T",
    c1Mv,
    c2Mv,
    c3Mv,
    irMohm,
    cycles: 0,
  });
  return [...source, encoded];
}

export function removePackRecord(records: string[], id: string): string[] {
  const source = records.length > 0 ? records : getDefaultPackRecords();
  if (source.length <= 1) return source;
  return source.filter((r, i) => parsePackRecord(r, i + 1).id !== id);
}

export interface BenchCard {
  summaryLine: string;
  chemistryNote: string;
  exportLine: string;
}

export function buildBenchCard(
  packName: string,
  cellCount: number,
  c1Mv: number,
  c2Mv: number,
  c3Mv: number,
  capacityMah: number,
  cRating: number,
  irMohm: number,
  chargerMa: number,
  aegDrawAmps: number,
): BenchCard {
  const r = analyzeBench(
    cellCount,
    c1Mv,
    c2Mv,
    c3Mv,
    capacityMah,
    cRating,
    irMohm,
    chargerMa,
    aegDrawAmps,
  );
  const cellsText = r.cells.map((c) => `${c.label}:${c.voltsText}`).join(" ");
  const cleanName = packName.trim() || "Airsoft LiPo";
  return {
    summaryLine: `${cleanName} · ${r.packVoltsText} (${r.packSocPct}% SoC) · Δ${r.deltaMv}mV ${r.balanceBadge}`,
    chemistryNote: `${r.irHealthBadge} (${irMohm} mΩ/cell) · 1C=${r.safeOneCAmpsText} · Cont=${r.contLimitAmpsText} / Burst=${r.burstLimitAmpsText} · Energy=${r.energyStoredWhText}/${r.energyTotalWhText}`,
    exportLine: `[PackBench] ${cleanName} (${r.nominalText} ${capacityMah}mAh ${cRating}C) | ${cellsText} | Δ${r.deltaMv}mV | ${r.storageAction} ${r.storageMinutes > 0 ? `${r.storageMinutes}m` : "OK"} | Load@${aegDrawAmps}A=${r.loadedPackVoltsText} (~${r.estSemiShots} shots)`,
  };
}

