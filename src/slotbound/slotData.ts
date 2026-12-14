import {
  CoreDef,
  ImprintStacks,
  PaylineMatch,
  PlayerUnit,
  PromotedClassId,
  PromotionChoice,
  SymbolId,
  SymbolMeta,
  UnitArchetype,
  WaveInfo
} from './types';

export const SYMBOLS: Record<SymbolId, SymbolMeta> = {
  shield: {
    id: 'shield',
    icon: '🛡️',
    name: '성채 방패',
    unitName: '수호기사',
    color: '#67b7ff',
    bgTint: 'rgba(65, 138, 225, 0.22)',
    weight: 21,
    imprintDesc: '체력 +18% · 전투 시작 보호막 +90'
  },
  sword: {
    id: 'sword',
    icon: '⚔️',
    name: '집행 대검',
    unitName: '광전사',
    color: '#ff6b6b',
    bgTint: 'rgba(232, 74, 74, 0.22)',
    weight: 21,
    imprintDesc: '공격력 +16% · 치명타 확률 +8%'
  },
  bow: {
    id: 'bow',
    icon: '🏹',
    name: '폭풍 장궁',
    unitName: '명사수',
    color: '#5fe39b',
    bgTint: 'rgba(67, 197, 130, 0.22)',
    weight: 20,
    imprintDesc: '공격속도 +14% · 방어 관통 피해 +18'
  },
  hat: {
    id: 'hat',
    icon: '🎩',
    name: '비전 고깔',
    unitName: '비전술사',
    color: '#c78bff',
    bgTint: 'rgba(167, 94, 242, 0.22)',
    weight: 20,
    imprintDesc: '연쇄 번개 확률 +18% · 마법 화력 +15%'
  },
  horse: {
    id: 'horse',
    icon: '🐴',
    name: '황금 군마',
    unitName: '돌격기병',
    color: '#ffb55a',
    bgTint: 'rgba(235, 148, 52, 0.22)',
    weight: 18,
    imprintDesc: '이동속도 +15% · 처치 시 3초 광분'
  },
  crown: {
    id: 'crown',
    icon: '👑',
    name: '황제 왕관 (WILD)',
    unitName: '아스트라 황제',
    color: '#ffe066',
    bgTint: 'rgba(255, 212, 59, 0.30)',
    weight: 9,
    imprintDesc: '모든 심볼 대체(와일드) · 라인당 +60G 보너스'
  }
};

export const SYMBOL_ORDER: SymbolId[] = ['shield', 'sword', 'bow', 'hat', 'horse', 'crown'];

export const PAYLINES: [number, number][][] = [
  // 가로 3줄
  [[0, 0], [0, 1], [0, 2]],
  [[1, 0], [1, 1], [1, 2]],
  [[2, 0], [2, 1], [2, 2]],
  // 세로 3줄
  [[0, 0], [1, 0], [2, 0]],
  [[0, 1], [1, 1], [2, 1]],
  [[0, 2], [1, 2], [2, 2]],
  // 대각선 2줄
  [[0, 0], [1, 1], [2, 2]],
  [[2, 0], [1, 1], [0, 2]]
];

export interface BaseUnitSpec {
  archetype: UnitArchetype;
  name: string;
  icon: string;
  hp: number;
  atk: number;
  atkSpeed: number; // 초당 공격 횟수
  range: number;    // px
  moveSpeed: number;
  color: string;
  preferFront: boolean;
}

export const BASE_UNITS: Record<UnitArchetype, BaseUnitSpec> = {
  shield: {
    archetype: 'shield',
    name: '수호기사',
    icon: '🛡️',
    hp: 680,
    atk: 36,
    atkSpeed: 0.95,
    range: 54,
    moveSpeed: 76,
    color: '#67b7ff',
    preferFront: true
  },
  sword: {
    archetype: 'sword',
    name: '광전사',
    icon: '⚔️',
    hp: 470,
    atk: 58,
    atkSpeed: 1.15,
    range: 58,
    moveSpeed: 92,
    color: '#ff6b6b',
    preferFront: true
  },
  bow: {
    archetype: 'bow',
    name: '명사수',
    icon: '🏹',
    hp: 290,
    atk: 52,
    atkSpeed: 1.45,
    range: 250,
    moveSpeed: 80,
    color: '#5fe39b',
    preferFront: false
  },
  hat: {
    archetype: 'hat',
    name: '비전술사',
    icon: '🎩',
    hp: 280,
    atk: 64,
    atkSpeed: 1.05,
    range: 235,
    moveSpeed: 75,
    color: '#c78bff',
    preferFront: false
  },
  horse: {
    archetype: 'horse',
    name: '돌격기병',
    icon: '🐴',
    hp: 520,
    atk: 50,
    atkSpeed: 1.25,
    range: 64,
    moveSpeed: 132,
    color: '#ffb55a',
    preferFront: true
  },
  royal: {
    archetype: 'royal',
    name: '아스트라 황제',
    icon: '👑',
    hp: 920,
    atk: 98,
    atkSpeed: 1.45,
    range: 175,
    moveSpeed: 105,
    color: '#ffe066',
    preferFront: true
  }
};

export const PROMOTIONS: Record<Exclude<UnitArchetype, 'royal'>, [PromotionChoice, PromotionChoice]> = {
  shield: [
    {
      id: 'paladin',
      name: '태양 성기사',
      icon: '☀️',
      roleTag: '광역 치유 · 성역 탱커',
      desc: '체력 1.6배 증가, 2.5초마다 주변 아군 체력을 회복시키는 성광 오라 발동',
      hpMult: 1.6,
      atkMult: 1.25,
      spdMult: 1.1,
      rangeBonus: 8,
      color: '#ffd43b'
    },
    {
      id: 'darklord',
      name: '심연 암흑군주',
      icon: '🩸',
      roleTag: '화염 오라 · 흡혈 탱커',
      desc: '주변 적들을 불태우는 암흑 화염파 방출 및 피해량의 22% 체력 흡수',
      hpMult: 1.4,
      atkMult: 1.55,
      spdMult: 1.15,
      rangeBonus: 14,
      color: '#ff4d6d'
    }
  ],
  sword: [
    {
      id: 'swordmaster',
      name: '천공 검성',
      icon: '⚡',
      roleTag: '초고속 치명타 딜러',
      desc: '공격속도 1.5배, 기본 치명타 확률 +30% 및 검기 사거리 확장',
      hpMult: 1.25,
      atkMult: 1.45,
      spdMult: 1.5,
      rangeBonus: 36,
      color: '#4dabf7'
    },
    {
      id: 'slayer',
      name: '혈염 학살자',
      icon: '🪓',
      roleTag: '광역 회전베기 · 처형',
      desc: '공격 시 주변 적 전체 광역 타격, 체력 35% 이하 적에게 1.8배 처형 피해',
      hpMult: 1.35,
      atkMult: 1.65,
      spdMult: 1.15,
      rangeBonus: 22,
      color: '#ff5c5c'
    }
  ],
  bow: [
    {
      id: 'sniper',
      name: '심판 저격수',
      icon: '🎯',
      roleTag: '보스 킬러 · 초장거리',
      desc: '사거리 대폭 증가 및 공격력 1.85배, 최대 체력이 가장 높은 보스·정예 우선 조준',
      hpMult: 1.2,
      atkMult: 1.85,
      spdMult: 1.1,
      rangeBonus: 110,
      color: '#69db7c'
    },
    {
      id: 'stormranger',
      name: '폭풍 연사궁수',
      icon: '🌪️',
      roleTag: '3연발 다중 탄막',
      desc: '공격 시 최대 3명의 적에게 동시에 폭풍 화살 발사, 공격속도 1.4배',
      hpMult: 1.2,
      atkMult: 1.28,
      spdMult: 1.4,
      rangeBonus: 40,
      color: '#38d9a9'
    }
  ],
  hat: [
    {
      id: 'archmage',
      name: '뇌전 대현자',
      icon: '🌩️',
      roleTag: '광역 낙뢰 · 4연쇄 번개',
      desc: '공격마다 최대 4기 적에게 튕기는 고압 연쇄 낙뢰 방출',
      hpMult: 1.2,
      atkMult: 1.6,
      spdMult: 1.25,
      rangeBonus: 45,
      color: '#da77f2'
    },
    {
      id: 'saint',
      name: '성녀 프리스트',
      icon: '✨',
      roleTag: '전군 회복 · 축복 서포터',
      desc: '공격과 동시에 가장 다친 아군을 대량 치유하고 주변 아군 공격속도 버프',
      hpMult: 1.35,
      atkMult: 1.25,
      spdMult: 1.35,
      rangeBonus: 50,
      color: '#ffe066'
    }
  ],
  horse: [
    {
      id: 'dragoon',
      name: '홍련 용기병',
      icon: '🐉',
      roleTag: '돌격 충격파 · 광역 스턴',
      desc: '돌격 타격 시 전방 충격파로 적들을 밀쳐내고 0.6초 기절 유발',
      hpMult: 1.45,
      atkMult: 1.5,
      spdMult: 1.2,
      rangeBonus: 18,
      color: '#ff922b'
    },
    {
      id: 'royallancer',
      name: '황실 창기병',
      icon: '⚜️',
      roleTag: '전투 골드 약탈 · 지휘',
      desc: '적 처치마다 즉시 +8G 약탈 획득 및 전열 아군 공격력 증가',
      hpMult: 1.35,
      atkMult: 1.4,
      spdMult: 1.35,
      rangeBonus: 20,
      color: '#fcc419'
    }
  ]
};

export const CORES: CoreDef[] = [
  {
    id: 'crown_magnet',
    name: '황제의 자석 코어',
    icon: '👑',
    tier: 'legend',
    desc: '슬롯에서 황금 왕관(WILD) 등장 확률 2배 증가 + 왕관 포함 당첨 시 추가 +40G'
  },
  {
    id: 'golden_bank',
    name: '황금 복리 금고',
    icon: '🏦',
    tier: 'epic',
    desc: '웨이브 종료 이자가 100G당 +25G로 상승하고 최대 이자 한도가 150G로 확장'
  },
  {
    id: 'double_absorb',
    name: '포식의 심장 코어',
    icon: '🧬',
    tier: 'legend',
    desc: '유닛 흡수 시 획득 경험치 1.8배 및 흡수 각인(Imprint)이 2스택씩 중첩'
  },
  {
    id: 'diagonal_jackpot',
    name: '교차 운명의 주사위',
    icon: '🎲',
    tier: 'epic',
    desc: '대각선 페이라인 당첨 시 스핀 비용 100G 즉시 환급 + 피버 게이지 +25%'
  },
  {
    id: 'nudge_engine',
    name: '정밀 태엽 조작기',
    icon: '⚙️',
    tier: 'rare',
    desc: '매 웨이브 시작 시 무료 넛지(Nudge) 토큰을 +2개씩 추가 충전'
  },
  {
    id: 'spin_regulator',
    name: '인플레이션 억제기',
    icon: '🪙',
    tier: 'epic',
    desc: '웨이브 내 연속 스핀 비용 상승폭이 +50G에서 +25G로 절반 감소'
  },
  {
    id: 'lightning_conduit',
    name: '천둥의 제단 코어',
    icon: '⚡',
    tier: 'epic',
    desc: '모든 아군의 기본 공격에 25% 확률로 적 2기를 타격하는 연쇄 번개 부여'
  },
  {
    id: 'iron_citadel',
    name: '불멸의 성벽 코어',
    icon: '🏰',
    tier: 'rare',
    desc: '전열(우측 2열)에 배치된 아군의 최대 체력 +35% 및 시작 보호막 +140'
  },
  {
    id: 'blood_frenzy',
    name: '피의 갈증 코어',
    icon: '🩸',
    tier: 'rare',
    desc: '모든 아군 공격력 +22% 및 적 처치 시 최대 체력의 8% 즉시 회복'
  }
];

export function findPromotionSpec(promotedId: PromotedClassId | null): PromotionChoice | null {
  if (!promotedId) return null;
  if (promotedId === 'emperor') {
    return {
      id: 'emperor',
      name: '아스트라 신성황제',
      icon: '👑',
      roleTag: '전설 지휘관 · 전천후 심판자',
      desc: '3왕관 잭팟으로 강림한 절대자. 관통 광선과 아군 전체 사기 진작을 동시 수행',
      hpMult: 1.35,
      atkMult: 1.4,
      spdMult: 1.25,
      rangeBonus: 30,
      color: '#ffe066'
    };
  }
  for (const list of Object.values(PROMOTIONS)) {
    for (const choice of list) {
      if (choice.id === promotedId) return choice;
    }
  }
  return null;
}

export interface ComputedUnitCombatStats {
  maxHp: number;
  atk: number;
  atkSpeed: number;
  range: number;
  moveSpeed: number;
  critChance: number;
  shieldStart: number;
  armorPen: number;
  chainChance: number;
  color: string;
}

export function computeUnitCombatStats(unit: PlayerUnit, activeCores: string[]): ComputedUnitCombatStats {
  const base = BASE_UNITS[unit.archetype];
  const promo = findPromotionSpec(unit.promotedId);
  const lvScale = 1 + (unit.level - 1) * 0.34;

  const hasIronCitadel = activeCores.includes('iron_citadel') && unit.gridCol >= 2;
  const hasBloodFrenzy = activeCores.includes('blood_frenzy');
  const hasLightningCore = activeCores.includes('lightning_conduit');

  const hpMult =
    lvScale *
    (promo ? promo.hpMult : 1) *
    (1 + unit.imprints.shield * 0.18) *
    (hasIronCitadel ? 1.35 : 1);

  const atkMult =
    lvScale *
    (promo ? promo.atkMult : 1) *
    (1 + unit.imprints.sword * 0.16 + unit.imprints.hat * 0.15) *
    (hasBloodFrenzy ? 1.22 : 1);

  const spdMult =
    (promo ? promo.spdMult : 1) *
    (1 + unit.imprints.bow * 0.14);

  return {
    maxHp: Math.round(base.hp * hpMult),
    atk: Math.round(base.atk * atkMult),
    atkSpeed: Number((base.atkSpeed * spdMult).toFixed(2)),
    range: base.range + (promo ? promo.rangeBonus : 0),
    moveSpeed: Math.round(base.moveSpeed * (1 + unit.imprints.horse * 0.15)),
    critChance: Math.min(0.85, 0.08 + unit.imprints.sword * 0.08 + (unit.promotedId === 'swordmaster' ? 0.3 : 0)),
    shieldStart: unit.imprints.shield * 90 + (hasIronCitadel ? 140 : 0),
    armorPen: unit.imprints.bow * 18,
    chainChance: Math.min(0.9, unit.imprints.hat * 0.18 + (hasLightningCore ? 0.25 : 0) + (unit.promotedId === 'archmage' ? 0.65 : 0)),
    color: promo ? promo.color : base.color
  };
}

export function rollWeightedSymbol(activeCores: string[], boostedWeights?: Partial<Record<SymbolId, number>>): SymbolId {
  const crownMult = activeCores.includes('crown_magnet') ? 2.1 : 1;
  let total = 0;
  const pool: { id: SymbolId; w: number }[] = SYMBOL_ORDER.map((id) => {
    let w = SYMBOLS[id].weight;
    if (id === 'crown') w *= crownMult;
    if (boostedWeights && boostedWeights[id]) w *= boostedWeights[id]!;
    total += w;
    return { id, w };
  });

  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.w;
    if (r <= 0) return item.id;
  }
  return 'sword';
}

export function rollSlotGrid(
  prevGrid: SymbolId[][],
  lockedCols: [boolean, boolean, boolean],
  activeCores: string[],
  forceFeverJackpot: boolean
): SymbolId[][] {
  const next: SymbolId[][] = [
    [...prevGrid[0]],
    [...prevGrid[1]],
    [...prevGrid[2]]
  ];

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (!lockedCols[c]) {
        next[r][c] = rollWeightedSymbol(activeCores);
      }
    }
  }

  if (forceFeverJackpot) {
    // 피버 100% 천장 발동: 가로 중앙줄 + 대각선에 확실한 멀티 잭팟 및 왕관 심볼 보장!
    const heroChoices: SymbolId[] = ['shield', 'sword', 'bow', 'hat', 'horse'];
    const picked = heroChoices[Math.floor(Math.random() * heroChoices.length)];
    for (let c = 0; c < 3; c++) {
      if (!lockedCols[c]) {
        next[1][c] = c === 1 ? 'crown' : picked;
      }
    }
    if (!lockedCols[0]) next[0][0] = picked;
    if (!lockedCols[2]) next[2][2] = picked;
  }

  return next;
}

export function evaluatePaylines(grid: SymbolId[][]): PaylineMatch[] {
  const matches: PaylineMatch[] = [];

  PAYLINES.forEach((coords, lineIndex) => {
    const syms = coords.map(([r, c]) => grid[r][c]);
    const nonWilds = syms.filter((s) => s !== 'crown');
    const wildCount = 3 - nonWilds.length;

    if (nonWilds.length === 0) {
      // 3 황금 왕관 대잭팟!
      matches.push({
        lineIndex,
        cells: coords,
        matchedSymbol: 'crown',
        wildCount: 3
      });
    } else {
      const target = nonWilds[0];
      if (nonWilds.every((s) => s === target)) {
        matches.push({
          lineIndex,
          cells: coords,
          matchedSymbol: target,
          wildCount
        });
      }
    }
  });

  return matches;
}

export function createEmptyImprints(): ImprintStacks {
  return { shield: 0, sword: 0, bow: 0, hat: 0, horse: 0 };
}

export function getWaveInfo(wave: number): WaveInfo {
  const isBoss = wave % 15 === 0;
  const isJudgment = !isBoss && wave % 5 === 0;

  if (isBoss) {
    return {
      wave,
      type: 'boss',
      title: `심연 마룡 강림 (보스 웨이브)`,
      enemyCount: 14 + Math.floor(wave * 0.8),
      hpScale: 1 + (wave - 1) * 0.34,
      atkScale: 1 + (wave - 1) * 0.22,
      hasAssassin: true,
      bossName: '공허의 폭군 아자젤',
      rewardGold: 260 + wave * 18
    };
  }

  if (isJudgment) {
    return {
      wave,
      type: 'judgment',
      title: `심판의 웨이브 (후열 암살 & 정예 돌격)`,
      enemyCount: 13 + wave,
      hpScale: 1 + (wave - 1) * 0.28,
      atkScale: 1 + (wave - 1) * 0.19,
      hasAssassin: true,
      rewardGold: 185 + wave * 14
    };
  }

  return {
    wave,
    type: 'normal',
    title: `마계 침공군 제${wave}파`,
    enemyCount: 7 + Math.floor(wave * 1.35),
    hpScale: 1 + (wave - 1) * 0.22,
    atkScale: 1 + (wave - 1) * 0.15,
    hasAssassin: wave >= 7 && wave % 3 === 1,
    rewardGold: 120 + wave * 10
  };
}
