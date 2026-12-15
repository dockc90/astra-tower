import {
  CoreRelicDef,
  ElementalSynergyInfo,
  EnemyArchetype,
  FloorTheme,
  HeroClassId,
  HeroClassMeta,
  MemberComputedStats,
  PartyComputedSummary,
  PartySlotIndex,
  RuneElementId,
  RuneMeta,
  SaveData,
  StageRole,
  VisualTierInfo
} from '../types';

export const STONE_GOLD_PRICE = 140; // 강화석 부족 시 골드 즉시 자동 보충 단가
export const PARTY_UNLOCK_COSTS: [number, number, number] = [0, 150, 500];

export const VISUAL_TIERS: VisualTierInfo[] = [
  {
    tier: 0,
    minLevel: 0,
    name: '강철',
    badgeColor: '#94a3b8',
    primaryColor: '#e2e8f0',
    secondaryColor: '#94a3b8',
    weaponDesc: '정돈된 강철 무기 실루엣 & 화이트 코어 참격',
    armorDesc: '견고한 기본 전투 장갑',
    ringDesc: '발밑 슬림 전술 위치 링'
  },
  {
    tier: 1,
    minLevel: 2,
    name: '연마 .G',
    badgeColor: '#38bdf8',
    primaryColor: '#38bdf8',
    secondaryColor: '#0284c7',
    weaponDesc: '무기 날을 따라 흐르는 선명한 네온 림 광택',
    armorDesc: '외곽 슬림 보호 컨투어 림 활성화',
    ringDesc: '단일 정밀 기하학 궤도 링 회전'
  },
  {
    tier: 2,
    minLevel: 4,
    name: '별빛 제련',
    badgeColor: '#facc15',
    primaryColor: '#fde047',
    secondaryColor: '#f59e0b',
    weaponDesc: '씰온라인 감성 4각 별빛 스파클 & 샤프 빔 코어',
    armorDesc: '미세 스파클 입자 & 피격 완충 코팅',
    ringDesc: '기동 버니어 스파크 트레일 활성화'
  },
  {
    tier: 3,
    minLevel: 7,
    name: '상급 .DG',
    badgeColor: '#c084fc',
    primaryColor: '#c084fc',
    secondaryColor: '#22d3ee',
    weaponDesc: '영롱한 4각·8각 십자 별빛 트윙클 & GN 입자 비산',
    armorDesc: '선명한 사이코프레임 림 광택',
    ringDesc: '이중 정밀 눈금 궤도 링 & 잔상 기동'
  },
  {
    tier: 4,
    minLevel: 10,
    name: '명장 바인더',
    badgeColor: '#4ade80',
    primaryColor: '#4ade80',
    secondaryColor: '#22d3ee',
    weaponDesc: '고휘도 화이트 빔 블레이드 & 고밀도 별빛 트윙클',
    armorDesc: '등 뒤 슬림 건담 V자 광학 바인더 핀 전개',
    ringDesc: '고속 버니어 대시 애프터이미지 강화'
  },
  {
    tier: 5,
    minLevel: 13,
    name: '초월 .XG',
    badgeColor: '#fb7185',
    primaryColor: '#fb7185',
    secondaryColor: '#f472b6',
    weaponDesc: '씰 .XG 최상급 크리스탈 별빛 광채 & 초고속 빔 궤적',
    armorDesc: '듀얼 광학 슬릿 바인더 & GN 미세 입자장',
    ringDesc: '초정밀 홀로그램 전술 링 완성'
  },
  {
    tier: 6,
    minLevel: 16,
    name: '신화 판넬',
    badgeColor: '#f472b6',
    primaryColor: '#ffffff',
    secondaryColor: '#38bdf8',
    weaponDesc: '어깨 후방 슬림 핀 판넬 비트 2기 호위 & 지원 빔 사격',
    armorDesc: '아스트라 풀 프레임 바인더 & 프리즘 스타 스파클',
    ringDesc: '아스트라 초공간 기동 링 완성'
  }
];

export function getVisualTier(level: number): VisualTierInfo {
  let result = VISUAL_TIERS[0];
  for (const t of VISUAL_TIERS) {
    if (level >= t.minLevel) result = t;
  }
  return result;
}

export function getNextVisualTier(level: number): VisualTierInfo | null {
  for (const t of VISUAL_TIERS) {
    if (t.minLevel > level) return t;
  }
  return null;
}

export const HERO_CLASS_ORDER: HeroClassId[] = [
  'guardian',
  'ranger',
  'priest',
  'sorcerer',
  'assassin'
];

export const HERO_CLASSES: Record<HeroClassId, HeroClassMeta> = {
  guardian: {
    id: 'guardian',
    name: '가디언',
    shortName: '전사',
    weaponName: '성채 대검·방패',
    icon: '🛡️',
    weaponIcon: '⚔️',
    roleLabel: '전열 탱커',
    color: '#67b7ff',
    accentColor: '#a5d8ff',
    hpMult: 1.42,
    atkMult: 0.96,
    defMult: 1.48,
    atkSpeedBase: 1.05,
    moveSpeedBase: 132,
    range: 64,
    critBonus: 4,
    dodgeBonus: 0,
    tauntWeight: 3.2,
    desc: '선두에서 적의 공격을 끌어당기며 샤프한 초승달 빔 강타와 자가 방벽을 펼칩니다.'
  },
  ranger: {
    id: 'ranger',
    name: '레인저',
    shortName: '궁수',
    weaponName: '천궁 장궁',
    icon: '🏹',
    weaponIcon: '🏹',
    roleLabel: '후열 원거리',
    color: '#5fe39b',
    accentColor: '#b2f2bb',
    hpMult: 0.88,
    atkMult: 1.16,
    defMult: 0.85,
    atkSpeedBase: 1.42,
    moveSpeedBase: 144,
    range: 255,
    critBonus: 14,
    dodgeBonus: 4,
    tauntWeight: 0.7,
    desc: '안전한 후열에서 초고속 직선 빔 애로우를 연사해 단일·관통 폭딜을 넣습니다.'
  },
  priest: {
    id: 'priest',
    name: '프리스트',
    shortName: '힐러',
    weaponName: '성광의 성홀',
    icon: '✨',
    weaponIcon: '✨',
    roleLabel: '후열 힐·보호',
    color: '#ffe066',
    accentColor: '#fff9db',
    hpMult: 0.96,
    atkMult: 0.86,
    defMult: 0.98,
    atkSpeedBase: 1.12,
    moveSpeedBase: 136,
    range: 220,
    critBonus: 6,
    dodgeBonus: 3,
    tauntWeight: 0.65,
    desc: '신성 광탄 견제와 함께 아군 체력을 지속 회복하고 파티 전체 보호막을 씌웁니다.'
  },
  sorcerer: {
    id: 'sorcerer',
    name: '소서러',
    shortName: '마법사',
    weaponName: '아케인 스태프',
    icon: '🔮',
    weaponIcon: '🔮',
    roleLabel: '후열 광역',
    color: '#c78bff',
    accentColor: '#e5dbff',
    hpMult: 0.86,
    atkMult: 1.28,
    defMult: 0.84,
    atkSpeedBase: 1.02,
    moveSpeedBase: 134,
    range: 230,
    critBonus: 10,
    dodgeBonus: 2,
    tauntWeight: 0.7,
    desc: '적 밀집 지점에 비전 빔 오브를 터뜨려 다수의 몬스터를 동시에 제압합니다.'
  },
  assassin: {
    id: 'assassin',
    name: '어쌔신',
    shortName: '도적',
    weaponName: '그림자 쌍검',
    icon: '🗡️',
    weaponIcon: '🗡️',
    roleLabel: '측면 급습',
    color: '#ff758f',
    accentColor: '#ffc2d1',
    hpMult: 0.94,
    atkMult: 1.18,
    defMult: 0.9,
    atkSpeedBase: 1.38,
    moveSpeedBase: 174,
    range: 66,
    critBonus: 16,
    dodgeBonus: 10,
    tauntWeight: 1.0,
    desc: '빠른 버니어 기동으로 측면을 파고들어 2연타 트윈 빔 치명타를 꽂아 넣습니다.'
  }
};

export const RUNE_ORDER: RuneElementId[] = [
  'ruby',
  'sapphire',
  'topaz',
  'emerald',
  'diamond'
];

export const RUNES: Record<RuneElementId, RuneMeta> = {
  ruby: {
    id: 'ruby',
    name: '홍련 루비',
    shortName: '루비',
    icon: '🔥',
    color: '#ff4d6d',
    coreColor: '#ffe3e8',
    glowBg: 'rgba(255, 77, 109, 0.18)',
    atkPct: [14, 28, 45],
    critRateBonus: [0, 0, 0],
    critDmgBonus: [0, 0, 0],
    atkSpeedPct: [0, 0, 0],
    bossDmgPct: [0, 0, 0],
    effectSummary: [
      '공격력 +14% · 타격 시 30% 화염 작열 폭발',
      '공격력 +28% · 타격 시 35% 강화 화염 폭발',
      '공격력 +45% · 타격 시 40% 대화염 작열 폭발'
    ]
  },
  sapphire: {
    id: 'sapphire',
    name: '빙결 사파이어',
    shortName: '사파이어',
    icon: '❄️',
    color: '#4dabf7',
    coreColor: '#e7f5ff',
    glowBg: 'rgba(77, 171, 247, 0.18)',
    atkPct: [6, 12, 20],
    critRateBonus: [0, 0, 0],
    critDmgBonus: [22, 44, 70],
    atkSpeedPct: [0, 0, 0],
    bossDmgPct: [0, 0, 0],
    effectSummary: [
      '치명피해 +22% · 적 빙결 둔화 25% (콤보 기점)',
      '치명피해 +44% · 적 빙결 둔화 35% (콤보 기점)',
      '치명피해 +70% · 적 빙결 둔화 45% (콤보 기점)'
    ]
  },
  topaz: {
    id: 'topaz',
    name: '뇌전 토파즈',
    shortName: '토파즈',
    icon: '⚡',
    color: '#ffd43b',
    coreColor: '#fff9db',
    glowBg: 'rgba(255, 212, 59, 0.18)',
    atkPct: [8, 16, 25],
    critRateBonus: [8, 15, 22],
    critDmgBonus: [0, 0, 0],
    atkSpeedPct: [0, 0, 0],
    bossDmgPct: [0, 0, 0],
    effectSummary: [
      '치명타율 +8% · 타격 시 2기 연쇄 번개',
      '치명타율 +15% · 타격 시 3기 강화 연쇄 번개',
      '치명타율 +22% · 타격 시 3기 고압 연쇄 번개'
    ]
  },
  emerald: {
    id: 'emerald',
    name: '생명 에메랄드',
    shortName: '에메랄드',
    icon: '🌿',
    color: '#51cf66',
    coreColor: '#ebfbee',
    glowBg: 'rgba(81, 207, 102, 0.18)',
    atkPct: [6, 12, 20],
    critRateBonus: [0, 0, 0],
    critDmgBonus: [0, 0, 0],
    atkSpeedPct: [12, 24, 38],
    bossDmgPct: [0, 0, 0],
    effectSummary: [
      '공속 +12% · 적중 시 아군 회복 (힐러 치유 +25%)',
      '공속 +24% · 적중 시 아군 회복 (힐러 치유 +45%)',
      '공속 +38% · 적중 시 아군 회복 (힐러 치유 +70%)'
    ]
  },
  diamond: {
    id: 'diamond',
    name: '성광 다이아',
    shortName: '다이아',
    icon: '✨',
    color: '#e5dbff',
    coreColor: '#ffffff',
    glowBg: 'rgba(229, 219, 255, 0.22)',
    atkPct: [10, 20, 32],
    critRateBonus: [4, 8, 12],
    critDmgBonus: [0, 0, 0],
    atkSpeedPct: [0, 0, 0],
    bossDmgPct: [20, 38, 60],
    effectSummary: [
      '보스피해 +20% · 방어무시 신성타 (보호막 +30%)',
      '보스피해 +38% · 방어무시 신성타 (보호막 +55%)',
      '보스피해 +60% · 방어무시 신성타 (보호막 +85%)'
    ]
  }
};

export function getRuneActionCost(
  currentRuneId: RuneElementId | null,
  currentLevel: number,
  targetRuneId: RuneElementId
): { mode: 'socket' | 'upgrade' | 'swap' | 'max'; goldCost: number; stoneCost: number } {
  if (!currentRuneId || currentLevel <= 0) {
    return { mode: 'socket', goldCost: 260, stoneCost: 2 };
  }
  if (currentRuneId === targetRuneId) {
    if (currentLevel >= 3) {
      return { mode: 'max', goldCost: 0, stoneCost: 0 };
    }
    if (currentLevel === 1) {
      return { mode: 'upgrade', goldCost: 980, stoneCost: 5 };
    }
    return { mode: 'upgrade', goldCost: 2600, stoneCost: 12 };
  }
  return { mode: 'swap', goldCost: 140, stoneCost: 1 };
}

export const CORE_RELICS: CoreRelicDef[] = [
  {
    id: 'overclock',
    name: '빔 오버클럭',
    icon: '⚡',
    color: '#ffd43b',
    desc: '파티 전원 공격속도 +18% 영구 상승'
  },
  {
    id: 'rune_amp',
    name: '씰 공명 수정',
    icon: '💎',
    color: '#e5dbff',
    desc: '모든 보석 특수효과 발동률·위력 +35% 증폭'
  },
  {
    id: 'combo_core',
    name: '원소 연쇄 코어',
    icon: '🔗',
    color: '#66d9e8',
    desc: '초전도·융해 원소 콤보 피해량 +50% 증폭'
  },
  {
    id: 'aegis_binder',
    name: '광학 방벽 바인더',
    icon: '🛡️',
    color: '#74c0fc',
    desc: '스테이지 시작 시 전원 최대체력 28% 보호막 생성'
  },
  {
    id: 'great_forge',
    name: '명장 대장장이 인장',
    icon: '🔨',
    color: '#ffa94d',
    desc: '강화 성공 시 +2강 대성공 확률 +14%p 추가 상승'
  },
  {
    id: 'gold_drone',
    name: '황금 회수 드론',
    icon: '💰',
    color: '#ffe066',
    desc: '몬스터 토벌 골드 및 강화석 획득량 +32%'
  },
  {
    id: 'funnel_link',
    name: '판넬 화력 제어기',
    icon: '🛰️',
    color: '#f783ac',
    desc: '파티 전원 무기 공격력 +22% 및 비트 사격 강화'
  },
  {
    id: 'holy_pulse',
    name: '성역 생명 코어',
    icon: '🌿',
    color: '#69db7c',
    desc: '전투 중 파티 전원 초당 최대체력 3.5% 자동 재생'
  },
  {
    id: 'crit_lens',
    name: '약점 정밀 스캐너',
    icon: '🎯',
    color: '#ff8787',
    desc: '파티 전원 치명타 확률 +10% · 치명타 피해 +28%'
  },
  {
    id: 'vernier_thruster',
    name: 'GN 고기동 버니어',
    icon: '💨',
    color: '#99e9f2',
    desc: '공용 자동회피 +8% · 파티 각성 쿨타임 25% 감소'
  },
  {
    id: 'boss_slayer',
    name: '마탑 집행자의 문장',
    icon: '👑',
    color: '#ff6b6b',
    desc: '중간보스 및 층보스에게 주는 모든 피해 +30%'
  },
  {
    id: 'twin_strike',
    name: '잔상 트윈 드라이브',
    icon: '⚔️',
    color: '#da77f2',
    desc: '모든 공격 적중 시 20% 확률로 즉시 추가 연격 발생'
  }
];

export interface EnhanceRule {
  baseSuccessRate: number;
  failBonusAdd: number;
  failPityAdd: number;
  goldCost: number;
  stoneCost: number;
}

export function getEnhanceRule(currentLevel: number): EnhanceRule {
  const rates = [
    100, 100, 100, // +1, +2, +3 (초반 100% 확정)
    86, 76, 66,    // +4, +5, +6
    56, 48, 42,    // +7, +8, +9
    36, 32, 28,    // +10, +11, +12
    24, 21, 18,    // +13, +14, +15
    15, 13, 12     // +16 이상
  ];
  const baseSuccessRate = currentLevel < rates.length ? rates[currentLevel] : 10;
  const failBonusAdd = currentLevel < 6 ? 12 : currentLevel < 10 ? 8 : 5;
  const failPityAdd = currentLevel < 6 ? 35 : currentLevel < 10 ? 25 : 20;

  const goldCost = Math.round(80 * Math.pow(1.36, currentLevel) + currentLevel * 45);
  const stoneCost =
    currentLevel < 2
      ? 1
      : currentLevel < 5
        ? 2
        : currentLevel < 9
          ? 3 + Math.floor((currentLevel - 5) / 2)
          : 5 + Math.floor((currentLevel - 9) * 0.85);

  return {
    baseSuccessRate,
    failBonusAdd,
    failPityAdd,
    goldCost,
    stoneCost
  };
}

export function getWeaponBaseStats(level: number): { atk: number; crit: number } {
  const atk = Math.round(32 + level * 19 + Math.pow(level, 1.72) * 5.2);
  const crit = Math.min(35, Math.round(level * 1.4));
  return { atk, crit };
}

export function getArmorStats(level: number): { hp: number; def: number } {
  const hp = Math.round(280 + level * 115 + Math.pow(level, 1.66) * 32);
  const def = Math.round(8 + level * 4.5 + Math.pow(level, 1.38) * 1.6);
  return { hp, def };
}

export function getRingStats(level: number): { autoDodge: number; speedPct: number } {
  const autoDodge = Math.min(38, Math.round(level * 1.8));
  const speedPct = Math.round(level * 2.6);
  return { autoDodge, speedPct };
}

export function getPartyElementalSynergies(save: SaveData): ElementalSynergyInfo[] {
  const equippedRunes: RuneElementId[] = [];
  for (const slot of save.party) {
    if (slot.unlocked && slot.weapon.runeId && slot.weapon.runeLevel > 0) {
      equippedRunes.push(slot.weapon.runeId);
    }
  }

  const set = new Set(equippedRunes);
  const list: ElementalSynergyInfo[] = [];

  if (set.has('sapphire') && set.has('topaz')) {
    list.push({
      id: 'superconduct',
      name: '초전도 파쇄 (❄️+⚡)',
      icon: '⚡',
      color: '#66d9e8',
      desc: '빙결 적을 번개로 타격 시 방어무시 충격파 폭발'
    });
  }
  if (set.has('sapphire') && set.has('ruby')) {
    list.push({
      id: 'melt',
      name: '융해 충격 (❄️+🔥)',
      icon: '💥',
      color: '#ff6b6b',
      desc: '빙결 적을 화염으로 타격 시 피해량 1.8배 증폭'
    });
  }
  if (set.has('emerald') && set.has('diamond')) {
    list.push({
      id: 'sanctuary',
      name: '성역 공명 (🌿+✨)',
      icon: '🌟',
      color: '#69db7c',
      desc: '아군 회복·보호막 발동 시 3초간 전원 공속 +18%'
    });
  }
  if (equippedRunes.length === 3 && set.size === 1) {
    const r = RUNES[equippedRunes[0]];
    list.push({
      id: 'trinity',
      name: `${r.shortName} 삼위일체 (${r.icon}x3)`,
      icon: '👑',
      color: r.color,
      desc: '3인 동일 보석 공명으로 보석 특수효과 위력 +35%'
    });
  }

  return list;
}

export function computePartyStats(
  save: SaveData,
  awakenActive = false,
  sanctuaryActive = false
): PartyComputedSummary {
  const relics = new Set(save.relics);
  const armorBase = getArmorStats(save.sharedArmor.level);
  const ringBase = getRingStats(save.sharedRing.level);
  const armorTier = getVisualTier(save.sharedArmor.level);
  const ringTier = getVisualTier(save.sharedRing.level);

  const baseAutoDodge =
    6 +
    ringBase.autoDodge +
    (relics.has('vernier_thruster') ? 8 : 0) +
    (awakenActive ? 18 : 0);

  const members = save.party.map((slot): MemberComputedStats => {
    const cls = HERO_CLASSES[slot.classId];
    const wStat = getWeaponBaseStats(slot.weapon.level);
    const wTier = getVisualTier(slot.weapon.level);
    const runeMeta =
      slot.weapon.runeId && slot.weapon.runeLevel > 0 ? RUNES[slot.weapon.runeId] : null;
    const rIdx = Math.max(0, Math.min(2, slot.weapon.runeLevel - 1));

    const runeAtkMult = runeMeta ? 1 + runeMeta.atkPct[rIdx] / 100 : 1;
    const relicAtkMult = relics.has('funnel_link') ? 1.22 : 1;
    const awakenAtkMult = awakenActive ? 1.22 : 1;

    const atk = Math.round(
      wStat.atk * cls.atkMult * runeAtkMult * relicAtkMult * awakenAtkMult
    );
    const maxHp = Math.round(armorBase.hp * cls.hpMult);
    const def = Math.round(armorBase.def * cls.defMult);

    const critChance = Math.min(
      85,
      8 +
        wStat.crit +
        cls.critBonus +
        (runeMeta ? runeMeta.critRateBonus[rIdx] : 0) +
        (relics.has('crit_lens') ? 10 : 0)
    );

    const critMult = Number(
      (
        1.65 +
        (cls.id === 'assassin' ? 0.35 : 0) +
        (runeMeta ? runeMeta.critDmgBonus[rIdx] / 100 : 0) +
        (relics.has('crit_lens') ? 0.28 : 0)
      ).toFixed(2)
    );

    const speedBonusPct =
      ringBase.speedPct +
      (runeMeta ? runeMeta.atkSpeedPct[rIdx] : 0) +
      (relics.has('overclock') ? 18 : 0) +
      (sanctuaryActive ? 18 : 0) +
      (awakenActive ? 32 : 0);

    const atkSpeed = Number((cls.atkSpeedBase * (1 + speedBonusPct / 100)).toFixed(2));
    const moveSpeed = Math.round(cls.moveSpeedBase * (1 + Math.min(45, ringBase.speedPct) / 100));
    const dodgeChance = Math.min(68, baseAutoDodge + cls.dodgeBonus);

    const bossDmgMult =
      1 +
      (runeMeta ? runeMeta.bossDmgPct[rIdx] / 100 : 0) +
      (relics.has('boss_slayer') ? 0.3 : 0);

    const powerRaw =
      atk * atkSpeed * (1 + (critChance / 100) * (critMult - 1)) * 2.8 +
      maxHp * 0.42 +
      def * 6.5 +
      slot.weapon.runeLevel * 95;

    return {
      slotIndex: slot.slotIndex,
      unlocked: slot.unlocked,
      classMeta: cls,
      skinIndex: slot.skinIndex ?? 1,
      weaponLevel: slot.weapon.level,
      weaponTier: wTier,
      runeMeta,
      runeLevel: slot.weapon.runeLevel,
      atk,
      maxHp,
      def,
      critChance,
      critMult,
      atkSpeed,
      moveSpeed,
      range: cls.range,
      dodgeChance,
      bossDmgMult,
      combatPower: slot.unlocked ? Math.round(powerRaw) : 0
    };
  }) as [MemberComputedStats, MemberComputedStats, MemberComputedStats];

  const activeMembers = members.filter((m) => m.unlocked);
  const totalCombatPower = activeMembers.reduce((acc, m) => acc + m.combatPower, 0);
  const synergies = getPartyElementalSynergies(save);

  return {
    members,
    activeMembers,
    totalCombatPower,
    sharedDodgeChance: Math.min(65, baseAutoDodge),
    armorTier,
    ringTier,
    synergies
  };
}

export function formatStageCode(floor: number, stage: number): string {
  const s = String(stage).padStart(2, '0');
  if (stage === 3) return `${floor}층-${s} (중간보스)`;
  if (stage === 5) return `${floor}층-${s} (층보스)`;
  return `${floor}층-${s}`;
}

interface ZonePreset {
  zoneName: string;
  subtitle: string;
  floorTint: string;
  ambientColor: string;
  minions: EnemyArchetype[];
  midBoss: EnemyArchetype;
  floorBoss: EnemyArchetype;
}

const ZONE_PRESETS: ZonePreset[] = [
  {
    zoneName: '고대 석조 폐허',
    subtitle: '잊혀진 성채 회랑',
    floorTint: 'rgba(103, 183, 255, 0.05)',
    ambientColor: '#4dabf7',
    minions: [
      {
        name: '폐허 고블린 약탈병',
        icon: '👺',
        tintColor: '#69db7c',
        accentColor: '#b2f2bb',
        scale: 0.95,
        hpMult: 1.0,
        atkMult: 0.95,
        speed: 82
      },
      {
        name: '고대 석판 해골병',
        icon: '💀',
        tintColor: '#ced4da',
        accentColor: '#f8f9fa',
        scale: 1.0,
        hpMult: 1.12,
        atkMult: 1.02,
        speed: 74
      }
    ],
    midBoss: {
      name: '강철곤봉 오우거 수문장',
      title: '중간보스',
      icon: '👹',
      tintColor: '#ffa94d',
      accentColor: '#ffd8a8',
      scale: 1.38,
      hpMult: 4.4,
      atkMult: 1.42,
      speed: 68,
      hasHeavySkill: true,
      heavySkillName: '대지 분쇄 강타',
      aoeRadius: 108
    },
    floorBoss: {
      name: '폐허의 군주 아바돈',
      title: '층보스',
      icon: '👑',
      tintColor: '#ff4d6d',
      accentColor: '#ffc2d1',
      scale: 1.62,
      hpMult: 7.5,
      atkMult: 1.72,
      speed: 64,
      hasHeavySkill: true,
      heavySkillName: '심판의 암흑 파동',
      aoeRadius: 128
    }
  },
  {
    zoneName: '망자의 지하성소',
    subtitle: '푸른 영혼의 납골당',
    floorTint: 'rgba(151, 117, 250, 0.06)',
    ambientColor: '#9775fa',
    minions: [
      {
        name: '원한의 망령 기사',
        icon: '👻',
        tintColor: '#b197fc',
        accentColor: '#e5dbff',
        scale: 1.0,
        hpMult: 1.12,
        atkMult: 1.06,
        speed: 86
      },
      {
        name: '저주받은 해골 궁수',
        icon: '🦴',
        tintColor: '#74c0fc',
        accentColor: '#d0ebff',
        scale: 0.96,
        hpMult: 0.92,
        atkMult: 1.15,
        speed: 76,
        isRanged: true
      }
    ],
    midBoss: {
      name: '칠흑의 듀라한 집행관',
      title: '중간보스',
      icon: '⚔️',
      tintColor: '#9775fa',
      accentColor: '#e5dbff',
      scale: 1.4,
      hpMult: 4.8,
      atkMult: 1.5,
      speed: 74,
      hasHeavySkill: true,
      heavySkillName: '명계의 원형 참격',
      aoeRadius: 112
    },
    floorBoss: {
      name: '리치 대주교 말자하르',
      title: '층보스',
      icon: '🔮',
      tintColor: '#da77f2',
      accentColor: '#f3d9fa',
      scale: 1.64,
      hpMult: 8.2,
      atkMult: 1.8,
      speed: 66,
      hasHeavySkill: true,
      heavySkillName: '사령 폭발 진법',
      aoeRadius: 132
    }
  },
  {
    zoneName: '홍련의 용암성채',
    subtitle: '끓어오르는 화염 단조장',
    floorTint: 'rgba(255, 107, 107, 0.06)',
    ambientColor: '#ff6b6b',
    minions: [
      {
        name: '용암 비늘 화염병',
        icon: '🦎',
        tintColor: '#ff8787',
        accentColor: '#ffc9c9',
        scale: 1.02,
        hpMult: 1.18,
        atkMult: 1.12,
        speed: 88
      },
      {
        name: '흑요석 골렘 파수꾼',
        icon: '🗿',
        tintColor: '#ffa94d',
        accentColor: '#ffe8cc',
        scale: 1.08,
        hpMult: 1.32,
        atkMult: 1.05,
        speed: 68
      }
    ],
    midBoss: {
      name: '화염거인 이프리트',
      title: '중간보스',
      icon: '🔥',
      tintColor: '#ff922b',
      accentColor: '#ffd8a8',
      scale: 1.42,
      hpMult: 5.2,
      atkMult: 1.56,
      speed: 74,
      hasHeavySkill: true,
      heavySkillName: '마그마 분출',
      aoeRadius: 116
    },
    floorBoss: {
      name: '홍련룡 이그니스',
      title: '층보스',
      icon: '🐉',
      tintColor: '#ff4d6d',
      accentColor: '#ffe3e8',
      scale: 1.68,
      hpMult: 8.8,
      atkMult: 1.88,
      speed: 70,
      hasHeavySkill: true,
      heavySkillName: '용염 초신성 브레스',
      aoeRadius: 136
    }
  },
  {
    zoneName: '창공의 뇌전 첨탑',
    subtitle: '폭풍이 몰아치는 천상 회랑',
    floorTint: 'rgba(102, 217, 232, 0.06)',
    ambientColor: '#66d9e8',
    minions: [
      {
        name: '뇌전 발키리 정찰병',
        icon: '⚡',
        tintColor: '#66d9e8',
        accentColor: '#c5f6fa',
        scale: 1.0,
        hpMult: 1.15,
        atkMult: 1.18,
        speed: 96
      },
      {
        name: '천공 마도 포격기',
        icon: '💠',
        tintColor: '#ffd43b',
        accentColor: '#fff3bf',
        scale: 1.0,
        hpMult: 1.04,
        atkMult: 1.24,
        speed: 78,
        isRanged: true
      }
    ],
    midBoss: {
      name: '폭풍기신 케루빔',
      title: '중간보스',
      icon: '🌩️',
      tintColor: '#3bc9db',
      accentColor: '#c5f6fa',
      scale: 1.44,
      hpMult: 5.5,
      atkMult: 1.64,
      speed: 80,
      hasHeavySkill: true,
      heavySkillName: '고압 플라즈마 방전',
      aoeRadius: 118
    },
    floorBoss: {
      name: '뇌제 아스트라페',
      title: '층보스',
      icon: '👑',
      tintColor: '#ffd43b',
      accentColor: '#fff9db',
      scale: 1.68,
      hpMult: 9.2,
      atkMult: 1.94,
      speed: 74,
      hasHeavySkill: true,
      heavySkillName: '천벌 궤도 낙뢰',
      aoeRadius: 138
    }
  },
  {
    zoneName: '공허의 아스트라 마왕성',
    subtitle: '별빛과 심연이 교차하는 최상층',
    floorTint: 'rgba(240, 101, 149, 0.06)',
    ambientColor: '#f06595',
    minions: [
      {
        name: '심연 친위 마검사',
        icon: '😈',
        tintColor: '#f06595',
        accentColor: '#ffdeeb',
        scale: 1.04,
        hpMult: 1.26,
        atkMult: 1.24,
        speed: 96
      },
      {
        name: '공허 주시자 아처',
        icon: '👁️',
        tintColor: '#cc5de8',
        accentColor: '#f3d9fa',
        scale: 1.0,
        hpMult: 1.1,
        atkMult: 1.28,
        speed: 82,
        isRanged: true
      }
    ],
    midBoss: {
      name: '차원절단자 벨리알',
      title: '중간보스',
      icon: '🩸',
      tintColor: '#f06595',
      accentColor: '#ffdeeb',
      scale: 1.46,
      hpMult: 5.8,
      atkMult: 1.72,
      speed: 82,
      hasHeavySkill: true,
      heavySkillName: '공허 붕괴장',
      aoeRadius: 122
    },
    floorBoss: {
      name: '마탑신룡 아스트라 제로',
      title: '층보스',
      icon: '🐲',
      tintColor: '#ff4d6d',
      accentColor: '#ffffff',
      scale: 1.74,
      hpMult: 10.0,
      atkMult: 2.04,
      speed: 76,
      hasHeavySkill: true,
      heavySkillName: '종언의 차원 붕괴',
      aoeRadius: 142
    }
  }
];

export function getFloorTheme(floor: number): FloorTheme {
  const zoneIndex = Math.min(4, Math.floor((Math.max(1, floor) - 1) / 10));
  const preset = ZONE_PRESETS[zoneIndex];
  const recommendedPower = Math.round(450 * Math.pow(1.26, floor - 1));

  return {
    floor,
    name: `${floor}층 · ${preset.zoneName}`,
    subtitle: preset.subtitle,
    zoneIndex,
    floorTint: preset.floorTint,
    ambientColor: preset.ambientColor,
    recommendedPower,
    minions: preset.minions,
    midBoss: preset.midBoss,
    floorBoss: preset.floorBoss
  };
}

export function getStageEnemyScaling(
  floor: number,
  stage: number
): {
  role: StageRole;
  baseHp: number;
  baseAtk: number;
  minionCount: number;
  goldBase: number;
  stoneChance: number;
} {
  const role: StageRole =
    stage === 5 ? 'floorboss' : stage === 3 ? 'midboss' : 'normal';
  const fScale = Math.pow(1.25, Math.max(0, floor - 1));
  const sScale = 1 + (stage - 1) * 0.12;

  const baseHp = Math.round(135 * fScale * sScale);
  const baseAtk = Math.round(15 * Math.pow(1.2, Math.max(0, floor - 1)) * (1 + (stage - 1) * 0.08));
  const minionCount =
    role === 'floorboss' ? 3 : role === 'midboss' ? 3 : 5 + Math.min(3, Math.floor(stage / 2));

  const goldBase = Math.round((32 + floor * 18) * Math.pow(1.16, Math.min(25, floor - 1)));
  const stoneChance = role === 'floorboss' ? 1.0 : role === 'midboss' ? 0.85 : 0.26;

  return {
    role,
    baseHp,
    baseAtk,
    minionCount,
    goldBase,
    stoneChance
  };
}

export function getEquipGradeIndex(level: number): 1 | 2 | 3 | 4 | 5 {
  if (level >= 13) return 5;
  if (level >= 10) return 4;
  if (level >= 7) return 3;
  if (level >= 4) return 2;
  return 1;
}

export function getApprovedWeaponIconPath(
  classId: HeroClassId,
  level: number
): string | null {
  const g = String(getEquipGradeIndex(level)).padStart(2, '0');
  if (classId === 'guardian') {
    return `./assets/weapons/greatsword/greatsword_${g}.png`;
  }
  if (classId === 'ranger') {
    return `./assets/squad/weapons/bow/bow_${g}.png`;
  }
  if (classId === 'priest') {
    return `./assets/squad/weapons/scepter/scepter_${g}.png`;
  }
  if (classId === 'sorcerer') {
    return `./assets/squad/weapons/staff/staff_${g}.png`;
  }
  if (classId === 'assassin') {
    return `./assets/weapons/dualblade/dualblade_${g}.png`;
  }
  return null;
}

export function getApprovedSharedIconPath(
  kind: 'armor' | 'ring',
  level: number
): string {
  const g = String(getEquipGradeIndex(level)).padStart(2, '0');
  if (kind === 'armor') {
    return `./assets/equip/armor_solar/armor_${g}.png`;
  }
  return `./assets/equip/rings_solar/ring_solar_${g}.png`;
}

export const DEFAULT_SAVE: SaveData = {
  version: 3,
  gold: 260,
  stones: 4,
  party: [
    {
      slotIndex: 0,
      unlocked: true,
      classId: 'guardian',
      skinIndex: 1,
      weapon: { level: 0, bonusRate: 0, pity: 0, runeId: null, runeLevel: 0 }
    },
    {
      slotIndex: 1,
      unlocked: false,
      classId: 'ranger',
      skinIndex: 1,
      weapon: { level: 0, bonusRate: 0, pity: 0, runeId: null, runeLevel: 0 }
    },
    {
      slotIndex: 2,
      unlocked: false,
      classId: 'priest',
      skinIndex: 2,
      weapon: { level: 0, bonusRate: 0, pity: 0, runeId: null, runeLevel: 0 }
    }
  ],
  sharedArmor: { level: 0, bonusRate: 0, pity: 0 },
  sharedRing: { level: 0, bonusRate: 0, pity: 0 },
  relics: [],
  relicDraftFloors: [],
  pendingRelicChoices: null,
  highestFloor: 1,
  highestStage: 1,
  selectedFloor: 1,
  battleSpeed: 1,
  autoAdvance: true,
  soundOn: true,
  bgmOn: true
};
