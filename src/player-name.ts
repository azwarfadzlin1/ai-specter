export function cleanPlayerName(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').replace(/[\p{C}]/gu, '').trim().replace(/\s+/gu, ' ') : '';
}

export function playerNameKey(value: unknown): string {
  return cleanPlayerName(value).toLowerCase();
}
