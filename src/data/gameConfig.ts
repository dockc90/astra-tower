import {
  ComputedStats,
  EquipSlot,
  FloorTheme,
  SaveData,
  StatElixirs,
  VisualTierInfo
} from '../types';

export const VISUAL_TIERS: VisualTierInfo[] = [
  {
    tier: 0,
    minLevel: 0,
    name: '강철',
    badgeColor: '#94a3b8',
    primaryColor: '#e2e8f0',
    secondaryColor: '#94a3b8',
    weaponDesc: '기본 은빛 강철 참격',
    armorDesc: '견고한 수련 기사의 갑주',
    ringDesc: '발밑의 은은한 마력 고리'
  },
  {
    tier: 1,
    minLevel: 2,
    name: '청염 마력',
    badgeColor: '#38bdf8',
    primaryColor: '#38bdf8',
    secondaryColor: '#0284c7',
    weaponDesc: '푸른 마력 검신 광휘 & 이중 스파크 참격',
    armorDesc: '전신을 감싸는 푸른 수호의 오라',
    ringDesc: '회전하는 청색 룬 마법진 개방'
  },
  {
    tier: 2,
    minLevel: 4,
    name: '황금 파동',
    badgeColor: '#facc15',
    primaryColor: '#fde047',
    secondaryColor: '#f59e0b',
    weaponDesc: '황금 검신 오라 & 전방 관통 초승달 검기 발사',
    armorDesc: '주변을 공전하는 황금 수호 룬 구슬',
    ringDesc: '2중 황금 마법진 & 상승 빛무리'
  },
  {
    tier: 3,
    minLevel: 7,
    name: '뇌전 폭풍',
    badgeColor: '#a855f7',
    primaryColor: '#c084fc',
    secondaryColor: '#22d3ee',
    weaponDesc: '자색 뇌전 방전 & 몬스터 무리 연쇄 번개 발동',
    armorDesc: '타오르는 성기사 플라즈마 광휘',
    ringDesc: '비전 위습 2기 소환 (주변 몬스터 자동 마력탄 사격)'
  },
  {
    tier: 4,
    minLevel: 10,
    name: '천상 성광',
    badgeColor: '#fb923c',
    primaryColor: '#fef08a',
    secondaryColor: '#f97316',
    weaponDesc: '성광 폭발 참격 & 적 머리 위 심판의 빛기둥 낙하',
    armorDesc: '등 뒤에 펼쳐지는 찬란한 빛의 수호 날개 개방!',
    ringDesc: '3중 고대 별자리 대마법진 & 비전 위습 3기'
  },
  {
    tier: 5,
    minLevel: 13,
    name: '차원 절단',
    badgeColor: '#f43f5e',
    primaryColor: '#fb7185',
    secondaryColor: '#e879f9',
    weaponDesc: '십자 차원 절단 슬래시 & 공간 균열 광역 폭발',
    armorDesc: '대천사 홍련·황금 광익 진화 & 파동 보호막',
    ringDesc: '성운 대마법진 & 회피 성공 시 적에게 반격 뇌격!'
  },
  {
    tier: 6,
    minLevel: 16,
    name: '신화 아스트라',
    badgeColor: '#f472b6',
    primaryColor: '#ffffff',
    secondaryColor: '#38bdf8',
    weaponDesc: '부유하는 환영 신검 4자루 호위 폭격 & 초신성 참격',
    armorDesc: '신화 세라핌 초월 광익 & 머리 위 황금 헤일로(후광)',
    ringDesc: '우주 천체 아스트라 진법 & 4원소 크리스탈 폭풍'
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

export function formatStageCode(floor: number, stage: number): string {
  const s = String(stage).padStart(2, '0');
  if (stage === 3) return `${floor}층-${s} (중간보스)`;
  if (stage === 5) return `${floor}층-${s} (층보스)`;
  return `${floor}층-${s}`;
}

export const EQUIP_META: Record<
  EquipSlot,
  {
    name: string;
    icon: string;
    partLabel: string;
    optionSummary: string;
  }
> = {
  weapon: {
    name: '아스트라의 성검',
    icon: '⚔️',
    partLabel: '무기',
    optionSummary: '공격력 · 치명타 상승 / 검신 오라 & 타격 이펙트 진화'
  },
  armor: {
    name: '수호자의 성갑',
    icon: '🛡️',
    partLabel: '갑옷',
    optionSummary: '최대 체력 · 방어력 상승 / 전신 오라 & 빛의 날개 진화'
  },
  ring: {
    name: '환영의 비전 반지',
    icon: '💍',
    partLabel: '반지',
    optionSummary: '자동회피율 · 공속 상승 / 발밑 마법진 & 비전 위습 진화'
  }
};

export interface EnhanceRule {
  baseSuccessRate: number;
  failBonusAdd: number;
  failPityAdd: number;
  goldCost: number;
  stoneCost: number;
}

export function getEnhanceRule(currentLevel: number): EnhanceRule {
  const rates = [
    100, 100, 100, // +1, +2, +3 (초반 100% 확정!)
    85, 75, 65,    // +4, +5, +6
    55, 48, 42,    // +7, +8, +9
    36, 32, 28,    // +10, +11, +12
    24, 20, 18,    // +13, +14, +15
    15, 13, 12     // +16+
  ];
  const baseSuccessRate = currentLevel < rates.length ? rates[currentLevel] : 10;
  const failBonusAdd = currentLevel < 6 ? 12 : currentLevel < 10 ? 8 : 5;
  const failPityAdd = currentLevel < 6 ? 35 : currentLevel < 10 ? 25 : 20;

  const goldCost = Math.floor(45 * Math.pow(1.4, currentLevel) + currentLevel * 28);
  const stoneCost = Math.max(
    1,
    Math.floor(1 + currentLevel * 0.8 + Math.pow(currentLevel, 1.32) * 0.32)
  );

  return { baseSuccessRate, failBonusAdd, failPityAdd, goldCost, stoneCost };
}

export function getWeaponStats(level: number) {
  const atk = Math.floor(22 + level * 15 + Math.pow(level, 1.72) * 4.8);
  const crit = Math.min(65, 6 + level * 2.5);
  return { atk, crit };
}

export function getArmorStats(level: number) {
  const hp = Math.floor(160 + level * 82 + Math.pow(level, 1.68) * 24);
  const def = Math.floor(4 + level * 4.2 + Math.pow(level, 1.45) * 1.5);
  return { hp, def };
}

export function getRingStats(level: number) {
  const autoDodge = Number(Math.min(48, level * 2.6).toFixed(1));
  const speedPct = Math.min(95, level * 4.5);
  return { autoDodge, speedPct };
}

export function getElixirCost(lv: number): number {
  return Math.floor(40 * Math.pow(1.33, lv - 1) + (lv - 1) * 25);
}

export interface ShopStoneOffer {
  id: string;
  name: string;
  desc: string;
  icon: string;
  stones: number;
  goldCost: number;
}

export const SHOP_STONE_OFFERS: ShopStoneOffer[] = [
  {
    id: 'stone_1',
    name: '강화석 단품',
    desc: '대장간 장비 강화에 필요한 마력 강화석 1개',
    icon: '💎',
    stones: 1,
    goldCost: 65
  },
  {
    id: 'stone_5',
    name: '강화석 주머니 (5개)',
    desc: '5개 묶음 할인 구매 (개당 56G)',
    icon: '💠',
    stones: 5,
    goldCost: 280
  },
  {
    id: 'stone_20',
    name: '고순도 강화석 상자 (20개)',
    desc: '대량 강화용 20개 특가 상자 (개당 50G)',
    icon: '🧰',
    stones: 20,
    goldCost: 1000
  }
];

export const SHOP_ELIXIR_META: {
  key: keyof StatElixirs;
  icon: string;
  name: string;
  desc: string;
}[] = [
  {
    key: 'agilityLv',
    icon: '⚡',
    name: '바람의 비약 (회피·신속)',
    desc: '영구 자동회피 확률 +1.8%p · 공격/이동속도 증가'
  },
  {
    key: 'powerLv',
    icon: '⚔️',
    name: '투사의 비약 (공격력)',
    desc: '영구 기본 공격력 상승'
  },
  {
    key: 'vitalLv',
    icon: '🛡️',
    name: '수호의 비약 (생명·철벽)',
    desc: '영구 최대 체력 · 방어력 · 초당 회복 증가'
  },
  {
    key: 'arcaneLv',
    icon: '🔮',
    name: '비전의 비약 (스킬 강화)',
    desc: '영구 스킬 위력 +8% · 스킬/회피 쿨타임 감소'
  },
  {
    key: 'potionLv',
    icon: '🧪',
    name: '성수 포션 증류기 강화',
    desc: '전투 물약 회복량(%) 및 최대 휴대 개수 증가'
  }
];

export function computeHeroStats(save: SaveData, overdriveActive = false): ComputedStats {
  const wStats = getWeaponStats(save.equip.weapon.level);
  const aStats = getArmorStats(save.equip.armor.level);
  const rStats = getRingStats(save.equip.ring.level);

  const trainAtk =
    (save.training.powerLv - 1) * 10 +
    Math.floor(Math.pow(save.training.powerLv - 1, 1.4) * 2.6);
  const trainHp =
    (save.training.vitalLv - 1) * 52 +
    Math.floor(Math.pow(save.training.vitalLv - 1, 1.4) * 13);
  const hpRegen =
    2.5 + (save.training.vitalLv - 1) * 1.6 + save.equip.armor.level * 1.3;

  const baseAutoDodge = 6;
  const ringAutoDodge = rStats.autoDodge;
  const statAutoDodge = Number(
    Math.min(28, (save.training.agilityLv - 1) * 1.8).toFixed(1)
  );
  const buffDodge = overdriveActive ? 15 : 0;

  const autoDodgeChance = Number(
    Math.min(82, baseAutoDodge + ringAutoDodge + statAutoDodge + buffDodge).toFixed(1)
  );

  const agiSpeedPct = (save.training.agilityLv - 1) * 2.5;
  const totalSpeedMult =
    (1 + (rStats.speedPct + agiSpeedPct) / 100) * (overdriveActive ? 1.42 : 1);
  const atkSpeed = Number((1.35 * totalSpeedMult).toFixed(2));
  const moveSpeed = Math.min(
    330,
    Math.floor(175 * (1 + (rStats.speedPct * 0.35 + agiSpeedPct * 0.5) / 100) * (overdriveActive ? 1.2 : 1))
  );

  const atkBase = wStats.atk + trainAtk;
  const atk = Math.floor(atkBase * (overdriveActive ? 1.35 : 1));
  const maxHp = aStats.hp + trainHp;
  const def = aStats.def + Math.floor((save.training.vitalLv - 1) * 1.3);

  const critChance = Number(
    Math.min(85, wStats.crit + (overdriveActive ? 15 : 0)).toFixed(1)
  );
  const critMult = Number((1.65 + save.equip.weapon.level * 0.04).toFixed(2));

  const skillPowerMult = Number(
    (1 + (save.training.arcaneLv - 1) * 0.08 + save.equip.ring.level * 0.03).toFixed(2)
  );
  const cooldownReduction = Math.min(
    45,
    (save.training.arcaneLv - 1) * 2.2 + save.equip.ring.level * 1.0
  );

  const potionHealPct = Math.min(75, 35 + (save.training.potionLv - 1) * 5);
  const potionMaxCharges = Math.min(
    6,
    3 + Math.floor((save.training.potionLv - 1) / 2)
  );

  const weaponTier = getVisualTier(save.equip.weapon.level);
  const armorTier = getVisualTier(save.equip.armor.level);
  const ringTier = getVisualTier(save.equip.ring.level);

  const combatPower = Math.floor(
    atk * atkSpeed * (1 + (critChance / 100) * (critMult - 1)) * 2.4 +
      maxHp * 0.45 +
      def * 8 +
      autoDodgeChance * 6 +
      skillPowerMult * 35
  );

  return {
    atk,
    maxHp,
    def,
    hpRegen,
    critChance,
    critMult,
    atkSpeed,
    moveSpeed,
    autoDodgeChance,
    baseAutoDodge,
    ringAutoDodge,
    statAutoDodge,
    skillPowerMult,
    cooldownReduction,
    potionHealPct,
    potionMaxCharges,
    combatPower,
    weaponTier,
    armorTier,
    ringTier
  };
}

export const BASE_FLOORS: FloorTheme[] = [
  {
    floor: 1,
    name: '1층 · 고블린 폐허',
    subtitle: '고대 석조 안뜰에 퍼진 고블린 약탈단',
    mapKey: 'ruins',
    floorTint: 'rgba(16, 185, 129, 0.05)',
    ambientColor: '#4ade80',
    recommendedPower: 220,
    minions: [
      {
        name: '고블린 약탈병',
        spriteKey: 'goblin',
        tintColor: '#4ade80',
        accentColor: '#facc15',
        scale: 0.92,
        hpMult: 0.9,
        atkMult: 0.9,
        speed: 78
      },
      {
        name: '고블린 광전사',
        spriteKey: 'goblin',
        tintColor: '#22c55e',
        accentColor: '#fb923c',
        scale: 1.02,
        hpMult: 1.1,
        atkMult: 1.0,
        speed: 85
      }
    ],
    midBoss: {
      name: '강철몽둥이 크룩',
      title: '1층-03 중간보스',
      spriteKey: 'midboss',
      tintColor: '#fb923c',
      accentColor: '#ef4444',
      scale: 1.48,
      hpMult: 4.2,
      atkMult: 1.4,
      speed: 72,
      hasHeavySkill: true,
      heavySkillName: '대지 분쇄 충격파',
      aoeRadius: 105
    },
    floorBoss: {
      name: '폐허의 폭군 오우거 킹',
      title: '1층-05 층보스',
      spriteKey: 'floorboss',
      tintColor: '#ef4444',
      accentColor: '#facc15',
      scale: 1.85,
      hpMult: 7.5,
      atkMult: 1.7,
      speed: 66,
      hasHeavySkill: true,
      heavySkillName: '폭군의 화염 대폭발',
      aoeRadius: 135
    }
  },
  {
    floor: 2,
    name: '2층 · 망자의 지하성소',
    subtitle: '푸른 원혼과 해골 기사단이 배회하는 회랑',
    mapKey: 'ruins',
    floorTint: 'rgba(56, 189, 248, 0.12)',
    ambientColor: '#38bdf8',
    recommendedPower: 520,
    minions: [
      {
        name: '해골 검투사',
        spriteKey: 'skeleton',
        tintColor: '#cbd5e1',
        accentColor: '#38bdf8',
        scale: 0.95,
        hpMult: 1.0,
        atkMult: 1.05,
        speed: 84
      },
      {
        name: '망자의 중갑병',
        spriteKey: 'skeleton',
        tintColor: '#94a3b8',
        accentColor: '#818cf8',
        scale: 1.06,
        hpMult: 1.2,
        atkMult: 1.05,
        speed: 75
      }
    ],
    midBoss: {
      name: '처형자 듀라한',
      title: '2층-03 중간보스',
      spriteKey: 'midboss',
      tintColor: '#38bdf8',
      accentColor: '#c084fc',
      scale: 1.52,
      hpMult: 4.6,
      atkMult: 1.5,
      speed: 78,
      hasHeavySkill: true,
      heavySkillName: '단두대의 원형 참격',
      aoeRadius: 112
    },
    floorBoss: {
      name: '심연 군주 말자르',
      title: '2층-05 층보스',
      spriteKey: 'floorboss',
      tintColor: '#a855f7',
      accentColor: '#22d3ee',
      scale: 1.88,
      hpMult: 8.2,
      atkMult: 1.8,
      speed: 70,
      hasHeavySkill: true,
      heavySkillName: '명계의 사령 대폭발',
      aoeRadius: 140
    }
  },
  {
    floor: 3,
    name: '3층 · 홍련의 용암성채',
    subtitle: '검은 흑요석 바닥과 화염 군단의 요새',
    mapKey: 'boss',
    floorTint: 'rgba(239, 68, 68, 0.1)',
    ambientColor: '#fb923c',
    recommendedPower: 1100,
    minions: [
      {
        name: '용암 척후병',
        spriteKey: 'goblin',
        tintColor: '#f97316',
        accentColor: '#fde047',
        scale: 0.98,
        hpMult: 1.1,
        atkMult: 1.1,
        speed: 88
      },
      {
        name: '화염 해골기사',
        spriteKey: 'skeleton',
        tintColor: '#fb7185',
        accentColor: '#facc15',
        scale: 1.08,
        hpMult: 1.25,
        atkMult: 1.15,
        speed: 82
      }
    ],
    midBoss: {
      name: '업화의 흑기병장',
      title: '3층-03 중간보스',
      spriteKey: 'midboss',
      tintColor: '#f97316',
      accentColor: '#fde047',
      scale: 1.55,
      hpMult: 5.0,
      atkMult: 1.6,
      speed: 80,
      hasHeavySkill: true,
      heavySkillName: '홍련 분출 강타',
      aoeRadius: 118
    },
    floorBoss: {
      name: '염마왕 이그니스',
      title: '3층-05 층보스',
      spriteKey: 'floorboss',
      tintColor: '#dc2626',
      accentColor: '#fef08a',
      scale: 1.94,
      hpMult: 9.0,
      atkMult: 1.9,
      speed: 74,
      hasHeavySkill: true,
      heavySkillName: '초열 지옥성 폭발',
      aoeRadius: 145
    }
  },
  {
    floor: 4,
    name: '4층 · 창공의 뇌전 첨탑',
    subtitle: '번개 마력이 소용돌이치는 고위 성소',
    mapKey: 'ruins',
    floorTint: 'rgba(168, 85, 247, 0.14)',
    ambientColor: '#c084fc',
    recommendedPower: 2200,
    minions: [
      {
        name: '뇌전 파수병',
        spriteKey: 'skeleton',
        tintColor: '#818cf8',
        accentColor: '#fde047',
        scale: 1.02,
        hpMult: 1.18,
        atkMult: 1.18,
        speed: 92
      },
      {
        name: '폭풍 약탈자',
        spriteKey: 'goblin',
        tintColor: '#38bdf8',
        accentColor: '#e879f9',
        scale: 1.04,
        hpMult: 1.15,
        atkMult: 1.2,
        speed: 96
      }
    ],
    midBoss: {
      name: '뇌격의 심판관 아리아',
      title: '4층-03 중간보스',
      spriteKey: 'midboss',
      tintColor: '#818cf8',
      accentColor: '#22d3ee',
      scale: 1.56,
      hpMult: 5.4,
      atkMult: 1.65,
      speed: 86,
      hasHeavySkill: true,
      heavySkillName: '천뢰 낙하 진법',
      aoeRadius: 120
    },
    floorBoss: {
      name: '천둥군주 아스트라페',
      title: '4층-05 층보스',
      spriteKey: 'floorboss',
      tintColor: '#9333ea',
      accentColor: '#22d3ee',
      scale: 1.95,
      hpMult: 9.8,
      atkMult: 2.0,
      speed: 78,
      hasHeavySkill: true,
      heavySkillName: '신벌 뇌전 초신성',
      aoeRadius: 148
    }
  },
  {
    floor: 5,
    name: '5층 · 공허의 마왕성',
    subtitle: '차원이 일그러진 탑 최상층 왕좌',
    mapKey: 'boss',
    floorTint: 'rgba(244, 63, 94, 0.14)',
    ambientColor: '#f43f5e',
    recommendedPower: 4200,
    minions: [
      {
        name: '공허의 사도',
        spriteKey: 'skeleton',
        tintColor: '#c084fc',
        accentColor: '#fb7185',
        scale: 1.06,
        hpMult: 1.25,
        atkMult: 1.25,
        speed: 92
      },
      {
        name: '심연 광전사',
        spriteKey: 'goblin',
        tintColor: '#e11d48',
        accentColor: '#38bdf8',
        scale: 1.08,
        hpMult: 1.3,
        atkMult: 1.25,
        speed: 94
      }
    ],
    midBoss: {
      name: '차원 집행관 녹투스',
      title: '5층-03 중간보스',
      spriteKey: 'midboss',
      tintColor: '#ec4899',
      accentColor: '#38bdf8',
      scale: 1.6,
      hpMult: 6.0,
      atkMult: 1.75,
      speed: 88,
      hasHeavySkill: true,
      heavySkillName: '차원 붕괴 충격파',
      aoeRadius: 126
    },
    floorBoss: {
      name: '타락한 성왕 벨리알',
      title: '5층-05 최종보스',
      spriteKey: 'floorboss',
      tintColor: '#f43f5e',
      accentColor: '#fde047',
      scale: 2.05,
      hpMult: 11.5,
      atkMult: 2.15,
      speed: 82,
      hasHeavySkill: true,
      heavySkillName: '종언의 아스트라 멸절',
      aoeRadius: 155
    }
  }
];

export function getFloorTheme(floor: number): FloorTheme {
  if (floor <= BASE_FLOORS.length) {
    return BASE_FLOORS[floor - 1];
  }
  const base = BASE_FLOORS[(floor - 1) % BASE_FLOORS.length];
  const power = Math.floor(4200 * Math.pow(1.62, floor - 5));
  return {
    ...base,
    floor,
    name: `${floor}층 · 심연의 환영탑`,
    subtitle: `한계를 넘어선 초월 토벌 구역 제${floor - 5}층`,
    recommendedPower: power,
    midBoss: {
      ...base.midBoss,
      name: `심연 ${base.midBoss.name}`,
      title: `${floor}층-03 중간보스`
    },
    floorBoss: {
      ...base.floorBoss,
      name: `초월 ${base.floorBoss.name}`,
      title: `${floor}층-05 층보스`
    }
  };
}

export function getStageEnemyScaling(floor: number, stage: number) {
  const floorMult = Math.pow(1.74, floor - 1);
  const stageMult = 1 + (stage - 1) * 0.16;
  const baseHp = Math.floor(62 * floorMult * stageMult);
  const baseAtk = Math.floor(
    10 * Math.pow(1.5, floor - 1) * (1 + (stage - 1) * 0.12)
  );
  const goldDrop = Math.floor(18 * Math.pow(1.55, floor - 1) * stageMult);
  return { baseHp, baseAtk, goldDrop };
}

export const DEFAULT_SAVE: SaveData = {
  gold: 200,
  stones: 8,
  equip: {
    weapon: { level: 0, bonusRate: 0, pity: 0 },
    armor: { level: 0, bonusRate: 0, pity: 0 },
    ring: { level: 0, bonusRate: 0, pity: 0 }
  },
  training: {
    powerLv: 1,
    vitalLv: 1,
    agilityLv: 1,
    arcaneLv: 1,
    potionLv: 1
  },
  highestFloor: 1,
  highestStage: 1,
  selectedFloor: 1,
  autoSkill: true,
  autoDodge: true,
  autoAdvance: true,
  soundOn: true,
  bgmOn: true
};
