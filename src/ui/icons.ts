import { UNIT_BY_ID } from '../data/units';
import { unitTexture } from '../render/textures';

const cache = new Map<string, string>();
/** Data-URL icon of a unit, generated once from the same procedural art as the battlefield. */
export function iconUrl(typeId: string, side: 0 | 1 = 0, hero = false): string {
  const k = `${typeId}_${side}_${hero ? 1 : 0}`;
  let u = cache.get(k);
  if (!u) {
    u = unitTexture(UNIT_BY_ID[typeId], side, hero).toDataURL();
    cache.set(k, u);
  }
  return u;
}
