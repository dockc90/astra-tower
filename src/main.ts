import './styles.css';
import { SoundEngine } from './audio/soundEngine';
import {
  computePartyStats,
  CORE_RELICS,
  formatStageCode,
  getApprovedSharedIconPath,
  getApprovedWeaponIconPath,
  getArmorStats,
  getEnhanceRule,
  getFloorTheme,
  getNextVisualTier,
  getRingStats,
  getRuneActionCost,
  getVisualTier,
  getWeaponBaseStats,
  HERO_CLASS_ORDER,
  HERO_CLASSES,
  PARTY_UNLOCK_COSTS,
  RUNE_ORDER,
  RUNES
} from './data/gameConfig';
import {
  buildClassAvatarPath,
  getClassAvatarImage,
  getLoadedSkinsForClass,
  preloadAllAssets
} from './engine/assetLoader';
import { CombatSnapshot, GameEngine } from './engine/combatEngine';
import {
  attemptEnhanceTarget,
  changePartySlotClass,
  changePartySlotSkin,
  getCostWithAutoStone,
  getEffectiveEnhanceRate,
  loadSave,
  persistSave,
  pickRelicChoice,
  resetSave,
  socketOrUpgradeRune,
  triggerFloorBossRelicDraftIfEligible,
  unlockCompanionSlot
} from './state/saveManager';
import {
  EquipTarget,
  HeroClassId,
  HeroSkinIndex,
  PartySlotIndex,
  RuneElementId
} from './types';

type LeftTab = 'forge' | 'party' | 'floors';

let save = loadSave();
const sound = new SoundEngine();
sound.enabled = save.soundOn;
sound.bgmEnabled = save.bgmOn;
sound.initExternalBgm();

let activeTab: LeftTab = 'forge';
let selectedSlot: PartySlotIndex = 0;
let toastTimer: number | null = null;
const isMobilePortraitInit =
  window.matchMedia('(max-width: 960px) and (orientation: portrait)').matches ||
  window.matchMedia('(max-width: 1023px) and (max-height: 540px)').matches;
let mobileShowcaseCollapsed = isMobilePortraitInit;
const isTouchDevice =
  'ontouchstart' in window || navigator.maxTouchPoints > 0;

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="at-shell">
    <header class="at-topbar">
      <div class="at-brand">
        <span style="font-size:21px;">🏰</span>
        <span class="at-brand-title">아스트라 타워 (ASTRA TOWER)</span>
        <span class="at-brand-sub">3인 파티 · 씰 보석 제련</span>
      </div>

      <div class="at-hud-pills">
        <span class="at-pill power" id="hud-power">⚔️ 전투력 0</span>
        <span class="at-pill dodge" id="hud-dodge">⚡ 회피 0%</span>
        <span class="at-pill gold" id="hud-gold">💰 0G</span>
        <span class="at-pill stone" id="hud-stone">💎 0</span>
        <span class="at-pill stage" id="hud-stage">1층-01</span>
      </div>

      <div class="at-controls">
        <button class="at-btn" data-speed="1">1x</button>
        <button class="at-btn" data-speed="2">2x</button>
        <button class="at-btn" data-speed="4">⚡4x</button>
        <button class="at-btn" id="btn-bgm" title="배경음악">🎵</button>
        <button class="at-btn" id="btn-sfx" title="효과음">🔊</button>
      </div>
    </header>

    <main class="at-main-grid">
      <!-- 좌측: 3인 제련 쇼케이스 + 초심플 3탭 조작부 -->
      <section class="left-cabinet">
        <div class="showcase-box ${mobileShowcaseCollapsed ? 'mobile-collapsed' : ''}" id="showcase-box">
          <div class="showcase-head">
            <span class="showcase-title">✨ 스쿼드 제련</span>
            <div style="display:flex;align-items:center;gap:4px;">
              <div class="preview-chips" id="preview-chips"></div>
              <button class="showcase-toggle-btn" id="btn-toggle-showcase">
                ${mobileShowcaseCollapsed ? '펼치기 ▼' : '접기 ▲'}
              </button>
            </div>
          </div>
          <canvas id="showcase-canvas"></canvas>
          <div class="synergy-strip" id="synergy-strip"></div>
        </div>

        <nav class="left-tabs">
          <button class="tab-btn active" data-tab="forge">🔨 강화·보석</button>
          <button class="tab-btn" data-tab="party">👥 파티 3인</button>
          <button class="tab-btn" data-tab="floors">🏰 층 선택</button>
        </nav>

        <div class="tab-panel" id="left-tab-mount"></div>
      </section>

      <!-- 우측: 다크 석판 탑뷰 아레나 + 실시간 3인 기여도 + 단일 각성 버튼 -->
      <section class="right-arena-col">
        <div class="arena-top-bar">
          <div class="arena-progress-row">
            <div class="stage-nodes" id="stage-nodes"></div>
            <div style="display:flex;gap:6px;align-items:center;">
              <button class="at-btn" id="btn-auto-advance">⏭️ 자동 등반: ON</button>
            </div>
          </div>
          <div class="boss-hp-strip" id="boss-hp-strip" style="display:none;">
            <div class="boss-hp-head">
              <span style="color:#ff8787;" id="boss-name-txt">보스</span>
              <span style="color:#ffe066;" id="boss-hp-txt">0 / 0</span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" id="boss-hp-fill" style="width:100%"></div>
            </div>
          </div>
        </div>

        <div class="arena-stage-grid">
          <div class="arena-canvas-frame">
            <canvas id="arena-canvas"></canvas>
          </div>

          <aside class="meter-panel">
            <div class="meter-title">
              <span>📊 파티 실시간 기여도</span>
              <span style="font-size:10.5px;color:#b5a8cc;">딜·치유</span>
            </div>
            <div id="party-meter-list" style="display:flex;flex-direction:column;gap:8px;"></div>
            <div class="relics-mini-box" id="relics-mini-box"></div>
          </aside>
        </div>

        <div class="command-dock">
          <div class="dock-info">
            <div class="dock-loot" id="dock-loot">이번 토벌 획득: 💰 +0G · 💎 +0</div>
            <div class="dock-hint">3인 파티가 자동으로 전투합니다 · 보스 장판 예고 시 [SPACE] 각성·회피!</div>
          </div>
          <button class="awaken-btn" id="btn-awaken">⚡ 파티 각성 · 긴급회피 (SPACE)</button>
        </div>
      </section>
    </main>

    <div id="relic-modal-mount"></div>
    <div class="toast-msg" id="toast-box" style="display:none;"></div>
  </div>
`;

const hudPower = document.querySelector<HTMLElement>('#hud-power')!;
const hudDodge = document.querySelector<HTMLElement>('#hud-dodge')!;
const hudGold = document.querySelector<HTMLElement>('#hud-gold')!;
const hudStone = document.querySelector<HTMLElement>('#hud-stone')!;
const hudStage = document.querySelector<HTMLElement>('#hud-stage')!;
const btnBgm = document.querySelector<HTMLButtonElement>('#btn-bgm')!;
const btnSfx = document.querySelector<HTMLButtonElement>('#btn-sfx')!;

const showcaseBoxEl = document.querySelector<HTMLDivElement>('#showcase-box')!;
const btnToggleShowcase = document.querySelector<HTMLButtonElement>('#btn-toggle-showcase')!;
const previewChipsEl = document.querySelector<HTMLDivElement>('#preview-chips')!;
const synergyStripEl = document.querySelector<HTMLDivElement>('#synergy-strip')!;
const leftTabMount = document.querySelector<HTMLDivElement>('#left-tab-mount')!;
const showcaseCanvas = document.querySelector<HTMLCanvasElement>('#showcase-canvas')!;
const arenaCanvas = document.querySelector<HTMLCanvasElement>('#arena-canvas')!;

const stageNodesEl = document.querySelector<HTMLDivElement>('#stage-nodes')!;
const btnAutoAdvance = document.querySelector<HTMLButtonElement>('#btn-auto-advance')!;
const bossHpStrip = document.querySelector<HTMLDivElement>('#boss-hp-strip')!;
const bossNameTxt = document.querySelector<HTMLElement>('#boss-name-txt')!;
const bossHpTxt = document.querySelector<HTMLElement>('#boss-hp-txt')!;
const bossHpFill = document.querySelector<HTMLDivElement>('#boss-hp-fill')!;

const partyMeterList = document.querySelector<HTMLDivElement>('#party-meter-list')!;
const relicsMiniBox = document.querySelector<HTMLDivElement>('#relics-mini-box')!;
const dockLoot = document.querySelector<HTMLElement>('#dock-loot')!;
const btnAwaken = document.querySelector<HTMLButtonElement>('#btn-awaken')!;
const relicModalMount = document.querySelector<HTMLDivElement>('#relic-modal-mount')!;
const toastBox = document.querySelector<HTMLDivElement>('#toast-box')!;

function showToast(msg: string): void {
  toastBox.textContent = msg;
  toastBox.style.display = 'block';
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastBox.style.display = 'none';
  }, 2100);
}

const engine = new GameEngine({
  arenaCanvas,
  showcaseCanvas,
  sound,
  getSave: () => save,
  onReward: (goldGain, stoneGain) => {
    save.gold += goldGain;
    save.stones += stoneGain;
    persistSave(save);
    refreshTopHud();
    syncForgeAffordabilityStates();
  },
  onStageClear: (floor, stage, clearedFloorBoss) => {
    if (clearedFloorBoss) {
      if (floor >= save.highestFloor) {
        save.highestFloor = floor + 1;
        save.highestStage = 1;
      }
      const drafted = triggerFloorBossRelicDraftIfEligible(save, floor);
      if (drafted) {
        renderRelicModal();
      }
    } else if (floor === save.highestFloor && stage + 1 > save.highestStage) {
      save.highestStage = Math.min(5, stage + 1);
    }
    persistSave(save);
    if (activeTab === 'floors') renderLeftPanel();
  }
});

window.addEventListener('resize', () => engine.resize());

window.addEventListener(
  'pointerdown',
  () => {
    sound.syncBgmState();
  },
  { once: true }
);

window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Space') {
    ev.preventDefault();
    engine.triggerPartyAwakenDodge();
  }
});

// 상단 배속 & 사운드 이벤트
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const spd = Number(btn.dataset.speed) as 1 | 2 | 4;
    save.battleSpeed = spd;
    persistSave(save);
    refreshTopHud();
  });
});

btnBgm.addEventListener('click', () => {
  save.bgmOn = !save.bgmOn;
  sound.bgmEnabled = save.bgmOn;
  sound.syncBgmState();
  persistSave(save);
  refreshTopHud();
});

btnSfx.addEventListener('click', () => {
  save.soundOn = !save.soundOn;
  sound.enabled = save.soundOn;
  persistSave(save);
  refreshTopHud();
});

btnAutoAdvance.addEventListener('click', () => {
  save.autoAdvance = !save.autoAdvance;
  persistSave(save);
  refreshTopHud();
});

btnAwaken.addEventListener('click', () => {
  engine.triggerPartyAwakenDodge();
});

btnToggleShowcase.addEventListener('click', () => {
  mobileShowcaseCollapsed = !mobileShowcaseCollapsed;
  showcaseBoxEl.classList.toggle('mobile-collapsed', mobileShowcaseCollapsed);
  btnToggleShowcase.textContent = mobileShowcaseCollapsed ? '펼치기 ▼' : '접기 ▲';
  if (!mobileShowcaseCollapsed) {
    window.setTimeout(() => engine.resize(), 30);
  }
});

// 좌측 3탭 전환
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab as LeftTab;
    document
      .querySelectorAll<HTMLButtonElement>('[data-tab]')
      .forEach((b) => b.classList.toggle('active', b.dataset.tab === activeTab));
    renderLeftPanel();
  });
});

function refreshTopHud(): void {
  const snap = engine.getSnapshot();
  const summary = computePartyStats(
    save,
    snap.awakenTimer > 0,
    snap.sanctuaryTimer > 0
  );

  hudPower.textContent = `⚔️ 전투력 ${summary.totalCombatPower.toLocaleString()}`;
  hudDodge.textContent = `⚡ 회피 ${summary.sharedDodgeChance}%`;
  hudGold.textContent = `💰 ${save.gold.toLocaleString()}G`;
  hudStone.textContent = `💎 ${save.stones.toLocaleString()}`;
  hudStage.textContent = snap.stageCode;

  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.speed) === save.battleSpeed);
  });

  btnBgm.style.opacity = save.bgmOn ? '1' : '0.45';
  btnSfx.textContent = save.soundOn ? '🔊' : '🔇';
  btnAutoAdvance.textContent = save.autoAdvance ? '⏭️ 자동 등반: ON' : '🔁 구간 반복: ON';
  btnAutoAdvance.classList.toggle('active', save.autoAdvance);
}

function renderShowcaseControls(): void {
  const chips = [
    { label: '실제', val: 'real' },
    { label: '+4', val: '2' },
    { label: '+7', val: '3' },
    { label: '+10', val: '4' },
    { label: '+13', val: '5' },
    { label: '+16', val: '6' }
  ];

  previewChipsEl.innerHTML = chips
    .map((c) => {
      const isAct =
        (c.val === 'real' && engine.previewTier === null) ||
        (c.val !== 'real' && engine.previewTier === Number(c.val));
      return `<button class="p-chip ${isAct ? 'active' : ''}" data-pchip="${c.val}">${c.label}</button>`;
    })
    .join('');

  previewChipsEl.querySelectorAll<HTMLButtonElement>('[data-pchip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.pchip!;
      engine.setPreviewTier(v === 'real' ? null : Number(v));
      renderShowcaseControls();
    });
  });

  const summary = computePartyStats(save);
  if (summary.synergies.length > 0) {
    synergyStripEl.innerHTML = summary.synergies
      .map(
        (s) =>
          `<span class="synergy-badge" style="border-color:${s.color}77;color:${s.color};">${s.icon} ${s.name}</span>`
      )
      .join('');
  } else {
    synergyStripEl.innerHTML = `<span>💡 파티 무기에 보석 조합 시 자동 공명 발동 (❄️+⚡초전도 · ❄️+🔥융해 · 🌿+✨성역)</span>`;
  }
}

function formatCostLabel(goldCost: number, stoneCost: number): string {
  const budget = getCostWithAutoStone(save, goldCost, stoneCost);
  if (budget.missingStones > 0) {
    return `💰 ${budget.totalGoldRequired.toLocaleString()}G (💎자동포함)`;
  }
  return `💰 ${goldCost.toLocaleString()}G · 💎 ${stoneCost}`;
}

function renderLeftPanel(): void {
  renderShowcaseControls();

  if (activeTab === 'forge') {
    renderForgeTab();
  } else if (activeTab === 'party') {
    renderPartyTab();
  } else {
    renderFloorsTab();
  }
}

function renderForgeTab(): void {
  const subtabsHtml = save.party
    .map((slot, idx) => {
      const cls = HERO_CLASSES[slot.classId];
      const rune = slot.weapon.runeId ? RUNES[slot.weapon.runeId] : null;
      const title = idx === 0 ? '1번 본인' : `${idx + 1}번 동료`;
      if (!slot.unlocked) {
        return `
          <button class="slot-subbtn locked ${selectedSlot === idx ? 'active' : ''}" data-sel-slot="${idx}">
            <span>🔒 ${title}</span>
            <span style="color:#ffd43b;">+${PARTY_UNLOCK_COSTS[idx]}G 영입</span>
          </button>
        `;
      }
      const hasAvatar = getClassAvatarImage(slot.classId, slot.skinIndex) !== null;
      const thumbHtml = hasAvatar
        ? `<img class="mini-avatar-thumb" src="${buildClassAvatarPath(slot.classId, slot.skinIndex)}" alt="" />`
        : cls.icon;
      return `
        <button class="slot-subbtn ${selectedSlot === idx ? 'active' : ''}" data-sel-slot="${idx}">
          <span style="display:inline-flex;align-items:center;gap:4px;">${thumbHtml} ${title} (${cls.shortName})</span>
          <span style="color:#ffe066;">${rune ? rune.icon : '⚔️'} +${slot.weapon.level}</span>
        </button>
      `;
    })
    .join('');

  const curSlot = save.party[selectedSlot];
  const cls = HERO_CLASSES[curSlot.classId];
  let weaponCardHtml = '';

  if (!curSlot.unlocked) {
    const unlockCost = PARTY_UNLOCK_COSTS[selectedSlot];
    weaponCardHtml = `
      <div class="forge-card" style="align-items:center;text-align:center;padding:18px 12px;">
        <div style="font-size:28px;">👥</div>
        <div class="forge-name">${selectedSlot + 1}번 동료 슬롯 미영입</div>
        <div class="forge-sub">동료를 영입하면 3인 협동 전투와 보석 원소 연쇄 콤보가 활성화됩니다.</div>
        <button class="unlock-btn" style="width:100%;margin-top:6px;" data-unlock-slot="${selectedSlot}">
          💰 ${unlockCost.toLocaleString()}G로 즉시 동료 영입
        </button>
      </div>
    `;
  } else {
    const wTarget = `weapon_${selectedSlot}` as EquipTarget;
    const wItem = curSlot.weapon;
    const wTier = getVisualTier(wItem.level);
    const wNextTier = getNextVisualTier(wItem.level);
    const wRule = getEnhanceRule(wItem.level);
    const wRate = getEffectiveEnhanceRate(save, wTarget);
    const wBudget = getCostWithAutoStone(save, wRule.goldCost, wRule.stoneCost);
    const curWStat = getWeaponBaseStats(wItem.level);
    const nxtWStat = getWeaponBaseStats(wItem.level + 1);

    const activeRune = wItem.runeId && wItem.runeLevel > 0 ? RUNES[wItem.runeId] : null;
    const runeButtonsHtml = RUNE_ORDER.map((rid) => {
      const rm = RUNES[rid];
      const isEq = wItem.runeId === rid && wItem.runeLevel > 0;
      const act = getRuneActionCost(wItem.runeId, wItem.runeLevel, rid);
      const actionTag =
        act.mode === 'max'
          ? 'MAX'
          : act.mode === 'upgrade'
            ? `Lv.${wItem.runeLevel + 1} 세공`
            : act.mode === 'swap'
              ? '교체'
              : '장착';
      return `
        <button
          class="rune-btn ${isEq ? 'equipped' : ''}"
          style="${isEq ? `border-color:${rm.color};background:${rm.glowBg};` : ''}"
          data-rune-click="${rid}"
        >
          <span style="font-size:17px;">${rm.icon}</span>
          <span style="color:${rm.color};">${rm.shortName}</span>
          <span style="font-size:9.5px;color:#d0c4e8;">${isEq ? `Lv.${wItem.runeLevel} (${actionTag})` : actionTag}</span>
        </button>
      `;
    }).join('');

    const runeDescHtml = activeRune
      ? `${activeRune.icon} <b>${activeRune.name} Lv.${wItem.runeLevel}</b>: ${
          activeRune.effectSummary[Math.max(0, wItem.runeLevel - 1)]
        }${
          wItem.runeLevel < 3
            ? `<br><span style="color:#b5a8cc;">같은 보석 클릭 시 Lv.${wItem.runeLevel + 1} 세공 (${formatCostLabel(
                getRuneActionCost(wItem.runeId, wItem.runeLevel, activeRune.id).goldCost,
                getRuneActionCost(wItem.runeId, wItem.runeLevel, activeRune.id).stoneCost
              )})</span>`
            : ''
        }`
      : `보석 미장착 · 위 5색 씰 보석을 클릭해 속성 광채와 특수효과를 부여하세요 (${formatCostLabel(260, 2)})`;

    const weaponImgPath = getApprovedWeaponIconPath(curSlot.classId, wItem.level);
    const hasHeroThumb = getClassAvatarImage(curSlot.classId, curSlot.skinIndex) !== null;
    const forgeIconInner = weaponImgPath
      ? `<img src="${weaponImgPath}" alt="" />`
      : hasHeroThumb
        ? `<img src="${buildClassAvatarPath(curSlot.classId, curSlot.skinIndex)}" alt="" />`
        : cls.weaponIcon;

    weaponCardHtml = `
      <div class="forge-card">
        <div class="forge-head">
          <div class="forge-title-wrap">
            <div class="forge-icon" style="border-color:${activeRune ? activeRune.color : wTier.badgeColor};">
              ${forgeIconInner}
            </div>
            <div>
              <div class="forge-name">${cls.weaponName} <span style="color:#ffe066;">+${wItem.level}</span></div>
              <div class="forge-sub">${cls.shortName} 전용 · ${wTier.weaponDesc}</div>
            </div>
          </div>
          <span class="tier-pill" style="background:${wTier.badgeColor}26;color:${wTier.badgeColor};border:1px solid ${wTier.badgeColor}66;">
            ${wTier.name}
          </span>
        </div>

        <div class="stat-preview-box">
          <span>무기 공격력 <b>${curWStat.atk} → ${nxtWStat.atk}</b> · 치명타 <b>+${curWStat.crit}%</b></span>
          <span style="color:#ffd43b;font-weight:800;">✨+2강 대성공 ${wRate.greatSuccessChance}%</span>
        </div>

        <div>
          <div class="pity-row">
            <span>성공률 <b style="color:#ffe066;">${wRate.isCeiling ? '100% 확정!' : `${wRate.totalRate}%`}</b>${
              wNextTier ? ` · +${wNextTier.minLevel} [${wNextTier.name}]` : ''
            }</span>
            <span>천장 ${wItem.pity}%</span>
          </div>
          <div class="pity-bar"><div class="pity-fill" style="width:${wItem.pity}%"></div></div>
        </div>

        <button
          class="enhance-main-btn ${wRate.isCeiling ? 'ceiling' : ''} ${!wBudget.canAfford ? 'lack' : ''}"
          data-enhance-target="${wTarget}"
        >
          <span>🔨 +${wItem.level + 1} 무기 강화</span>
          <span data-cost-label="${wTarget}">${formatCostLabel(wRule.goldCost, wRule.stoneCost)}</span>
        </button>

        <div class="rune-box">
          <div class="rune-box-head">
            <span>💎 씰 보석 인챈트 (클릭 시 장착·세공·속성교체)</span>
            <span style="color:#b5a8cc;font-size:10px;">최대 Lv.3</span>
          </div>
          <div class="rune-grid">${runeButtonsHtml}</div>
          <div class="rune-active-desc">${runeDescHtml}</div>
        </div>
      </div>
    `;
  }

  // 공용 갑옷 & 공용 반지 컴팩트 카드
  const armorLv = save.sharedArmor.level;
  const armorRule = getEnhanceRule(armorLv);
  const armorStat = getArmorStats(armorLv);
  const armorNext = getArmorStats(armorLv + 1);
  const armorBudget = getCostWithAutoStone(save, armorRule.goldCost, armorRule.stoneCost);

  const ringLv = save.sharedRing.level;
  const ringRule = getEnhanceRule(ringLv);
  const ringStat = getRingStats(ringLv);
  const ringNext = getRingStats(ringLv + 1);
  const ringBudget = getCostWithAutoStone(save, ringRule.goldCost, ringRule.stoneCost);

  leftTabMount.innerHTML = `
    <div class="slot-subtabs">${subtabsHtml}</div>
    ${weaponCardHtml}
    <div class="shared-grid">
      <div class="shared-card">
        <div class="shared-title">
          <span style="display:inline-flex;align-items:center;gap:5px;"><img class="mini-avatar-thumb" style="border-radius:5px;" src="${getApprovedSharedIconPath('armor', armorLv)}" alt="" /> 공용 성갑</span>
          <span style="color:#ffe066;">+${armorLv}</span>
        </div>
        <div class="shared-stat">파티 체력 ${armorStat.hp}→${armorNext.hp}<br>방어력 ${armorStat.def}→${armorNext.def}</div>
        <button class="shared-btn ${!armorBudget.canAfford ? 'lack' : ''}" data-enhance-target="armor">
          강화 (${formatCostLabel(armorRule.goldCost, armorRule.stoneCost)})
        </button>
      </div>

      <div class="shared-card">
        <div class="shared-title">
          <span style="display:inline-flex;align-items:center;gap:5px;"><img class="mini-avatar-thumb" style="border-radius:5px;" src="${getApprovedSharedIconPath('ring', ringLv)}" alt="" /> 공용 반지</span>
          <span style="color:#ffe066;">+${ringLv}</span>
        </div>
        <div class="shared-stat">자동회피 +${ringStat.autoDodge}%→+${ringNext.autoDodge}%<br>공속 +${ringStat.speedPct}%→+${ringNext.speedPct}%</div>
        <button class="shared-btn ${!ringBudget.canAfford ? 'lack' : ''}" data-enhance-target="ring">
          강화 (${formatCostLabel(ringRule.goldCost, ringRule.stoneCost)})
        </button>
      </div>
    </div>
  `;

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-sel-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedSlot = Number(btn.dataset.selSlot) as PartySlotIndex;
      engine.selectedForgeSlot = selectedSlot;
      renderLeftPanel();
    });
  });

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-unlock-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.unlockSlot) as PartySlotIndex;
      const res = unlockCompanionSlot(save, idx);
      if (!res.ok) {
        sound.playEnhanceFail();
        showToast(res.reason ?? '영입 실패');
        return;
      }
      sound.playEnhanceSuccess(true);
      engine.syncPartyRosterLive();
      refreshTopHud();
      renderLeftPanel();
      showToast(`👥 ${idx + 1}번 동료가 전장에 합류했습니다!`);
    });
  });

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-enhance-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.enhanceTarget as EquipTarget;
      const res = attemptEnhanceTarget(save, target);
      if (!res.ok) {
        sound.playEnhanceFail();
        showToast(res.reason ?? '재화가 부족합니다.');
        return;
      }

      if (res.succeeded) {
        sound.playEnhanceSuccess(Boolean(res.tierUp || res.greatSuccess));
        const slotIdx = target.startsWith('weapon_')
          ? Number(target.split('_')[1])
          : null;
        engine.syncPartyRosterLive();
        engine.celebrateEnhance(slotIdx, Boolean(res.greatSuccess));
        showToast(
          res.greatSuccess
            ? `✨ 대성공! 단숨에 +${res.newLevel}강 달성!`
            : `🔨 강화 성공! (+${res.newLevel})`
        );
      } else {
        sound.playEnhanceFail();
        showToast('강화 실패 · 장인의 기운(보너스 성공률 & 천장)이 누적되었습니다.');
      }

      refreshTopHud();
      renderLeftPanel();
    });
  });

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-rune-click]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = btn.dataset.runeClick as RuneElementId;
      const res = socketOrUpgradeRune(save, selectedSlot, rid);
      if (!res.ok) {
        sound.playEnhanceFail();
        showToast(res.reason ?? '보석 세공 불가');
        return;
      }
      sound.playEnhanceSuccess(true);
      engine.celebrateEnhance(selectedSlot, false);
      refreshTopHud();
      renderLeftPanel();
      if (res.message) showToast(res.message);
    });
  });
}

function renderPartyTab(): void {
  const cardsHtml = save.party
    .map((slot, idx) => {
      const cls = HERO_CLASSES[slot.classId];
      const title = idx === 0 ? '1번 본인 (파티 리더)' : `${idx + 1}번 동료 슬롯`;
      const rune = slot.weapon.runeId ? RUNES[slot.weapon.runeId] : null;

      if (!slot.unlocked) {
        const cost = PARTY_UNLOCK_COSTS[idx];
        return `
          <div class="party-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-weight:800;font-size:13px;">🔒 ${title}</span>
              <span style="font-size:11px;color:#b5a8cc;">최대 3인 편성</span>
            </div>
            <button class="unlock-btn" data-party-unlock="${idx}">
              💰 ${cost.toLocaleString()}G로 동료 영입하기
            </button>
          </div>
        `;
      }

      const pills = HERO_CLASS_ORDER.map((cid) => {
        const cm = HERO_CLASSES[cid];
        const sel = slot.classId === cid;
        return `
          <button class="cls-pill ${sel ? 'selected' : ''}" data-change-slot="${idx}" data-change-cls="${cid}">
            <span style="font-size:16px;">${cm.icon}</span>
            <span>${cm.shortName}</span>
          </button>
        `;
      }).join('');

      const loadedSkins = getLoadedSkinsForClass(slot.classId);
      const hasAvatar = getClassAvatarImage(slot.classId, slot.skinIndex) !== null;
      const headAvatar = hasAvatar
        ? `<img class="mini-avatar-thumb" style="width:24px;height:24px;" src="${buildClassAvatarPath(slot.classId, slot.skinIndex)}" alt="" />`
        : cls.icon;

      const skinRowHtml =
        loadedSkins.length > 0
          ? `
            <div class="skin-row">
              <span style="font-size:10.5px;color:#d0c4e8;font-weight:700;">외형 선택</span>
              <div class="skin-thumbs">
                ${loadedSkins
                  .map(
                    (sk) => `
                    <button
                      class="skin-thumb-btn ${slot.skinIndex === sk ? 'selected' : ''}"
                      data-skin-slot="${idx}"
                      data-skin-idx="${sk}"
                      title="${cls.shortName} 외형 ${sk}"
                    >
                      <img src="${buildClassAvatarPath(slot.classId, sk)}" alt="" />
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>
          `
          : '';

      return `
        <div class="party-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-weight:800;font-size:13px;color:${cls.color};display:inline-flex;align-items:center;gap:6px;">${headAvatar} ${title} · ${cls.name}</span>
            <span style="font-size:11px;color:#ffe066;">${cls.weaponIcon} +${slot.weapon.level} ${rune ? `${rune.icon}Lv.${slot.weapon.runeLevel}` : ''}</span>
          </div>
          <div style="font-size:11px;color:#b5a8cc;">${cls.roleLabel} — ${cls.desc}</div>
          <div class="class-pills">${pills}</div>
          ${skinRowHtml}
        </div>
      `;
    })
    .join('');

  leftTabMount.innerHTML = `
    <div style="font-size:11px;color:#d0c4e8;padding:2px 4px;">
      직업 변경은 무료이며, 무기의 <b>+강화 수치와 장착 보석이 100% 그대로 계승</b>됩니다.
    </div>
    ${cardsHtml}
  `;

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-party-unlock]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.partyUnlock) as PartySlotIndex;
      const res = unlockCompanionSlot(save, idx);
      if (!res.ok) {
        sound.playEnhanceFail();
        showToast(res.reason ?? '골드가 부족합니다.');
        return;
      }
      sound.playEnhanceSuccess(true);
      engine.syncPartyRosterLive();
      refreshTopHud();
      renderLeftPanel();
      showToast(`👥 ${idx + 1}번 동료 영입 완료!`);
    });
  });

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-change-cls]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.changeSlot) as PartySlotIndex;
      const cid = btn.dataset.changeCls as HeroClassId;
      changePartySlotClass(save, idx, cid);
      selectedSlot = idx;
      engine.selectedForgeSlot = idx;
      engine.syncPartyRosterLive();
      refreshTopHud();
      renderLeftPanel();
      showToast(`${HERO_CLASSES[cid].icon} [${HERO_CLASSES[cid].name}] 전직 완료! (강화·보석 계승됨)`);
    });
  });

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-skin-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.skinSlot) as PartySlotIndex;
      const sk = Number(btn.dataset.skinIdx) as HeroSkinIndex;
      changePartySlotSkin(save, idx, sk);
      renderLeftPanel();
    });
  });
}

function renderFloorsTab(): void {
  const maxFloor = Math.max(5, save.highestFloor + 1);
  const rows: string[] = [];

  for (let f = maxFloor; f >= 1; f--) {
    const theme = getFloorTheme(f);
    const unlocked = f <= save.highestFloor;
    const maxStage = f < save.highestFloor ? 5 : save.highestStage;

    const btns = [1, 2, 3, 4, 5]
      .map((s) => {
        const can = unlocked && s <= maxStage;
        const label = s === 3 ? '💀03' : s === 5 ? '👑05' : `0${s}`;
        return `<button class="stage-jump-btn ${s === 5 ? 'boss' : ''}" data-jump-f="${f}" data-jump-s="${s}" ${!can ? 'disabled' : ''}>${label}</button>`;
      })
      .join('');

    rows.push(`
      <div class="floor-row" style="${!unlocked ? 'opacity:0.45;' : ''}">
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;">
          <span style="color:${theme.ambientColor};">${theme.name}</span>
          <span style="font-size:10.5px;color:#b5a8cc;">권장 전투력 ${theme.recommendedPower.toLocaleString()}</span>
        </div>
        <div class="stage-jump-row">${btns}</div>
      </div>
    `);
  }

  leftTabMount.innerHTML = `
    <div class="floor-list">${rows.join('')}</div>
    <button class="at-btn" id="btn-reset-all" style="color:#ffa8a8;border-color:rgba(255,107,107,0.35);margin-top:4px;">
      ⚙️ 저장 데이터 초기화
    </button>
  `;

  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-jump-f]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = Number(btn.dataset.jumpF);
      const s = Number(btn.dataset.jumpS);
      save.selectedFloor = f;
      persistSave(save);
      engine.enterStage(f, s);
      refreshTopHud();
      showToast(`🏰 ${formatStageCode(f, s)} 구간으로 이동했습니다.`);
    });
  });

  leftTabMount.querySelector<HTMLButtonElement>('#btn-reset-all')!.addEventListener('click', () => {
    if (!window.confirm('모든 성장 데이터를 초기화하고 1층부터 새로 시작할까요?')) return;
    save = resetSave();
    selectedSlot = 0;
    engine.selectedForgeSlot = 0;
    engine.enterStage(1, 1);
    refreshTopHud();
    renderLeftPanel();
    renderRelicModal();
    showToast('데이터가 초기화되었습니다.');
  });
}

function syncForgeAffordabilityStates(): void {
  if (activeTab !== 'forge') return;
  leftTabMount.querySelectorAll<HTMLButtonElement>('[data-enhance-target]').forEach((btn) => {
    const target = btn.dataset.enhanceTarget as EquipTarget;
    const lv =
      target === 'armor'
        ? save.sharedArmor.level
        : target === 'ring'
          ? save.sharedRing.level
          : save.party[Number(target.split('_')[1])].weapon.level;
    const rule = getEnhanceRule(lv);
    const budget = getCostWithAutoStone(save, rule.goldCost, rule.stoneCost);
    btn.classList.toggle('lack', !budget.canAfford);

    const costSpan = btn.querySelector<HTMLElement>(`[data-cost-label="${target}"]`);
    if (costSpan) {
      costSpan.textContent = formatCostLabel(rule.goldCost, rule.stoneCost);
    }
  });
}

function renderRelicModal(): void {
  if (!save.pendingRelicChoices || save.pendingRelicChoices.length === 0) {
    relicModalMount.innerHTML = '';
    return;
  }

  const cards = save.pendingRelicChoices
    .map((rid) => CORE_RELICS.find((r) => r.id === rid))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map(
      (r) => `
      <button class="relic-draft-card" data-pick-relic="${r.id}">
        <span style="font-size:34px;">${r.icon}</span>
        <span style="font-size:15px;font-weight:900;color:${r.color};">${r.name}</span>
        <span style="font-size:12px;color:#e9d8fd;line-height:1.45;">${r.desc}</span>
      </button>
    `
    )
    .join('');

  relicModalMount.innerHTML = `
    <div class="modal-backdrop">
      <div class="relic-modal">
        <div class="relic-modal-title">👑 층보스 최초 토벌 보상 — 전술 코어 유물 선택</div>
        <div class="relic-modal-sub">원하는 영구 강화 유물 카드 1장을 클릭하세요</div>
        <div class="relic-cards-grid">${cards}</div>
      </div>
    </div>
  `;

  relicModalMount.querySelectorAll<HTMLButtonElement>('[data-pick-relic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = btn.dataset.pickRelic!;
      const relic = CORE_RELICS.find((r) => r.id === rid);
      if (pickRelicChoice(save, rid)) {
        sound.playEnhanceSuccess(true);
        relicModalMount.innerHTML = '';
        engine.syncPartyRosterLive();
        refreshTopHud();
        renderLeftPanel();
        if (relic) showToast(`👑 [${relic.name}] 유물 획득 완료!`);
      }
    });
  });
}

function syncArenaLiveDom(snap: CombatSnapshot): void {
  // 스테이지 노드
  const labels = ['01', '02', '💀03', '04', '👑05'];
  stageNodesEl.innerHTML = labels
    .map((lb, i) => {
      const sNum = i + 1;
      const cls = [
        's-node',
        sNum < snap.stage ? 'cleared' : '',
        sNum === snap.stage ? 'active' : ''
      ]
        .filter(Boolean)
        .join(' ');
      return `<span class="${cls}">${lb}</span>`;
    })
    .join('');

  // 보스 체력바
  if (snap.bossInfo) {
    bossHpStrip.style.display = 'flex';
    bossNameTxt.textContent = `[${snap.bossInfo.title}] ${snap.bossInfo.name}${
      snap.bossInfo.telegraphing ? ` — ⚠️ ${snap.bossInfo.skillName ?? '강타 예고'}!` : ''
    }`;
    bossHpTxt.textContent = `${snap.bossInfo.hp.toLocaleString()} / ${snap.bossInfo.maxHp.toLocaleString()}`;
    bossHpFill.style.width = `${Math.max(0, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100)}%`;
  } else {
    bossHpStrip.style.display = 'none';
  }

  // 우측 파티 실시간 기여도 미터기
  const maxContribution = Math.max(
    1,
    ...snap.membersLive.map((m) => m.damageDealt + m.supportDone)
  );

  partyMeterList.innerHTML = snap.membersLive
    .map((m) => {
      const slotCfg = save.party[m.slotIndex];
      const cls = HERO_CLASSES[slotCfg.classId];
      const rune = slotCfg.weapon.runeId ? RUNES[slotCfg.weapon.runeId] : null;
      if (!m.unlocked) {
        return `
          <div class="meter-card" style="opacity:0.48;">
            <div class="meter-head">
              <span>🔒 ${m.slotIndex + 1}번 동료 대기</span>
              <span>+${PARTY_UNLOCK_COSTS[m.slotIndex]}G</span>
            </div>
          </div>
        `;
      }

      const totalVal = m.damageDealt + m.supportDone;
      const barPct = Math.min(100, Math.round((totalVal / maxContribution) * 100));
      const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));

      const hasMeterAvatar = getClassAvatarImage(slotCfg.classId, slotCfg.skinIndex) !== null;
      const meterIconHtml = hasMeterAvatar
        ? `<img class="mini-avatar-thumb" src="${buildClassAvatarPath(slotCfg.classId, slotCfg.skinIndex)}" alt="" />`
        : cls.icon;

      return `
        <div class="meter-card">
          <div class="meter-head">
            <span style="color:${cls.color};display:inline-flex;align-items:center;gap:4px;">${meterIconHtml} ${cls.shortName} <span style="color:#ffe066;">+${slotCfg.weapon.level}</span>${rune ? rune.icon : ''}</span>
            <span style="color:#e9d8fd;">${totalVal.toLocaleString()}</span>
          </div>
          <div class="mini-track"><div class="mini-fill-hp" style="width:${hpPct}%"></div></div>
          <div class="mini-track"><div class="mini-fill-dps" style="width:${barPct}%"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#b5a8cc;">
            <span>HP ${m.hp}/${m.maxHp}${m.shield > 0 ? ` (+${m.shield})` : ''}</span>
            <span>${m.supportDone > 0 ? `힐·보호 ${m.supportDone.toLocaleString()}` : `딜 ${m.damageDealt.toLocaleString()}`}</span>
          </div>
        </div>
      `;
    })
    .join('');

  // 획득 코어 유물 미니 칩
  if (save.relics.length > 0) {
    relicsMiniBox.innerHTML = save.relics
      .map((rid) => {
        const r = CORE_RELICS.find((c) => c.id === rid);
        return r ? `<span class="relic-chip" title="${r.desc}">${r.icon} ${r.name}</span>` : '';
      })
      .join('');
  } else {
    relicsMiniBox.innerHTML = `<span style="font-size:10.5px;color:#b5a8cc;">👑 층보스(05) 격파 시 영구 코어 유물 획득</span>`;
  }

  // 하단 단일 액션 독
  dockLoot.textContent = `이번 토벌 획득: 💰 +${snap.sessionGold.toLocaleString()}G · 💎 +${snap.sessionStones}`;

  btnAwaken.classList.toggle('danger', snap.dangerAlert && snap.awakenCd <= 0);
  if (snap.awakenTimer > 0) {
    btnAwaken.disabled = true;
    btnAwaken.textContent = `🔥 아스트라 각성 발동 중 (${snap.awakenTimer.toFixed(1)}s)`;
  } else if (snap.awakenCd > 0) {
    btnAwaken.disabled = true;
    btnAwaken.textContent = `⚡ 각성 재충전 중 (${snap.awakenCd.toFixed(1)}s)`;
  } else {
    btnAwaken.disabled = false;
    const keyHint = isTouchDevice ? '' : ' (SPACE)';
    btnAwaken.textContent = snap.dangerAlert
      ? `⚠️ 긴급 무적회피 + 각성!${keyHint}`
      : `⚡ 파티 각성 · 긴급회피${keyHint}`;
  }
}

preloadAllAssets().then(() => {
  refreshTopHud();
  renderLeftPanel();
  renderRelicModal();
});

let lastTime = performance.now();
let uiAccum = 0;

function loop(now: number): void {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  engine.update(dt);
  engine.render();

  uiAccum += dt;
  if (uiAccum >= 0.08) {
    uiAccum = 0;
    const snap = engine.getSnapshot();
    syncArenaLiveDom(snap);
    hudStage.textContent = snap.stageCode;
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
