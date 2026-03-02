const ALPHANUMERIC = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function randomChar(): string {
  return ALPHANUMERIC[Math.floor(Math.random() * ALPHANUMERIC.length)];
}

/** Returns true if a character should be scrambled (not whitespace) */
export function isScrambleable(ch: string): boolean {
  return ch !== ' ' && ch !== '\t' && ch !== '\n' && ch !== '\r';
}
