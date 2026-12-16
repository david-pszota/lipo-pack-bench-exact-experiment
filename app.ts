import type { TypeScriptSources } from "./app.contract";

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

function fmtVolts(mv: number, decimals: number): string {
  return `${(mv / 1000).toFixed(decimals)}V`;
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

function cellSoc(mv: number): number {
  if (mv >= 4200) return 100;
  if (mv >= 4150) return lerpSoc(mv, 4150, 4200, 95, 100);
  if (mv >= 4080) return lerpSoc(mv, 4080, 4150, 85, 95);
  if (mv >= 3980) return lerpSoc(mv, 3980, 4080, 75, 85);
  if (mv >= 3870) return lerpSoc(mv, 3870, 3980, 60, 75);
  if (mv >= 3800) return lerpSoc(mv, 3800, 3870, 38, 60);
  if (mv >= 3730) return lerpSoc(mv, 3730, 3800, 18, 38);
  if (mv >= 3610) return lerpSoc(mv, 3610, 3730, 5, 18);
  if (mv > 3300) return lerpSoc(mv, 3300, 3610, 0, 5);
  return 0;
}

export const buildBenchCard: TypeScriptSources["buildBenchCard"] = (
  packName,
  cellCount,
  c1Mv,
  c2Mv,
  c3Mv,
  capacityMah,
  cRating,
  irMohm,
  chargerMa,
  aegDrawAmps,
) => {
  const cells = cellCount === 2 ? 2 : 3;
  const c1 = clamp(Math.round(c1Mv), 2700, 4300);
  const c2 = clamp(Math.round(c2Mv), 2700, 4300);
  const c3 = clamp(Math.round(c3Mv), 2700, 4300);
  const mah = clamp(Math.round(capacityMah), 300, 6000);
  const cRate = clamp(Math.round(cRating), 10, 100);
  const ir = clamp(Math.round(irMohm), 2, 80);
  const chgMa = clamp(Math.round(chargerMa), 100, 5000);
  const drawA = clamp(aegDrawAmps, 5, 80);

  const totalMv = cells === 2 ? c1 + c2 : c1 + c2 + c3;
  const minMv = cells === 2 ? Math.min(c1, c2) : Math.min(c1, c2, c3);
  const maxMv = cells === 2 ? Math.max(c1, c2) : Math.max(c1, c2, c3);
  const avgMv = Math.round(totalMv / cells);
  const deltaMv = maxMv - minMv;

  const avgSoc =
    cells === 2
      ? Math.round((cellSoc(c1) + cellSoc(c2)) / 2)
      : Math.round((cellSoc(c1) + cellSoc(c2) + cellSoc(c3)) / 3);
  const packSoc = minMv < 3500 ? cellSoc(minMv) : avgSoc;

  const socGap = Math.abs(avgSoc - 38);
  const deltaMah = Math.round((socGap / 100) * mah);
  const action =
    avgMv < 3780
      ? "STORAGE CHARGE"
      : avgMv > 3850
        ? "STORAGE DISCHARGE"
        : "AT STORAGE READY";
  const mins =
    avgMv < 3780
      ? Math.max(4, Math.round((deltaMah / chgMa) * 60 + 5))
      : avgMv > 3850
        ? Math.max(5, Math.round((deltaMah / Math.min(chgMa, 600)) * 60 + 6))
        : 0;

  const loadedPackMv = Math.max(0, totalMv - Math.round(drawA * cells * ir));
  const usableMah = Math.max(0, ((packSoc - 20) / 100) * mah);
  const shots = Math.max(0, Math.round(usableMah / (1 + drawA * 0.018)));
  const oneCA = (mah / 1000).toFixed(2);
  const contA = ((mah / 1000) * cRate).toFixed(1);
  const nominalV = cells === 2 ? 7.4 : 11.1;
  const totalWh = (nominalV * (mah / 1000)).toFixed(1);
  const storedWh = (nominalV * (mah / 1000) * (packSoc / 100)).toFixed(1);

  const cleanName = packName.trim() || `Airsoft ${cells}S Pack`;
  const cellsList =
    cells === 2
      ? `C1:${fmtVolts(c1, 3)} C2:${fmtVolts(c2, 3)}`
      : `C1:${fmtVolts(c1, 3)} C2:${fmtVolts(c2, 3)} C3:${fmtVolts(c3, 3)}`;

  return {
    summaryLine: `${cleanName} · ${fmtVolts(totalMv, 2)} (${packSoc}% SoC) · Δ${deltaMv}mV`,
    chemistryNote: `1C=${oneCA}A · Cont=${contA}A · Energy=${storedWh}/${totalWh} Wh`,
    exportLine: `[PackBench] ${cleanName} (${cells}S ${mah}mAh ${cRate}C) | ${cellsList} | Δ${deltaMv}mV | ${action} ${mins > 0 ? `${mins}m` : "OK"} | Load@${drawA}A=${fmtVolts(loadedPackMv, 2)} (~${shots} shots)`,
  };
};


