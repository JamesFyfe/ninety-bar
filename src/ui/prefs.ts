// Small remembered choices. Storage can be blocked, so everything falls back to memory.
const memory = new Map<string, string>()

export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(`ninety-bar.${key}`) ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

export function writePref(key: string, value: string) {
  memory.set(key, value)
  try {
    localStorage.setItem(`ninety-bar.${key}`, value)
  } catch { /* private mode: memory is enough for this visit */ }
}
