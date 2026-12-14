import './slotStyles.css';
import { SlotBattleEngine } from './battleEngine';
import { SlotSoundEngine } from './slotAudio';
import {
  BASE_UNITS,
  computeUnitCombatStats,
  CORES,
  createEmptyImprints,
  evaluatePaylines,
  getWaveInfo,
  PROMOTIONS,
  rollSlotGrid,
  rollWeightedSymbol,
  SYMBOL_ORDER,
  SYMBOLS
} from './slotData';
import { CoreDef, PaylineMatch, PlayerUnit, PromotionChoice, SymbolId, UnitArchetype } from './types';

const MAX_FIELD_UNITS = 8;
const MAX_BENCH_UNITS = 6;

const sound = new SlotSoundEngine();

// 게임 런 상태
let gold = 350;
let lives = 5;
let wave = 1;
let spinsThisWave = 0;
let nudgeTokens = 2;
let feverGauge = 0; // 0..100

let slotGrid: SymbolId[][] = [
  ['shield', 'crown', 'sword'],
  ['bow', 'hat', 'horse'],
  ['sword', 'bow', 'shield']
];
let lockedCols: [boolean, boolean, boolean] = [false, false, false];
let spinningCols: [boolean, boolean, boolean] = [false, false, false];
let isSpinning = false;
let canNudgeCurrentSpin = false;
let claimedLineIndicesThisSpin = new Set<number>();
let activeMatches: PaylineMatch[] = [];
let slotLogHtml = '레버를 당겨 병력을 소환하세요! 가로·세로·대각선 3칸 일치 시 즉시 출격합니다.';

let fieldUnits: PlayerUnit[] = [];
let benchUnits: PlayerUnit[] = [];
let activeCores: string[] = [];
let uidSeq = 1;

// 모달 상태
let coreDraftOptions: CoreDef[] | null = null;
let coreDraftTitle = '';
let promotionTargetUnit: PlayerUnit | null = null;
let gameEndModal: { victory: boolean; title: string; desc: string } | null = null;

const root = document.querySelector<HTMLDivElement>('#slotbound-app')!;
root.innerHTML = `
  <div class="sb-shell">
    <header class="sb-topbar">
      <div class="sb-brand">
        <span style="font-size:22px;">🎰</span>
        <span class="sb-brand-title">크라운바운드 (CROWNBOUND)</span>
        <span class="sb-brand-sub">슬롯바운드 벤치마킹 MVP</span>
      </div>

      <div class="sb-hud-metrics" id="hud-metrics"></div>

      <div class="sb-controls">
        <button class="sb-btn speed-active" data-speed="1">1x</button>
        <button class="sb-btn" data-speed="2">2x</button>
        <button class="sb-btn" data-speed="4">⚡4x</button>
        <button class="sb-btn" id="btn-sfx">🔊 사운드</button>
        <button class="sb-btn" id="btn-reset">🔄 새 런</button>
        <button class="sb-btn start-battle" id="btn-start-wave">⚔️ 전투 시작</button>
      </div>
    </header>

    <main class="sb-main-grid">
      <!-- 좌측: 악마의 3x3 슬롯머신 -->
      <section class="slot-cabinet">
        <div class="slot-demon-crest">
          <div class="demon-face">😈 운명의 슬롯 제단</div>
          <div class="spin-cost-badge" id="spin-cost-label">🪙 100G</div>
        </div>

        <div class="fever-wrap">
          <div class="fever-head">
            <span>🔥 피버 잭팟 천장 (100% 시 멀티라인+왕관 확정)</span>
            <span id="fever-pct">0%</span>
          </div>
          <div class="fever-track">
            <div class="fever-fill" id="fever-fill" style="width:0%"></div>
          </div>
        </div>

        <div class="reel-locks-row" id="reel-locks-row"></div>

        <div class="slot-body-row">
          <div class="reel-window" id="reel-window">
            <div id="reel-cells-mount" style="display:contents;"></div>
            <svg class="payline-svg" id="payline-svg" viewBox="0 0 300 270" preserveAspectRatio="none"></svg>
          </div>
          <div class="lever-track" id="lever-track" title="레버 당기기 (Space)">
            <div class="lever-shaft"></div>
            <div class="lever-knob"></div>
          </div>
        </div>

        <div class="nudge-row" id="nudge-row"></div>

        <button class="spin-main-btn" id="btn-spin-main">🎰 레버 당기기 (SPACE)</button>

        <div class="slot-result-log" id="slot-result-log"></div>

        <div class="symbol-legend">
          <div class="legend-item">🛡️ 방패: 수호기사 (체력·보호막 각인)</div>
          <div class="legend-item">⚔️ 대검: 광전사 (공격·치명타 각인)</div>
          <div class="legend-item">🏹 장궁: 명사수 (공속·관통 각인)</div>
          <div class="legend-item">🎩 모자: 비전술사 (연쇄번개 각인)</div>
          <div class="legend-item">🐴 군마: 돌격기병 (기동·광분 각인)</div>
          <div class="legend-item" style="color:#ffe066;">👑 왕관: WILD 대체 + 보너스 골드</div>
        </div>
      </section>

      <!-- 우측: 전장 아레나 + 코어 + 대기석/흡수/전직 -->
      <section class="arena-column">
        <div class="cores-bar" id="cores-bar"></div>

        <div class="arena-stage-wrap">
          <div class="canvas-frame">
            <canvas id="slot-battle-canvas"></canvas>
          </div>
          <aside class="dps-panel">
            <div class="dps-title">📊 실시간 딜량 미터기</div>
            <div id="dps-list" style="display:flex;flex-direction:column;gap:7px;"></div>
          </aside>
        </div>

        <div class="tactical-dock">
          <div class="bench-box">
            <div class="box-header">
              <span>🎒 대기석 (최대 ${MAX_BENCH_UNITS}칸)</span>
              <span style="font-size:11px;color:#b5a8cc;">전장 챔피언에게 흡수시켜 각인을 계승하세요</span>
            </div>
            <div class="bench-slots" id="bench-slots"></div>
          </div>

          <div class="inspector-box" id="inspector-box"></div>
        </div>
      </section>
    </main>

    <div id="modal-mount"></div>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#slot-battle-canvas')!;
const hudMetrics = document.querySelector<HTMLDivElement>('#hud-metrics')!;
const spinCostLabel = document.querySelector<HTMLDivElement>('#spin-cost-label')!;
const feverPctEl = document.querySelector<HTMLSpanElement>('#fever-pct')!;
const feverFillEl = document.querySelector<HTMLDivElement>('#fever-fill')!;
const reelLocksRow = document.querySelector<HTMLDivElement>('#reel-locks-row')!;
const reelCellsMount = document.querySelector<HTMLDivElement>('#reel-cells-mount')!;
const paylineSvg = document.querySelector<SVGSVGElement>('#payline-svg')!;
const leverTrack = document.querySelector<HTMLDivElement>('#lever-track')!;
const nudgeRow = document.querySelector<HTMLDivElement>('#nudge-row')!;
const btnSpinMain = document.querySelector<HTMLButtonElement>('#btn-spin-main')!;
const slotResultLog = document.querySelector<HTMLDivElement>('#slot-result-log')!;
const coresBar = document.querySelector<HTMLDivElement>('#cores-bar')!;
const dpsList = document.querySelector<HTMLDivElement>('#dps-list')!;
const benchSlots = document.querySelector<HTMLDivElement>('#bench-slots')!;
const inspectorBox = document.querySelector<HTMLDivElement>('#inspector-box')!;
const modalMount = document.querySelector<HTMLDivElement>('#modal-mount')!;
const btnStartWave = document.querySelector<HTMLButtonElement>('#btn-start-wave')!;
const btnSfx = document.querySelector<HTMLButtonElement>('#btn-sfx')!;
const btnReset = document.querySelector<HTMLButtonElement>('#btn-reset')!;

const engine = new SlotBattleEngine(canvas, sound, {
  onKillGold: (bounty) => {
    gold += bounty;
    renderHud();
  },
  onDamageUpdate: () => {
    renderDpsMeter();
  },
  onBattleEnd: (victory, survivingEnemies) => {
    handleWaveEnd(victory, survivingEnemies);
  }
});

function getSpinCost(): number {
  const step = activeCores.includes('spin_regulator') ? 25 : 50;
  const lockCount = lockedCols.filter(Boolean).length;
  return 100 + spinsThisWave * step + lockCount * 25;
}

function calcWaveInterest(): number {
  const rate = activeCores.includes('golden_bank') ? 25 : 15;
  const cap = activeCores.includes('golden_bank') ? 150 : 75;
  return Math.min(cap, Math.floor(gold / 100) * rate);
}

function findEmptyFieldSpot(preferFront: boolean): { col: number; row: number } | null {
  const cols = preferFront ? [3, 2, 1, 0] : [0, 1, 2, 3];
  for (const col of cols) {
    for (let row = 0; row < 4; row++) {
      const taken = fieldUnits.some((u) => u.gridCol === col && u.gridRow === row);
      if (!taken) return { col, row };
    }
  }
  return null;
}

function createPlayerUnit(archetype: UnitArchetype, col = 2, row = 1): PlayerUnit {
  const base = BASE_UNITS[archetype];
  return {
    uid: `u_${uidSeq++}`,
    archetype,
    promotedId: archetype === 'royal' ? 'emperor' : null,
    pendingPromotion: false,
    name: base.name,
    icon: base.icon,
    level: archetype === 'royal' ? 3 : 1,
    exp: 0,
    expToNext: 2,
    gridCol: col,
    gridRow: row,
    imprints: createEmptyImprints(),
    totalDamageDealt: 0
  };
}

function summonUnitFromSymbol(sym: SymbolId): string {
  const archetype: UnitArchetype = sym === 'crown' ? 'royal' : sym;
  const base = BASE_UNITS[archetype];

  if (fieldUnits.length < MAX_FIELD_UNITS) {
    const spot = findEmptyFieldSpot(base.preferFront) || { col: 2, row: 0 };
    const unit = createPlayerUnit(archetype, spot.col, spot.row);
    fieldUnits.push(unit);
    if (!engine.selectedUid) engine.selectedUid = unit.uid;
    syncEnginePrep();
    return `✨ 전장 소환: <b>${unit.icon} ${unit.name}</b>`;
  }

  if (benchUnits.length < MAX_BENCH_UNITS) {
    const unit = createPlayerUnit(archetype, 0, 0);
    benchUnits.push(unit);
    return `🎒 대기석 합류: <b>${unit.icon} ${unit.name}</b>`;
  }

  // 전장과 대기석이 모두 가득 찼다면 선택된 아군(또는 최전방 주력)에게 자동 흡수!
  const target =
    fieldUnits.find((u) => u.uid === engine.selectedUid) || fieldUnits[0];
  const tempDonor = createPlayerUnit(archetype, 0, 0);
  absorbUnitInto(tempDonor, target, false);
  return `🧬 만석 자동 흡수: <b>${target.name}</b> 각인 강화!`;
}

function absorbUnitInto(donor: PlayerUnit, recipient: PlayerUnit, removeFromLists = true): void {
  if (donor.uid === recipient.uid) return;

  if (removeFromLists) {
    fieldUnits = fieldUnits.filter((u) => u.uid !== donor.uid);
    benchUnits = benchUnits.filter((u) => u.uid !== donor.uid);
  }

  const hasDoubleCore = activeCores.includes('double_absorb');
  const stackGain = (hasDoubleCore ? 2 : 1) + Math.max(0, donor.level - 1);

  // 재료 유닛의 본래 병과 + 재료가 품고 있던 누적 각인까지 계승!
  if (donor.archetype !== 'royal') {
    recipient.imprints[donor.archetype] += stackGain;
  } else {
    recipient.imprints.sword += stackGain;
    recipient.imprints.shield += stackGain;
  }
  recipient.imprints.shield += donor.imprints.shield;
  recipient.imprints.sword += donor.imprints.sword;
  recipient.imprints.bow += donor.imprints.bow;
  recipient.imprints.hat += donor.imprints.hat;
  recipient.imprints.horse += donor.imprints.horse;

  const expGain = Math.round((1 + (donor.level - 1) * 1.5) * (hasDoubleCore ? 1.8 : 1));
  recipient.exp += expGain;

  let leveledUp = false;
  while (recipient.exp >= recipient.expToNext) {
    recipient.exp -= recipient.expToNext;
    recipient.level += 1;
    recipient.expToNext = Math.round(recipient.expToNext * 1.65 + 1);
    leveledUp = true;
  }

  if (recipient.level >= 3 && !recipient.promotedId && recipient.archetype !== 'royal') {
    recipient.pendingPromotion = true;
    promotionTargetUnit = recipient;
  }

  sound.playAbsorb();
  engine.selectedUid = recipient.uid;
  if (fieldUnits.some((u) => u.uid === recipient.uid)) {
    engine.triggerAbsorbFx(
      recipient.gridCol,
      recipient.gridRow,
      leveledUp ? `Lv.${recipient.level} 각인 진화!` : '+각인 흡수!'
    );
  }

  syncEnginePrep();
  renderAll();
}

function applyPromotion(unit: PlayerUnit, choice: PromotionChoice): void {
  unit.promotedId = choice.id;
  unit.pendingPromotion = false;
  unit.name = choice.name;
  unit.icon = choice.icon;
  promotionTargetUnit = null;
  sound.playPromote();
  if (fieldUnits.some((u) => u.uid === unit.uid)) {
    engine.triggerAbsorbFx(unit.gridCol, unit.gridRow, `★ ${choice.name} 전직!`);
  }
  syncEnginePrep();
  renderAll();
}

function openCoreDraft(title: string): void {
  const unowned = CORES.filter((c) => !activeCores.includes(c.id));
  if (unowned.length === 0) return;
  const shuffled = [...unowned].sort(() => Math.random() - 0.5);
  coreDraftOptions = shuffled.slice(0, 3);
  coreDraftTitle = title;
  renderModal();
}

function triggerSpin(): void {
  if (isSpinning || engine.inBattle) return;
  if (lockedCols[0] && lockedCols[1] && lockedCols[2]) {
    slotLogHtml = '⚠️ 3개 열이 모두 잠겨 있습니다. 최소 1개 열의 잠금을 해제하세요!';
    renderSlotPanel();
    return;
  }

  const cost = getSpinCost();
  if (gold < cost) {
    slotLogHtml = `⚠️ 골드가 부족합니다! (필요: ${cost}G / 보유: ${gold}G — 전투를 시작해 골드와 이자를 획득하세요)`;
    renderSlotPanel();
    return;
  }

  gold -= cost;
  spinsThisWave += 1;
  isSpinning = true;
  canNudgeCurrentSpin = false;
  claimedLineIndicesThisSpin.clear();
  activeMatches = [];

  const isFeverJackpot = feverGauge >= 100;
  if (isFeverJackpot) {
    feverGauge = 0;
  }

  const finalGrid = rollSlotGrid(slotGrid, lockedCols, activeCores, isFeverJackpot);

  sound.playLeverPull();
  leverTrack.classList.add('pulled');
  window.setTimeout(() => leverTrack.classList.remove('pulled'), 240);

  spinningCols = [!lockedCols[0], !lockedCols[1], !lockedCols[2]];
  slotLogHtml = isFeverJackpot
    ? '🔥 <b>피버 100% 천장 발동!!</b> 황금 왕관 멀티 잭팟 회전 중...'
    : '🎰 운명의 릴 회전 중...';
  renderAll();

  const tickInterval = window.setInterval(() => {
    for (let c = 0; c < 3; c++) {
      if (spinningCols[c]) {
        for (let r = 0; r < 3; r++) {
          slotGrid[r][c] = rollWeightedSymbol(activeCores);
        }
      }
    }
    sound.playReelTick();
    renderReelCellsOnly();
  }, 65);

  // 열별 순차 정지 연출 (도파민 극대화)
  [0, 1, 2].forEach((colIdx) => {
    const delay = 260 + colIdx * 190;
    window.setTimeout(() => {
      if (spinningCols[colIdx]) {
        spinningCols[colIdx] = false;
        for (let r = 0; r < 3; r++) {
          slotGrid[r][colIdx] = finalGrid[r][colIdx];
        }
        sound.playReelStop(colIdx);
        renderReelCellsOnly();
      }

      if (colIdx === 2) {
        window.clearInterval(tickInterval);
        isSpinning = false;
        canNudgeCurrentSpin = true;
        // 잠금은 1회 스핀 유지 후 자동 해제
        lockedCols = [false, false, false];
        resolveNewPaylines(isFeverJackpot, false);
      }
    }, delay);
  });
}

function resolveNewPaylines(wasFever: boolean, fromNudge: boolean): void {
  const allMatches = evaluatePaylines(slotGrid);
  activeMatches = allMatches;
  const freshMatches = allMatches.filter((m) => !claimedLineIndicesThisSpin.has(m.lineIndex));

  if (freshMatches.length === 0) {
    if (!fromNudge) {
      sound.playNoMatch();
      feverGauge = Math.min(100, feverGauge + 35);
      slotLogHtml = `💨 아쉽게 빗나갔습니다! <b>[▲/▼ 넛지]</b>로 한 칸 밀어 라인을 맞추거나 피버 게이지(+35%)를 채우세요.`;
    } else {
      slotLogHtml = `🔧 열을 이동했습니다. 아직 완성된 신규 라인이 없습니다.`;
    }
    renderAll();
    return;
  }

  const logs: string[] = [];
  let bonusGold = 0;
  let hasTripleCrown = false;

  for (const m of freshMatches) {
    claimedLineIndicesThisSpin.add(m.lineIndex);
    if (m.matchedSymbol === 'crown') {
      hasTripleCrown = true;
      bonusGold += 180;
    } else if (m.wildCount > 0) {
      bonusGold += m.wildCount * (activeCores.includes('crown_magnet') ? 100 : 60);
    }

    if ((m.lineIndex === 6 || m.lineIndex === 7) && activeCores.includes('diagonal_jackpot')) {
      bonusGold += 100;
      feverGauge = Math.min(100, feverGauge + 25);
    }

    logs.push(summonUnitFromSymbol(m.matchedSymbol));
  }

  if (freshMatches.length >= 2) {
    // 멀티라인 콤보 보너스 골드
    bonusGold += (freshMatches.length - 1) * 45;
  } else if (!wasFever && !fromNudge) {
    feverGauge = Math.min(100, feverGauge + 15);
  }

  if (bonusGold > 0) {
    gold += bonusGold;
    logs.push(`🪙 잭팟 보너스 <b>+${bonusGold}G</b>`);
  }

  sound.playPaylineWin(freshMatches.length, hasTripleCrown);
  const comboPrefix =
    freshMatches.length >= 3
      ? '🌟 <b>MEGA JACKPOT (' + freshMatches.length + ' LINES)!!</b> '
      : freshMatches.length === 2
      ? '⚡ <b>DOUBLE LINE!</b> '
      : '🎯 <b>LINE MATCH!</b> ';
  slotLogHtml = comboPrefix + logs.join(' · ');

  syncEnginePrep();
  renderAll();
}

function nudgeColumn(col: number, dir: -1 | 1): void {
  if (isSpinning || engine.inBattle || !canNudgeCurrentSpin || nudgeTokens <= 0) return;
  nudgeTokens -= 1;
  const colVals = [slotGrid[0][col], slotGrid[1][col], slotGrid[2][col]];
  if (dir === -1) {
    // 위로 한 칸 밀기: 새 심볼이 아래에서 등장
    slotGrid[0][col] = colVals[1];
    slotGrid[1][col] = colVals[2];
    slotGrid[2][col] = rollWeightedSymbol(activeCores);
  } else {
    // 아래로 한 칸 밀기
    slotGrid[2][col] = colVals[1];
    slotGrid[1][col] = colVals[0];
    slotGrid[0][col] = rollWeightedSymbol(activeCores);
  }
  sound.playNudge();
  resolveNewPaylines(false, true);
}

function startCombatPhase(): void {
  if (engine.inBattle || isSpinning) return;
  if (fieldUnits.length === 0) {
    slotLogHtml = '⚠️ 전장에 배치된 아군이 없습니다! 먼저 슬롯 레버를 당겨 유닛을 소환하세요.';
    renderSlotPanel();
    return;
  }
  const wInfo = getWaveInfo(wave);
  engine.startWaveBattle(fieldUnits, activeCores, wInfo);
  renderAll();
}

function handleWaveEnd(victory: boolean, survivingEnemies: number): void {
  const wInfo = getWaveInfo(wave);
  if (victory) {
    const interest = calcWaveInterest();
    const totalGain = wInfo.rewardGold + interest;
    gold += totalGain;

    const wasBoss = wInfo.type === 'boss';
    const wasJudgment = wInfo.type === 'judgment';

    slotLogHtml = `🏆 <b>WAVE ${wave} 승리!</b> 토벌 보상 +${wInfo.rewardGold}G · 보유 골드 이자 +${interest}G 획득!`;

    if (wasBoss && wave === 15) {
      gameEndModal = {
        victory: true,
        title: '👑 심연 마룡 토벌 완료 — 클리어!',
        desc: `축하합니다! 15웨이브 최종 보스를 격파했습니다. [무한 승천 계속하기]로 16웨이브 이후 한계 돌파에 도전하거나 새 런을 시작할 수 있습니다.`
      };
    } else if (wasJudgment || wasBoss) {
      openCoreDraft(`⚖️ WAVE ${wave} 돌파 보상 — 신규 코어 선택`);
    }

    wave += 1;
    spinsThisWave = 0;
    canNudgeCurrentSpin = false;
    activeMatches = [];
    const bonusNudge = activeCores.includes('nudge_engine') ? 3 : 1;
    nudgeTokens = Math.min(9, nudgeTokens + bonusNudge);
  } else {
    const dmg = Math.max(1, Math.min(3, Math.ceil(survivingEnemies / 4)));
    lives = Math.max(0, lives - dmg);
    slotLogHtml = `💔 방어선 돌파! 라이프 -${dmg} (남은 라이프: ${lives}). 유닛을 흡수·재배치하고 다시 도전하세요!`;
    spinsThisWave = 0;
    gold += 110; // 재정비 지원금
    nudgeTokens = Math.min(9, nudgeTokens + 1);

    if (lives <= 0) {
      gameEndModal = {
        victory: false,
        title: '💀 방어선 함락 — 런 종료',
        desc: `WAVE ${wave}에서 마계 군단에 제단이 함락되었습니다. 코어와 흡수 빌드를 바꿔 다시 도전해 보세요!`
      };
    }
  }

  syncEnginePrep();
  renderAll();
}

function syncEnginePrep(): void {
  engine.syncPrepState(fieldUnits, activeCores, getWaveInfo(wave));
}

function resetRun(): void {
  gold = 350;
  lives = 5;
  wave = 1;
  spinsThisWave = 0;
  nudgeTokens = 2;
  feverGauge = 0;
  lockedCols = [false, false, false];
  activeMatches = [];
  claimedLineIndicesThisSpin.clear();
  canNudgeCurrentSpin = false;
  fieldUnits = [
    createPlayerUnit('shield', 2, 1),
    createPlayerUnit('bow', 0, 2)
  ];
  benchUnits = [];
  activeCores = [];
  promotionTargetUnit = null;
  gameEndModal = null;
  engine.selectedUid = fieldUnits[0].uid;
  slotLogHtml = '새 런이 시작되었습니다! 시작 코어를 선택한 뒤 슬롯 레버를 당겨 군단을 구축하세요.';
  syncEnginePrep();
  openCoreDraft('👑 런 시작 시그니처 코어 선택 (1 / 3)');
  renderAll();
}

// ---------------- UI 렌더링 ----------------

function renderHud(): void {
  const interest = calcWaveInterest();
  const wInfo = getWaveInfo(wave);
  const nextMilestone =
    wInfo.type === 'boss' ? '🐉보스전' : wInfo.type === 'judgment' ? '⚖️심판전' : `다음 심판 W${Math.ceil(wave / 5) * 5}`;

  hudMetrics.innerHTML = `
    <span class="sb-pill gold">🪙 ${gold}G <small style="opacity:0.8;">(이자 +${interest}G)</small></span>
    <span class="sb-pill life">❤️ 라이프 ${lives}</span>
    <span class="sb-pill cap">⭐ 병력 ${fieldUnits.length}/${MAX_FIELD_UNITS}</span>
    <span class="sb-pill nudge">🔧 넛지 ${nudgeTokens}</span>
    <span class="sb-pill wave">🌊 WAVE ${wave} · ${nextMilestone}</span>
  `;
  btnStartWave.disabled = engine.inBattle || isSpinning;
  btnStartWave.textContent = engine.inBattle ? '⚔️ 교전 진행 중...' : `⚔️ WAVE ${wave} 전투 시작`;
}

function renderReelCellsOnly(): void {
  const matchedSet = new Set<string>();
  for (const m of activeMatches) {
    for (const [r, c] of m.cells) {
      matchedSet.add(`${r}_${c}`);
    }
  }

  let html = '';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const sym = SYMBOLS[slotGrid[r][c]];
      const isColSpinning = spinningCols[c];
      const isMatched = !isColSpinning && matchedSet.has(`${r}_${c}`);
      html += `
        <div class="reel-cell ${isColSpinning ? 'spinning' : ''} ${isMatched ? 'matched' : ''}">
          <div class="reel-sym-icon">${sym.icon}</div>
          <div class="reel-sym-label">${sym.unitName}</div>
        </div>
      `;
    }
  }
  reelCellsMount.innerHTML = html;

  // 페이라인 레이저 선 SVG
  if (!isSpinning && activeMatches.length > 0) {
    const colX = [50, 150, 250];
    const rowY = [45, 135, 225];
    paylineSvg.innerHTML = activeMatches
      .map((m) => {
        const [r1, c1] = m.cells[0];
        const [r3, c3] = m.cells[2];
        const stroke = m.matchedSymbol === 'crown' ? '#ffe066' : '#ff922b';
        return `<line x1="${colX[c1]}" y1="${rowY[r1]}" x2="${colX[c3]}" y2="${rowY[r3]}" stroke="${stroke}" stroke-width="6" stroke-linecap="round" opacity="0.88" />`;
      })
      .join('');
  } else {
    paylineSvg.innerHTML = '';
  }
}

function renderSlotPanel(): void {
  const cost = getSpinCost();
  spinCostLabel.textContent = `🪙 ${cost}G`;
  feverPctEl.textContent = `${feverGauge}%`;
  feverFillEl.style.width = `${feverGauge}%`;

  reelLocksRow.innerHTML = [0, 1, 2]
    .map(
      (col) => `
      <button class="lock-btn ${lockedCols[col] ? 'locked' : ''}" data-lock-col="${col}" ${
        isSpinning || engine.inBattle ? 'disabled' : ''
      }>
        ${lockedCols[col] ? '🔒 열 고정됨' : `🔓 ${col + 1}열 잠금`}
      </button>
    `
    )
    .join('');

  renderReelCellsOnly();

  const nudgeDisabled = isSpinning || engine.inBattle || !canNudgeCurrentSpin || nudgeTokens <= 0;
  nudgeRow.innerHTML = [0, 1, 2]
    .map(
      (col) => `
      <div class="nudge-pair">
        <button class="nudge-btn" data-nudge-col="${col}" data-nudge-dir="-1" ${nudgeDisabled ? 'disabled' : ''}>▲밀기</button>
        <button class="nudge-btn" data-nudge-col="${col}" data-nudge-dir="1" ${nudgeDisabled ? 'disabled' : ''}>▼밀기</button>
      </div>
    `
    )
    .join('');

  btnSpinMain.disabled = isSpinning || engine.inBattle;
  btnSpinMain.textContent =
    feverGauge >= 100
      ? `🔥 피버 잭팟 레버 당기기! (${cost}G)`
      : `🎰 레버 당기기 (${cost}G · SPACE)`;
  slotResultLog.innerHTML = slotLogHtml;
}

function renderCoresBar(): void {
  if (activeCores.length === 0) {
    coresBar.innerHTML = `<span style="font-size:12px;color:#b5a8cc;">🔮 장착된 코어가 없습니다 (웨이브 시작 및 심판 웨이브 돌파 시 획득)</span>`;
    return;
  }
  coresBar.innerHTML =
    `<span style="font-size:12px;font-weight:800;color:#d0bfff;">🔮 활성 코어:</span>` +
    activeCores
      .map((cid) => {
        const def = CORES.find((c) => c.id === cid);
        if (!def) return '';
        return `<span class="core-chip" title="${def.desc}">${def.icon} ${def.name}</span>`;
      })
      .join('');
}

function renderDpsMeter(): void {
  if (fieldUnits.length === 0) {
    dpsList.innerHTML = `<div style="font-size:11.5px;color:#868e96;">출전 유닛 없음</div>`;
    return;
  }
  const sorted = [...fieldUnits].sort((a, b) => b.totalDamageDealt - a.totalDamageDealt);
  const topDmg = Math.max(1, sorted[0].totalDamageDealt);
  dpsList.innerHTML = sorted
    .map((u) => {
      const pct = Math.round((u.totalDamageDealt / topDmg) * 100);
      return `
        <div class="dps-row">
          <div class="dps-row-top">
            <span>${u.icon} ${u.name} <small>Lv.${u.level}</small></span>
            <b>${u.totalDamageDealt.toLocaleString()}</b>
          </div>
          <div class="dps-bar-bg">
            <div class="dps-bar-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderBenchAndInspector(): void {
  const selectedFieldUnit = fieldUnits.find((u) => u.uid === engine.selectedUid) || null;

  let benchHtml = '';
  for (let i = 0; i < MAX_BENCH_UNITS; i++) {
    const u = benchUnits[i];
    if (!u) {
      benchHtml += `<div class="bench-card empty">빈 슬롯</div>`;
    } else {
      const isSel = u.uid === engine.selectedUid;
      const canDeploy = !engine.inBattle && fieldUnits.length < MAX_FIELD_UNITS;
      const canAbsorb = !engine.inBattle && selectedFieldUnit && selectedFieldUnit.uid !== u.uid;
      benchHtml += `
        <div class="bench-card ${isSel ? 'selected' : ''}" data-select-uid="${u.uid}">
          <div style="display:flex;justify-content:space-between;font-weight:800;">
            <span>${u.icon} ${u.name}</span>
            <span style="color:#ffe066;">Lv.${u.level}</span>
          </div>
          <div class="bench-actions">
            <button class="mini-btn" data-deploy-uid="${u.uid}" ${canDeploy ? '' : 'disabled'}>출전</button>
            <button class="mini-btn absorb" data-absorb-bench="${u.uid}" ${canAbsorb ? '' : 'disabled'} title="선택된 전장 유닛에게 흡수">🧬흡수</button>
          </div>
        </div>
      `;
    }
  }
  benchSlots.innerHTML = benchHtml;

  const inspected =
    fieldUnits.find((u) => u.uid === engine.selectedUid) ||
    benchUnits.find((u) => u.uid === engine.selectedUid) ||
    fieldUnits[0] ||
    null;

  if (!inspected) {
    inspectorBox.innerHTML = `
      <div class="box-header"><span>🔍 유닛 지휘소</span></div>
      <div style="font-size:12px;color:#b5a8cc;">슬롯을 돌려 유닛을 소환하고 클릭하면 스탯·각인·전직 정보가 표시됩니다.</div>
    `;
    return;
  }

  const stats = computeUnitCombatStats(inspected, activeCores);
  const imprintBadges = (['shield', 'sword', 'bow', 'hat', 'horse'] as const)
    .filter((k) => inspected.imprints[k] > 0)
    .map((k) => `<span class="imprint-pill">${SYMBOLS[k].icon} ${SYMBOLS[k].unitName} 각인 +${inspected.imprints[k]}</span>`)
    .join('');

  const isOnField = fieldUnits.some((u) => u.uid === inspected.uid);
  const sellGold = 40 * inspected.level;

  inspectorBox.innerHTML = `
    <div class="box-header">
      <span>${inspected.icon} ${inspected.name} <strong style="color:#ffe066;">Lv.${inspected.level}</strong> <small style="color:#b5a8cc;">(EXP ${inspected.exp}/${inspected.expToNext})</small></span>
      <span style="font-size:11px;color:#99e9f2;">${isOnField ? (inspected.gridCol >= 2 ? '전열 배치' : '후열 배치') : '대기석'}</span>
    </div>
    <div class="inspector-stats">
      <span class="stat-tag">❤️ 체력 ${stats.maxHp}</span>
      <span class="stat-tag">⚔️ 공격력 ${stats.atk}</span>
      <span class="stat-tag">⚡ 공속 ${stats.atkSpeed}/s</span>
      <span class="stat-tag">🎯 치명타 ${Math.round(stats.critChance * 100)}%</span>
      ${stats.shieldStart > 0 ? `<span class="stat-tag">🛡️ 시작보호막 ${stats.shieldStart}</span>` : ''}
      ${stats.chainChance > 0 ? `<span class="stat-tag">🌩️ 연쇄번개 ${Math.round(stats.chainChance * 100)}%</span>` : ''}
    </div>
    <div class="imprint-tags">
      ${imprintBadges || `<span style="font-size:11px;color:#868e96;">보유 각인 없음 — 다른 유닛을 이 유닛 위에 드래그(또는 대기석 [🧬흡수])하면 영구 각인이 추가됩니다!</span>`}
    </div>
    <div style="display:flex;gap:7px;flex-wrap:wrap;">
      ${
        inspected.pendingPromotion
          ? `<button class="sb-btn" style="background:#e67700;border-color:#ffe066;" data-open-promo="${inspected.uid}">🌟 상위 직업 전직 선택!</button>`
          : ''
      }
      ${
        isOnField && !engine.inBattle && benchUnits.length < MAX_BENCH_UNITS
          ? `<button class="sb-btn" data-to-bench="${inspected.uid}">🎒 대기석 이동</button>`
          : ''
      }
      ${
        !engine.inBattle && (fieldUnits.length + benchUnits.length > 1)
          ? `<button class="sb-btn" data-sell-uid="${inspected.uid}">🪙 판매 (+${sellGold}G)</button>`
          : ''
      }
    </div>
  `;
}

function renderModal(): void {
  if (gameEndModal) {
    modalMount.innerHTML = `
      <div class="sb-modal-backdrop">
        <div class="sb-modal" style="max-width:520px;text-align:center;">
          <h2>${gameEndModal.title}</h2>
          <p>${gameEndModal.desc}</p>
          <div style="display:flex;gap:10px;justify-content:center;">
            ${
              gameEndModal.victory
                ? `<button class="sb-btn start-battle" id="btn-continue-endless">🔥 무한 승천 계속하기 (WAVE ${wave})</button>`
                : ''
            }
            <button class="sb-btn" id="btn-modal-restart">🔄 새 런 시작하기</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (promotionTargetUnit && promotionTargetUnit.archetype !== 'royal') {
    const choices = PROMOTIONS[promotionTargetUnit.archetype];
    modalMount.innerHTML = `
      <div class="sb-modal-backdrop">
        <div class="sb-modal">
          <h2>🌟 Lv.${promotionTargetUnit.level} 클래스 각성 — 상위 전직 선택</h2>
          <p><b>${promotionTargetUnit.icon} ${promotionTargetUnit.name}</b>의 운명을 결정하세요. 현재 군단에 부족한 역할(광역/단일/치유/탱킹)을 보완하는 것이 핵심입니다.</p>
          <div class="choice-grid">
            ${choices
              .map(
                (c, idx) => `
                <div class="choice-card" data-pick-promo="${idx}">
                  <div class="choice-icon">${c.icon}</div>
                  <div class="choice-title">${c.name}</div>
                  <div class="choice-tag">${c.roleTag}</div>
                  <div class="choice-desc">${c.desc}</div>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (coreDraftOptions) {
    modalMount.innerHTML = `
      <div class="sb-modal-backdrop">
        <div class="sb-modal">
          <h2>${coreDraftTitle}</h2>
          <p>슬롯 확률, 복리 이자, 흡수 효율, 전투 규칙을 뒤바꾸는 핵심 유물입니다.</p>
          <div class="choice-grid">
            ${coreDraftOptions
              .map(
                (c) => `
                <div class="choice-card" data-pick-core="${c.id}">
                  <div class="choice-icon">${c.icon}</div>
                  <div class="choice-title">${c.name}</div>
                  <div class="choice-tag">${c.tier.toUpperCase()} CORE</div>
                  <div class="choice-desc">${c.desc}</div>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    return;
  }

  modalMount.innerHTML = '';
}

function renderAll(): void {
  renderHud();
  renderSlotPanel();
  renderCoresBar();
  renderDpsMeter();
  renderBenchAndInspector();
  renderModal();
}

// ---------------- 이벤트 바인딩 ----------------

btnSpinMain.addEventListener('click', () => triggerSpin());
leverTrack.addEventListener('click', () => triggerSpin());
btnStartWave.addEventListener('click', () => startCombatPhase());

btnSfx.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  btnSfx.textContent = sound.enabled ? '🔊 사운드' : '🔇 음소거';
});

btnReset.addEventListener('click', () => {
  if (!engine.inBattle) resetRun();
});

document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const spd = Number(btn.dataset.speed) as 1 | 2 | 4;
    engine.speedMult = spd;
    document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => {
      b.classList.toggle('speed-active', b === btn);
    });
  });
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !coreDraftOptions && !promotionTargetUnit && !gameEndModal) {
    e.preventDefault();
    triggerSpin();
  }
});

// 위임 클릭 핸들러 (잠금 / 넛지 / 대기석 / 인스펙터 / 모달)
root.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;

  const lockBtn = target.closest<HTMLButtonElement>('[data-lock-col]');
  if (lockBtn) {
    const c = Number(lockBtn.dataset.lockCol);
    lockedCols[c] = !lockedCols[c];
    renderSlotPanel();
    return;
  }

  const nudgeBtn = target.closest<HTMLButtonElement>('[data-nudge-col]');
  if (nudgeBtn) {
    const col = Number(nudgeBtn.dataset.nudgeCol);
    const dir = Number(nudgeBtn.dataset.nudgeDir) as -1 | 1;
    nudgeColumn(col, dir);
    return;
  }

  const deployBtn = target.closest<HTMLButtonElement>('[data-deploy-uid]');
  if (deployBtn) {
    e.stopPropagation();
    const uid = deployBtn.dataset.deployUid!;
    const idx = benchUnits.findIndex((u) => u.uid === uid);
    if (idx >= 0 && fieldUnits.length < MAX_FIELD_UNITS && !engine.inBattle) {
      const unit = benchUnits.splice(idx, 1)[0];
      const spot = findEmptyFieldSpot(BASE_UNITS[unit.archetype].preferFront) || { col: 2, row: 0 };
      unit.gridCol = spot.col;
      unit.gridRow = spot.row;
      fieldUnits.push(unit);
      engine.selectedUid = unit.uid;
      syncEnginePrep();
      renderAll();
    }
    return;
  }

  const absorbBenchBtn = target.closest<HTMLButtonElement>('[data-absorb-bench]');
  if (absorbBenchBtn) {
    e.stopPropagation();
    const uid = absorbBenchBtn.dataset.absorbBench!;
    const donor = benchUnits.find((u) => u.uid === uid);
    const recipient = fieldUnits.find((u) => u.uid === engine.selectedUid);
    if (donor && recipient && !engine.inBattle) {
      absorbUnitInto(donor, recipient, true);
    }
    return;
  }

  const benchCard = target.closest<HTMLDivElement>('[data-select-uid]');
  if (benchCard) {
    engine.selectedUid = benchCard.dataset.selectUid!;
    renderBenchAndInspector();
    return;
  }

  const openPromoBtn = target.closest<HTMLButtonElement>('[data-open-promo]');
  if (openPromoBtn) {
    const u =
      fieldUnits.find((item) => item.uid === openPromoBtn.dataset.openPromo) ||
      benchUnits.find((item) => item.uid === openPromoBtn.dataset.openPromo);
    if (u) {
      promotionTargetUnit = u;
      renderModal();
    }
    return;
  }

  const toBenchBtn = target.closest<HTMLButtonElement>('[data-to-bench]');
  if (toBenchBtn) {
    const idx = fieldUnits.findIndex((u) => u.uid === toBenchBtn.dataset.toBench);
    if (idx >= 0 && benchUnits.length < MAX_BENCH_UNITS && !engine.inBattle) {
      const u = fieldUnits.splice(idx, 1)[0];
      benchUnits.push(u);
      syncEnginePrep();
      renderAll();
    }
    return;
  }

  const sellBtn = target.closest<HTMLButtonElement>('[data-sell-uid]');
  if (sellBtn && !engine.inBattle) {
    const uid = sellBtn.dataset.sellUid!;
    const targetU = fieldUnits.find((u) => u.uid === uid) || benchUnits.find((u) => u.uid === uid);
    if (targetU && fieldUnits.length + benchUnits.length > 1) {
      gold += 40 * targetU.level;
      fieldUnits = fieldUnits.filter((u) => u.uid !== uid);
      benchUnits = benchUnits.filter((u) => u.uid !== uid);
      engine.selectedUid = fieldUnits[0]?.uid || benchUnits[0]?.uid || null;
      syncEnginePrep();
      renderAll();
    }
    return;
  }

  const pickCoreCard = target.closest<HTMLDivElement>('[data-pick-core]');
  if (pickCoreCard && coreDraftOptions) {
    const cid = pickCoreCard.dataset.pickCore!;
    activeCores.push(cid);
    if (cid === 'nudge_engine') {
      nudgeTokens += 2;
    }
    coreDraftOptions = null;
    syncEnginePrep();
    renderAll();
    return;
  }

  const pickPromoCard = target.closest<HTMLDivElement>('[data-pick-promo]');
  if (pickPromoCard && promotionTargetUnit && promotionTargetUnit.archetype !== 'royal') {
    const idx = Number(pickPromoCard.dataset.pickPromo);
    const choice = PROMOTIONS[promotionTargetUnit.archetype][idx];
    if (choice) {
      applyPromotion(promotionTargetUnit, choice);
    }
    return;
  }

  if (target.id === 'btn-continue-endless') {
    gameEndModal = null;
    openCoreDraft('🔥 무한 승천 진입 보너스 — 코어 선택');
    renderAll();
    return;
  }

  if (target.id === 'btn-modal-restart') {
    resetRun();
  }
});

// 캔버스 드래그 앤 드롭 (배치 이동 & 유닛 흡수!)
canvas.addEventListener('mousedown', (e) => {
  if (engine.inBattle) return;
  const pt = engine.canvasEventToLogical(e);
  const cell = engine.pixelToGrid(pt.x, pt.y);
  if (!cell) return;
  const unit = fieldUnits.find((u) => u.gridCol === cell.col && u.gridRow === cell.row);
  if (unit) {
    engine.selectedUid = unit.uid;
    engine.dragSourceUid = unit.uid;
    engine.dragPointer = pt;
    renderBenchAndInspector();
  }
});

window.addEventListener('mousemove', (e) => {
  if (!engine.dragSourceUid || engine.inBattle) return;
  engine.dragPointer = engine.canvasEventToLogical(e);
});

window.addEventListener('mouseup', (e) => {
  if (!engine.dragSourceUid) return;
  const srcUid = engine.dragSourceUid;
  engine.dragSourceUid = null;
  engine.dragPointer = null;

  if (engine.inBattle) return;
  const srcUnit = fieldUnits.find((u) => u.uid === srcUid);
  if (!srcUnit) return;

  const pt = engine.canvasEventToLogical(e);
  const cell = engine.pixelToGrid(pt.x, pt.y);
  if (!cell) return;

  const occupant = fieldUnits.find((u) => u.gridCol === cell.col && u.gridRow === cell.row);
  if (!occupant) {
    // 빈 칸으로 전열/후열 위치 이동
    srcUnit.gridCol = cell.col;
    srcUnit.gridRow = cell.row;
    syncEnginePrep();
    renderBenchAndInspector();
  } else if (occupant.uid !== srcUnit.uid) {
    // 다른 유닛 위에 드롭 -> 즉시 흡수 & 각인 계승!
    absorbUnitInto(srcUnit, occupant, true);
  }
});

// unused import 방지용 참조 유지
void SYMBOL_ORDER;

// 초기화 및 루프 가동
engine.startLoop();
resetRun();
