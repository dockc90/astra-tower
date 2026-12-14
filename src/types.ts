export type EquipSlot = 'weapon' | 'armor' | 'ring';

export interface EquipItemState {
  level: number;
  bonusRate: number; // 실패 시 누적되는 보너스 성공 확률 (%p)
  pity: number; // 0 ~ 100 (100 도달 시 다음 강화 100% 확정 성공)
}

export interface StatElixirs {
  powerLv: number; // 투사의 비약 (공격력)
  vitalLv: number; // 수호의 비약 (최대체력·방어력)
  agilityLv: number; // 바람의 비약 (자동회피율·공속·이속)
  arcaneLv: number; // 비전의 비약 (스킬 위력·쿨타임 감소)
  potionLv: number; // 성수 비약 업그레이드 (회복량·보유수)
}

export interface SaveData {
  gold: number;
  stones: number;
  equip: Record<EquipSlot, EquipItemState>;
  training: StatElixirs;
  highestFloor: number;
  highestStage: number; // 1~5 (01, 02, 03 중간보스, 04, 05 층보스)
  selectedFloor: number;
  autoSkill: boolean;
  autoDodge: boolean;
  autoAdvance: boolean;
  soundOn: boolean;
  bgmOn: boolean;
}

export interface VisualTierInfo {
  tier: number;
  minLevel: number;
  name: string;
  badgeColor: string;
  primaryColor: string;
  secondaryColor: string;
  weaponDesc: string;
  armorDesc: string;
  ringDesc: string;
}

export interface ComputedStats {
  atk: number;
  maxHp: number;
  def: number;
  hpRegen: number;
  critChance: number;
  critMult: number;
  atkSpeed: number;
  moveSpeed: number;
  autoDodgeChance: number;
  baseAutoDodge: number;
  ringAutoDodge: number;
  statAutoDodge: number;
  skillPowerMult: number;
  cooldownReduction: number;
  potionHealPct: number;
  potionMaxCharges: number;
  combatPower: number;
  weaponTier: VisualTierInfo;
  armorTier: VisualTierInfo;
  ringTier: VisualTierInfo;
}

export type StageRole = 'normal' | 'midboss' | 'floorboss';

export interface EnemyArchetype {
  name: string;
  title?: string;
  spriteKey: 'goblin' | 'skeleton' | 'midboss' | 'floorboss';
  tintColor: string;
  accentColor: string;
  scale: number;
  hpMult: number;
  atkMult: number;
  speed: number;
  hasHeavySkill?: boolean;
  heavySkillName?: string;
  aoeRadius?: number;
}

export interface FloorTheme {
  floor: number;
  name: string;
  subtitle: string;
  mapKey: 'ruins' | 'boss';
  floorTint: string;
  ambientColor: string;
  recommendedPower: number;
  minions: EnemyArchetype[];
  midBoss: EnemyArchetype;
  floorBoss: EnemyArchetype;
}
