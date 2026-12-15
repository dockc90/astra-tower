import {
  CORE_RELICS,
  DEFAULT_SAVE,
  getEnhanceRule,
  getRuneActionCost,
  getVisualTier,
  PARTY_UNLOCK_COSTS,
  RUNES,
  STONE_GOLD_PRICE
} from '../data/gameConfig';
import {
  EquipItemState,
  EquipTarget,
  HeroClassId,
  HeroSkinIndex,
  PartySlotIndex,
  RuneElementId,
  SaveData,
  VisualTierInfo
} from '../types';

const STORAGE_KEY_V3 = 'astra_tower_squad_v3';
const LEGACY_STORAGE_KEY_V2 = 'astra_tower_topview_v2';

interface LegacySaveV2 {
  gold?: number;
  stones?: number;
  equip?: {
    weapon?: Partial<EquipItemState>;
    armor?: Partial<EquipItemState>;
    ring?: Partial<EquipItemState>;
  };
  highestFloor?: number;
  highestStage?: number;
  selectedFloor?: number;
  autoAdvance?: boolean;
  soundOn?: boolean;
  bgmOn?: boolean;
}

export function loadSave(): SaveData {
  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY_V3);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<SaveData>;
      const base = structuredClone(DEFAULT_SAVE);
      return {
        ...base,
        ...parsed,
        version: 3,
        party: [0, 1, 2].map((i) => {
          const defSlot = base.party[i];
          const srcSlot = parsed.party?.[i];
          const rawSkin = Number(srcSlot?.skinIndex ?? defSlot.skinIndex);
          const skinIndex = (
            rawSkin >= 1 && rawSkin <= 5 ? rawSkin : defSlot.skinIndex
          ) as HeroSkinIndex;
          return {
            ...defSlot,
            ...(srcSlot ?? {}),
            slotIndex: i as PartySlotIndex,
            skinIndex,
            weapon: {
              ...defSlot.weapon,
              ...(srcSlot?.weapon ?? {})
            }
          };
        }) as SaveData['party'],
        sharedArmor: { ...base.sharedArmor, ...(parsed.sharedArmor ?? {}) },
        sharedRing: { ...base.sharedRing, ...(parsed.sharedRing ?? {}) },
        relics: Array.isArray(parsed.relics) ? parsed.relics : [],
        relicDraftFloors: Array.isArray(parsed.relicDraftFloors) ? parsed.relicDraftFloors : [],
        pendingRelicChoices: Array.isArray(parsed.pendingRelicChoices)
          ? parsed.pendingRelicChoices
          : null
      };
    }

    // 기존 v2 세이브 자동 마이그레이션
    const rawV2 = localStorage.getItem(LEGACY_STORAGE_KEY_V2);
    if (rawV2) {
      const v2 = JSON.parse(rawV2) as LegacySaveV2;
      const migrated = structuredClone(DEFAULT_SAVE);
      migrated.gold = typeof v2.gold === 'number' ? Math.max(260, v2.gold) : migrated.gold;
      migrated.stones = typeof v2.stones === 'number' ? Math.max(4, v2.stones) : migrated.stones;
      if (v2.equip?.weapon) {
        migrated.party[0].weapon = {
          ...migrated.party[0].weapon,
          level: v2.equip.weapon.level ?? 0,
          bonusRate: v2.equip.weapon.bonusRate ?? 0,
          pity: v2.equip.weapon.pity ?? 0
        };
      }
      if (v2.equip?.armor) {
        migrated.sharedArmor = {
          level: v2.equip.armor.level ?? 0,
          bonusRate: v2.equip.armor.bonusRate ?? 0,
          pity: v2.equip.armor.pity ?? 0
        };
      }
      if (v2.equip?.ring) {
        migrated.sharedRing = {
          level: v2.equip.ring.level ?? 0,
          bonusRate: v2.equip.ring.bonusRate ?? 0,
          pity: v2.equip.ring.pity ?? 0
        };
      }
      migrated.highestFloor = v2.highestFloor ?? 1;
      migrated.highestStage = v2.highestStage ?? 1;
      migrated.selectedFloor = v2.selectedFloor ?? migrated.highestFloor;
      migrated.autoAdvance = v2.autoAdvance ?? true;
      migrated.soundOn = v2.soundOn ?? true;
      migrated.bgmOn = v2.bgmOn ?? true;
      persistSave(migrated);
      return migrated;
    }

    return structuredClone(DEFAULT_SAVE);
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function resetSave(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  persistSave(fresh);
  return fresh;
}

export function getEquipItemRef(save: SaveData, target: EquipTarget): EquipItemState {
  if (target === 'weapon_0') return save.party[0].weapon;
  if (target === 'weapon_1') return save.party[1].weapon;
  if (target === 'weapon_2') return save.party[2].weapon;
  if (target === 'armor') return save.sharedArmor;
  return save.sharedRing;
}

export function getCostWithAutoStone(
  save: SaveData,
  goldCost: number,
  stoneCost: number
): {
  canAfford: boolean;
  missingStones: number;
  extraGoldForStones: number;
  totalGoldRequired: number;
  stonesToSpend: number;
} {
  const missingStones = Math.max(0, stoneCost - save.stones);
  const extraGoldForStones = missingStones * STONE_GOLD_PRICE;
  const totalGoldRequired = goldCost + extraGoldForStones;
  const stonesToSpend = stoneCost - missingStones;
  return {
    canAfford: save.gold >= totalGoldRequired,
    missingStones,
    extraGoldForStones,
    totalGoldRequired,
    stonesToSpend
  };
}

export function getEffectiveEnhanceRate(
  save: SaveData,
  target: EquipTarget
): {
  totalRate: number;
  baseRate: number;
  bonusRate: number;
  isCeiling: boolean;
  greatSuccessChance: number;
} {
  const item = getEquipItemRef(save, target);
  const rule = getEnhanceRule(item.level);
  const isCeiling = item.pity >= 100;
  const totalRate = isCeiling
    ? 100
    : Math.min(100, rule.baseSuccessRate + item.bonusRate);
  const greatSuccessChance = save.relics.includes('great_forge') ? 32 : 18;
  return {
    totalRate,
    baseRate: rule.baseSuccessRate,
    bonusRate: item.bonusRate,
    isCeiling,
    greatSuccessChance
  };
}

export interface EnhanceOutcome {
  ok: boolean;
  reason?: string;
  succeeded?: boolean;
  greatSuccess?: boolean;
  usedPityCeiling?: boolean;
  autoBoughtStones?: number;
  oldLevel?: number;
  newLevel?: number;
  tierUp?: VisualTierInfo | null;
  finalRate?: number;
}

export function attemptEnhanceTarget(
  save: SaveData,
  target: EquipTarget
): EnhanceOutcome {
  if (target === 'weapon_1' && !save.party[1].unlocked) {
    return { ok: false, reason: '먼저 2번 동료 슬롯을 영입해 주세요.' };
  }
  if (target === 'weapon_2' && !save.party[2].unlocked) {
    return { ok: false, reason: '먼저 3번 동료 슬롯을 영입해 주세요.' };
  }

  const item = getEquipItemRef(save, target);
  const rule = getEnhanceRule(item.level);
  const budget = getCostWithAutoStone(save, rule.goldCost, rule.stoneCost);

  if (!budget.canAfford) {
    return {
      ok: false,
      reason:
        budget.missingStones > 0
          ? `골드가 부족합니다! (강화석 부족분 자동보충 포함 ${budget.totalGoldRequired.toLocaleString()}G 필요)`
          : '골드가 부족합니다! 전장에서 몬스터를 토벌하세요.'
    };
  }

  save.gold -= budget.totalGoldRequired;
  save.stones -= budget.stonesToSpend;

  const oldLevel = item.level;
  const oldTier = getVisualTier(oldLevel);
  const { totalRate, isCeiling, greatSuccessChance } = getEffectiveEnhanceRate(save, target);

  const roll = Math.random() * 100;
  const succeeded = isCeiling || roll < totalRate;

  if (succeeded) {
    const greatSuccess = Math.random() * 100 < greatSuccessChance;
    const gain = greatSuccess ? 2 : 1;
    item.level += gain;
    item.bonusRate = 0;
    item.pity = 0;
    const newTier = getVisualTier(item.level);
    persistSave(save);
    return {
      ok: true,
      succeeded: true,
      greatSuccess,
      usedPityCeiling: isCeiling,
      autoBoughtStones: budget.missingStones,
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
      greatSuccess: false,
      usedPityCeiling: false,
      autoBoughtStones: budget.missingStones,
      oldLevel,
      newLevel: oldLevel,
      tierUp: null,
      finalRate: totalRate
    };
  }
}

export function socketOrUpgradeRune(
  save: SaveData,
  slotIndex: PartySlotIndex,
  targetRuneId: RuneElementId
): { ok: boolean; reason?: string; message?: string } {
  const slot = save.party[slotIndex];
  if (!slot.unlocked) {
    return { ok: false, reason: '먼저 해당 동료 슬롯을 영입해 주세요.' };
  }

  const action = getRuneActionCost(slot.weapon.runeId, slot.weapon.runeLevel, targetRuneId);
  if (action.mode === 'max') {
    return { ok: false, reason: '이미 최고 3단계 세공이 완료된 보석입니다.' };
  }

  const budget = getCostWithAutoStone(save, action.goldCost, action.stoneCost);
  if (!budget.canAfford) {
    return {
      ok: false,
      reason: `골드가 부족합니다! (${budget.totalGoldRequired.toLocaleString()}G 필요)`
    };
  }

  save.gold -= budget.totalGoldRequired;
  save.stones -= budget.stonesToSpend;

  const runeMeta = RUNES[targetRuneId];
  if (action.mode === 'socket') {
    slot.weapon.runeId = targetRuneId;
    slot.weapon.runeLevel = 1;
    persistSave(save);
    return {
      ok: true,
      message: `${runeMeta.icon} [${runeMeta.name} Lv.1] 인챈트 완료! 무기에 속성 광채가 깃듭니다.`
    };
  }

  if (action.mode === 'upgrade') {
    slot.weapon.runeLevel = Math.min(3, slot.weapon.runeLevel + 1);
    persistSave(save);
    return {
      ok: true,
      message: `${runeMeta.icon} [${runeMeta.name} Lv.${slot.weapon.runeLevel}] 세공 승급 완료!`
    };
  }

  // swap (세공 레벨 유지한 채 다른 보석으로 교체)
  slot.weapon.runeId = targetRuneId;
  persistSave(save);
  return {
    ok: true,
    message: `${runeMeta.icon} [${runeMeta.name} Lv.${slot.weapon.runeLevel}] 속성 보석 교체 완료!`
  };
}

export function unlockCompanionSlot(
  save: SaveData,
  slotIndex: PartySlotIndex
): { ok: boolean; reason?: string } {
  const slot = save.party[slotIndex];
  if (slot.unlocked) return { ok: false, reason: '이미 영입된 슬롯입니다.' };
  const cost = PARTY_UNLOCK_COSTS[slotIndex];
  if (save.gold < cost) {
    return { ok: false, reason: `골드가 부족합니다! (${cost.toLocaleString()}G 필요)` };
  }
  save.gold -= cost;
  slot.unlocked = true;
  persistSave(save);
  return { ok: true };
}

export function changePartySlotClass(
  save: SaveData,
  slotIndex: PartySlotIndex,
  classId: HeroClassId
): { ok: boolean; reason?: string } {
  const slot = save.party[slotIndex];
  if (!slot.unlocked) {
    return { ok: false, reason: '먼저 동료 슬롯을 영입해 주세요.' };
  }
  slot.classId = classId;
  persistSave(save);
  return { ok: true };
}

export function changePartySlotSkin(
  save: SaveData,
  slotIndex: PartySlotIndex,
  skinIndex: HeroSkinIndex
): { ok: boolean; reason?: string } {
  const slot = save.party[slotIndex];
  if (!slot.unlocked) {
    return { ok: false, reason: '먼저 동료 슬롯을 영입해 주세요.' };
  }
  slot.skinIndex = skinIndex;
  persistSave(save);
  return { ok: true };
}

export function triggerFloorBossRelicDraftIfEligible(
  save: SaveData,
  clearedFloor: number
): string[] | null {
  if (save.relicDraftFloors.includes(clearedFloor)) {
    return null;
  }
  if (save.pendingRelicChoices && save.pendingRelicChoices.length > 0) {
    return save.pendingRelicChoices;
  }

  const unowned = CORE_RELICS.filter((r) => !save.relics.includes(r.id));
  if (unowned.length === 0) {
    save.relicDraftFloors.push(clearedFloor);
    persistSave(save);
    return null;
  }

  const pool = [...unowned];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const picks = pool.slice(0, 3).map((r) => r.id);
  save.relicDraftFloors.push(clearedFloor);
  save.pendingRelicChoices = picks;
  persistSave(save);
  return picks;
}

export function pickRelicChoice(save: SaveData, relicId: string): boolean {
  if (!save.pendingRelicChoices || !save.pendingRelicChoices.includes(relicId)) {
    return false;
  }
  if (!save.relics.includes(relicId)) {
    save.relics.push(relicId);
  }
  save.pendingRelicChoices = null;
  persistSave(save);
  return true;
}
