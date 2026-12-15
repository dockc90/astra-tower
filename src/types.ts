export type HeroClassId = 'guardian' | 'ranger' | 'priest' | 'sorcerer' | 'assassin';

export type RuneElementId = 'ruby' | 'sapphire' | 'topaz' | 'emerald' | 'diamond';

export type PartySlotIndex = 0 | 1 | 2;

export type EquipTarget = 'weapon_0' | 'weapon_1' | 'weapon_2' | 'armor' | 'ring';

export interface EquipItemState {
  level: number;
  bonusRate: number; // 실패 시 누적 보너스 성공 확률 (%p)
  pity: number; // 0 - 100 (100 도달 시 확정 성공)
}

export interface WeaponSlotState extends EquipItemState {
  runeId: RuneElementId | null;
  runeLevel: number; // 0 (미장착) | 1 | 2 | 3
}

export type HeroSkinIndex = 1 | 2 | 3 | 4 | 5;

export interface PartySlotConfig {
  slotIndex: PartySlotIndex;
  unlocked: boolean;
  classId: HeroClassId;
  skinIndex: HeroSkinIndex;
  weapon: WeaponSlotState;
}

export interface SaveData {
  version: 3;
  gold: number;
  stones: number;
  party: [PartySlotConfig, PartySlotConfig, PartySlotConfig];
  sharedArmor: EquipItemState;
  sharedRing: EquipItemState;
  relics: string[];
  relicDraftFloors: number[];
  pendingRelicChoices: string[] | null;
  highestFloor: number;
  highestStage: number; // 1 - 5
  selectedFloor: number;
  battleSpeed: 1 | 2 | 4;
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

export interface HeroClassMeta {
  id: HeroClassId;
  name: string;
  shortName: string;
  weaponName: string;
  icon: string;
  weaponIcon: string;
  roleLabel: string;
  color: string;
  accentColor: string;
  hpMult: number;
  atkMult: number;
  defMult: number;
  atkSpeedBase: number;
  moveSpeedBase: number;
  range: number;
  critBonus: number;
  dodgeBonus: number;
  tauntWeight: number;
  desc: string;
}

export interface RuneMeta {
  id: RuneElementId;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  coreColor: string;
  glowBg: string;
  atkPct: [number, number, number];
  critRateBonus: [number, number, number];
  critDmgBonus: [number, number, number];
  atkSpeedPct: [number, number, number];
  bossDmgPct: [number, number, number];
  effectSummary: [string, string, string];
}

export interface CoreRelicDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  desc: string;
}

export interface ElementalSynergyInfo {
  id: 'superconduct' | 'melt' | 'sanctuary' | 'trinity';
  name: string;
  icon: string;
  color: string;
  desc: string;
}

export interface MemberComputedStats {
  slotIndex: PartySlotIndex;
  unlocked: boolean;
  classMeta: HeroClassMeta;
  skinIndex: HeroSkinIndex;
  weaponLevel: number;
  weaponTier: VisualTierInfo;
  runeMeta: RuneMeta | null;
  runeLevel: number;
  atk: number;
  maxHp: number;
  def: number;
  critChance: number;
  critMult: number;
  atkSpeed: number;
  moveSpeed: number;
  range: number;
  dodgeChance: number;
  bossDmgMult: number;
  combatPower: number;
}

export interface PartyComputedSummary {
  members: [MemberComputedStats, MemberComputedStats, MemberComputedStats];
  activeMembers: MemberComputedStats[];
  totalCombatPower: number;
  sharedDodgeChance: number;
  armorTier: VisualTierInfo;
  ringTier: VisualTierInfo;
  synergies: ElementalSynergyInfo[];
}

export type StageRole = 'normal' | 'midboss' | 'floorboss';

export interface EnemyArchetype {
  name: string;
  title?: string;
  icon: string;
  tintColor: string;
  accentColor: string;
  scale: number;
  hpMult: number;
  atkMult: number;
  speed: number;
  isRanged?: boolean;
  hasHeavySkill?: boolean;
  heavySkillName?: string;
  aoeRadius?: number;
}

export interface FloorTheme {
  floor: number;
  name: string;
  subtitle: string;
  zoneIndex: number; // 0 - 4 (5대 권역)
  floorTint: string;
  ambientColor: string;
  recommendedPower: number;
  minions: EnemyArchetype[];
  midBoss: EnemyArchetype;
  floorBoss: EnemyArchetype;
}
