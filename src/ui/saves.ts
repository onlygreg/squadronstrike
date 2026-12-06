export interface SavedFormation {
  name: string;
  cards: { typeId: string; col: number; row: number; hero?: boolean }[];
  savedAt: number;
}
const KEY = 'rf.formations';
export function listSaves(): SavedFormation[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}
export function writeSaves(s: SavedFormation[]): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}
export function saveFormation(f: SavedFormation): void {
  const all = listSaves().filter((x) => x.name !== f.name);
  all.unshift(f);
  writeSaves(all.slice(0, 30));
}
export function deleteSave(name: string): void {
  writeSaves(listSaves().filter((x) => x.name !== name));
}
