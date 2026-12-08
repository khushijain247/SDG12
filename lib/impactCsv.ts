import type { ImpactPayload, Period } from './impactData';

const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/** A plain CSV report (always in English so it can be shared with anyone). */
export function impactCsv(data: ImpactPayload, period: Period, shopName: string): string {
  const i = data.periods[period];
  const rows: (string | number)[][] = [
    ['Save Food impact report'], ['Shop', shopName], ['Period', period], ['Generated', new Date().toISOString()], [],
    ['Items sold at a discount (R)', i.R], ['…of which counted as saved after the “would have sold anyway” share (R_adj)', Number(i.Radj.toFixed(2))],
    ['Food saved, kg (W)', Number(i.W.toFixed(3))], ['Money recovered, INR (M)', Number(i.M.toFixed(2))], ['CO2e avoided, kg (E)', Number(i.E.toFixed(3))],
    ['Donated, kg', Number(i.donatedKg.toFixed(3))], ['Items discarded', i.discarded], ['Items damaged', i.damaged],
    ['Items received', i.received], ['Wastage rate', i.wastage == null ? '' : Number((i.wastage * 100).toFixed(2)) + '%'],
    ['Share of discounted sales assumed to sell anyway (p_full)', data.pFull ?? 'varies by shop'], ['Emission factor source', data.efSource || 'not set'],
    ['CO2e not counted for', i.missingEF.join('; ') || 'nothing missing'], ['Items without a weight', i.noWeightUnits], [],
    ['Food type', 'Sold at discount (items)', 'Donated (items)', 'Wasted (items)', 'Saved (kg)', 'Donated (kg)', 'Wasted (kg)', 'CO2e (kg)'],
    ...Object.entries(i.byCategory).map(([c, v]) => [c, v.rescuedUnits, v.donatedUnits, v.wastedUnits, Number(v.rescuedKg.toFixed(3)), Number(v.donatedKg.toFixed(3)), Number(v.wastedKg.toFixed(3)), v.co2e == null ? 'not set' : Number(v.co2e.toFixed(3))]),
    [], ['Method reference', 'UNEP Food Waste Index Report 2024'],
  ];
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}
