// Integer units of 10⁻⁸ preserve the precision reported by the gateway.
export const SUB2API_MONEY_SCALE = 100_000_000;

export function isSub2ApiKey(value: string): boolean {
  return /^[\x21-\x7e]{4,2000}$/.test(value);
}
