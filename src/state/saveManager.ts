import {
  DEFAULT_SAVE,
  getElixirCost,
  getEnhanceRule,
  getVisualTier,
  SHOP_STONE_OFFERS
} from '../data/gameConfig';
import { EquipSlot, SaveData, StatElixirs, VisualTierInfo } from '../types';

const STORAGE_KEY = 'astra_tower_topview_v2';

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      equip: {
        weapon: { ...DEFAULT_SAVE.equip.weapon, ...(parsed.equip?.weapon ?? {}) },
        armor: { ...DEFAULT_SAVE.equip.armor, ...(parsed.equip?.armor ?? {}) },
        ring: { ...DEFAULT_SAVE.equip.ring, ...(parsed.equip?.ring ?? {}) }
      },
      training: {
        ...DEFAULT_SAVE.training,
        ...(parsed.training ?? {})
      }
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function resetSave(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  persistSave(fresh);
  return fresh;
}

export interface EnhanceOutcome {
  ok: boolean;
  reason?: string;
  succeeded?: boolean;
  usedPityCeiling?: boolean;
  oldLevel?: number;
  newLevel?: number;
  tierUp?: VisualTierInfo | null;
  finalRate?: number;
}

export function getEffectiveEnhanceRate(
  save: SaveData,
  slot: EquipSlot
): {
  totalRate: number;
  baseRate: number;
  bonusRate: number;
  isCeiling: boolean;
} {
  const item = save.equip[slot];
  const rule = getEnhanceRule(item.level);
  const isCeiling = item.pity >= 100;
  const totalRate = isCeiling
    ? 100
    : Math.min(100, rule.baseSuccessRate + item.bonusRate);
  return {
    totalRate,
    baseRate: rule.baseSuccessRate,
    bonusRate: item.bonusRate,
    isCeiling
  };
}

export function attemptEnhance(save: SaveData, slot: EquipSlot): EnhanceOutcome {
  const item = save.equip[slot];
  const rule = getEnhanceRule(item.level);

  if (save.gold < rule.goldCost) {
    return { ok: false, reason: '골드가 부족합니다! 탑에서 몬스터를 토벌하세요.' };
  }
  if (save.stones < rule.stoneCost) {
    return {
      ok: false,
      reason: '강화석이 부족합니다! 상점 구매 또는 탑 보스를 토벌하세요.'
    };
  }

  save.gold -= rule.goldCost;
  save.stones -= rule.stoneCost;

  const oldLevel = item.level;
  const oldTier = getVisualTier(oldLevel);
  const { totalRate, isCeiling } = getEffectiveEnhanceRate(save, slot);

  const roll = Math.random() * 100;
  const succeeded = isCeiling || roll < totalRate;

  if (succeeded) {
    item.level += 1;
    item.bonusRate = 0;
    item.pity = 0;
    const newTier = getVisualTier(item.level);
    persistSave(save);
    return {
      ok: true,
      succeeded: true,
      usedPityCeiling: isCeiling,
      oldLevel,
      newLevel: item.level,
      tierUp: newTier.tier > oldTier.tier ? newTier : null,
      finalRate: totalRate
    };
  } else {
    item.bonusRate = Math.min(85, item.bonusRate + rule.failBonusAdd);
    item.pity = Math.min(100, item.pity + rule.failPityAdd);
    persistSave(save);
    return {
      ok: true,
      succeeded: false,
      usedPityCeiling: false,
      oldLevel,
      newLevel: oldLevel,
      tierUp: null,
      finalRate: totalRate
    };
  }
}

export function buyShopStones(
  save: SaveData,
  offerId: string
): { ok: boolean; reason?: string; added?: number } {
  const offer = SHOP_STONE_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: '상품을 찾을 수 없습니다.' };
  if (save.gold < offer.goldCost) {
    return { ok: false, reason: '골드가 부족합니다!' };
  }
  save.gold -= offer.goldCost;
  save.stones += offer.stones;
  persistSave(save);
  return { ok: true, added: offer.stones };
}

export function buyShopElixir(
  save: SaveData,
  key: keyof StatElixirs
): { ok: boolean; reason?: string; newLv?: number } {
  const currentLv = save.training[key];
  const cost = getElixirCost(currentLv);
  if (save.gold < cost) {
    return { ok: false, reason: '골드가 부족합니다!' };
  }
  save.gold -= cost;
  save.training[key] += 1;
  persistSave(save);
  return { ok: true, newLv: save.training[key] };
}
