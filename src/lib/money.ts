// Test dollars have 6 decimals onchain. People see and type dollars.
const UNIT = 1_000_000n;
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The most the app accepts. It keeps every sum far inside an encrypted 64-bit number. */
export const MAX_USD = 1_000_000_000;

export const toUnits = (usd: number) => BigInt(Math.round(usd * 100)) * (UNIT / 100n);
export const toUsd = (units: bigint) => Number(units) / Number(UNIT);
export const fmt = (usd: number) => (Number.isInteger(usd) ? whole : cents).format(usd);

/** Reads what someone typed: "20,000", "20 000.50" or "$20000". Null when it isn't an amount. */
export function parseUsd(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 && value <= MAX_USD ? value : null;
}
