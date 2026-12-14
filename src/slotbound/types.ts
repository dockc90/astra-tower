export type SymbolId = 'shield' | 'sword' | 'bow' | 'hat' | 'horse' | 'crown';

export type UnitArchetype = 'shield' | 'sword' | 'bow' | 'hat' | 'horse' | 'royal';

export type PromotedClassId =
  | 'paladin'
  | 'darklord'
  | 'swordmaster'
  | 'slayer'
  | 'sniper'
  | 'stormranger'
  | 'archmage'
  | 'saint'
  | 'dragoon'
  | 'royallancer'
  | 'emperor';

export interface SymbolMeta {
  id: SymbolId;
  icon: string;
  name: string;
  unitName: string;
  color: string;
  bgTint: string;
  weight: number;
  imprintDesc: string;
}

export interface PaylineMatch {
  lineIndex: number;
  cells: [number, number][]; // [row, col]
  matchedSymbol: SymbolId;
  wildCount: number;
}

export interface PromotionChoice {
  id: PromotedClassId;
  name: string;
  icon: string;
  roleTag: string;
  desc: string;
  hpMult: number;
  atkMult: number;
  spdMult: number;
  rangeBonus: number;
  color: string;
}

export interface ImprintStacks {
  shield: number; // 체력 & 시작 보호막
  sword: number;  // 치명타율 & 근접/물리 증폭
  bow: number;    // 공격속도 & 방어 관통
  hat: number;    // 연쇄 번개 확률 & 스킬 화력
  horse: number;  // 이동속도 & 처치 시 공속 광분
}

export interface PlayerUnit {
  uid: string;
  archetype: UnitArchetype;
  promotedId: PromotedClassId | null;
  pendingPromotion: boolean;
  name: string;
  icon: string;
  level: number;
  exp: number;
  expToNext: number;
  gridCol: number; // 0..3 (0-1 후열, 2-3 전열)
  gridRow: number; // 0..3
  imprints: ImprintStacks;
  totalDamageDealt: number;
}

export interface CoreDef {
  id: string;
  name: string;
  icon: string;
  tier: 'rare' | 'epic' | 'legend';
  desc: string;
}

export type WaveType = 'normal' | 'judgment' | 'boss';

export interface WaveInfo {
  wave: number;
  type: WaveType;
  title: string;
  enemyCount: number;
  hpScale: number;
  atkScale: number;
  hasAssassin: boolean;
  bossName?: string;
  rewardGold: number;
}
