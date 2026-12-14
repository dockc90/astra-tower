import './styles.css';
import { SoundEngine } from './audio/soundEngine';
import {
  computeHeroStats,
  EQUIP_META,
  formatStageCode,
  getArmorStats,
  getElixirCost,
  getEnhanceRule,
  getFloorTheme,
  getNextVisualTier,
  getRingStats,
  getVisualTier,
  getWeaponStats,
  SHOP_ELIXIR_META,
  SHOP_STONE_OFFERS,
  VISUAL_TIERS
} from './data/gameConfig';
import { preloadAllAssets } from './engine/assetLoader';
import { CombatSnapshot, GameEngine } from './engine/combatEngine';
import {
  attemptEnhance,
  buyShopElixir,
  buyShopStones,
  getEffectiveEnhanceRate,
  loadSave,
  persistSave,
  resetSave
} from './state/saveManager';
import { EquipSlot, StatElixirs } from './types';

type CampDrawer = 'forge' | 'shop' | 'status' | 'tower' | null;

const save = loadSave();
const sound = new SoundEngine();
sound.enabled = save.soundOn;
sound.bgmEnabled = save.bgmOn;
sound.initExternalBgm();

let openDrawer: CampDrawer = null;
let toastTimeout: number | null = null;

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="phone-shell">
    <header class="top-header">
      <div class="power-group">
        <span class="pill pill-power" id="hdr-power">⚔️ 전투력 0</span>
        <span class="pill pill-dodge" id="hdr-dodge">⚡ 회피 0%</span>
      </div>
      <div class="currency-group">
        <span class="pill pill-gold" id="hdr-gold">🪙 0</span>
        <span class="pill pill-stone" id="hdr-stone">💎 0</span>
        <button class="icon-btn" id="btn-bgm" title="배경음악 켜기/끄기">🎵</button>
        <button class="icon-btn" id="btn-sound" title="효과음 켜기/끄기">🔊</button>
      </div>
    </header>

    <div class="stage-body" id="stage-body">
      <section class="viewport-wrap">
        <canvas id="game-canvas"></canvas>
        <div class="hud-overlay" id="hud-overlay"></div>
      </section>
      <div id="drawer-slot"></div>
      <div id="tower-deck-slot"></div>
    </div>

    <div class="toast-msg" id="toast-box" style="display:none;"></div>
  </div>
`;

const stageBody = document.querySelector<HTMLDivElement>('#stage-body')!;
const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const hudOverlay = document.querySelector<HTMLDivElement>('#hud-overlay')!;
const drawerSlot = document.querySelector<HTMLDivElement>('#drawer-slot')!;
const towerDeckSlot = document.querySelector<HTMLDivElement>('#tower-deck-slot')!;
const toastBox = document.querySelector<HTMLDivElement>('#toast-box')!;

const hdrPower = document.querySelector<HTMLSpanElement>('#hdr-power')!;
const hdrDodge = document.querySelector<HTMLSpanElement>('#hdr-dodge')!;
const hdrGold = document.querySelector<HTMLSpanElement>('#hdr-gold')!;
const hdrStone = document.querySelector<HTMLSpanElement>('#hdr-stone')!;
const btnSound = document.querySelector<HTMLButtonElement>('#btn-sound')!;
const btnBgm = document.querySelector<HTMLButtonElement>('#btn-bgm')!;

function showToast(msg: string): void {
  toastBox.textContent = msg;
  toastBox.style.display = 'block';
  if (toastTimeout !== null) window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toastBox.style.display = 'none';
  }, 1900);
}

const engine = new GameEngine({
  canvas,
  sound,
  getSave: () => save,
  onReward: (gold, stones) => {
    save.gold += gold;
    save.stones += stones;
    persistSave(save);
    refreshHeader();
  },
  onProgress: (floor, stage, clearedFloor) => {
    if (clearedFloor) {
      if (floor >= save.highestFloor) {
        save.highestFloor = floor + 1;
        save.highestStage = 1;
        save.selectedFloor = save.highestFloor;
      }
    } else if (floor === save.highestFloor && stage + 1 > save.highestStage) {
      save.highestStage = Math.min(5, stage + 1);
    }
    persistSave(save);
  },
  onReturnCamp: (reason) => {
    openDrawer = null;
    engine.drawerOpen = false;
    renderModeUI();
    if (reason === 'defeat') {
      showToast('베이스캠프 귀환 완료! 대장간·상점에서 강화해 보세요.');
    }
  }
});

window.addEventListener('resize', () => engine.resize());

// 첫 사용자 클릭 시 오디오 컨텍스트 활성화
window.addEventListener(
  'pointerdown',
  () => {
    sound.syncBgmState();
  },
  { once: true }
);

btnSound.addEventListener('click', () => {
  save.soundOn = !save.soundOn;
  sound.enabled = save.soundOn;
  persistSave(save);
  refreshHeader();
});

btnBgm.addEventListener('click', () => {
  save.bgmOn = !save.bgmOn;
  sound.bgmEnabled = save.bgmOn;
  sound.syncBgmState();
  persistSave(save);
  refreshHeader();
});

window.addEventListener('keydown', (ev) => {
  if (engine.mode !== 'tower') return;
  if (ev.code === 'Space') {
    ev.preventDefault();
    engine.useManualDodge();
  } else if (ev.key === '1') {
    engine.useSkill(0);
  } else if (ev.key === '2') {
    engine.useSkill(1);
  } else if (ev.key === '3') {
    engine.useSkill(2);
  } else if (ev.key.toLowerCase() === 'q') {
    engine.usePotion();
  }
});

function refreshHeader(): void {
  const stats = computeHeroStats(save, engine.getSnapshot().overdriveTimer > 0);
  hdrPower.textContent = `⚔️ 전투력 ${stats.combatPower.toLocaleString()}`;
  hdrDodge.textContent = `⚡ 자동회피 ${stats.autoDodgeChance}%`;
  hdrGold.textContent = `🪙 ${save.gold.toLocaleString()}`;
  hdrStone.textContent = `💎 ${save.stones.toLocaleString()}`;
  btnSound.textContent = save.soundOn ? '🔊' : '🔇';
  btnBgm.style.opacity = save.bgmOn ? '1' : '0.45';
}

function setCampDrawer(next: CampDrawer): void {
  openDrawer = openDrawer === next ? null : next;
  engine.drawerOpen = openDrawer !== null;
  renderCampUI();
}

// =========================================================
// 베이스캠프 UI (대형 캐릭터 쇼케이스 + 대장간 / 상점 / 내 정보 / 탑 버튼)
// =========================================================
function renderModeUI(): void {
  refreshHeader();
  if (engine.mode === 'camp') {
    stageBody.classList.remove('tower-mode');
    towerDeckSlot.innerHTML = '';
    towerDomRefs = null;
    engine.resize();
    renderCampUI();
  } else {
    stageBody.classList.add('tower-mode');
    drawerSlot.innerHTML = '';
    engine.resize();
    setupTowerDOM();
  }
}

function renderCampUI(): void {
  const snap = engine.getSnapshot();
  const wTier = getVisualTier(save.equip.weapon.level);
  const aTier = getVisualTier(save.equip.armor.level);
  const rTier = getVisualTier(save.equip.ring.level);

  const previewChips = [
    `<button class="preview-chip ${snap.previewTier === null ? 'active' : ''}" data-preview="real">내 장비</button>`,
    ...VISUAL_TIERS.slice(1).map(
      (t) =>
        `<button class="preview-chip ${snap.previewTier === t.tier ? 'active' : ''}" data-preview="${t.tier}">+${t.minLevel} ${t.name}</button>`
    )
  ].join('');

  hudOverlay.innerHTML = `
    <div class="camp-top-controls">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="glass-btn ${snap.zoomInspect ? 'active' : ''}" id="btn-zoom-inspect">
          🔍 ${snap.zoomInspect ? '이펙트 확대 중' : '이펙트 확대 보기'}
        </button>
        <button class="glass-btn" id="btn-demo-slash">⚔️ 이펙트 시연</button>
      </div>
      <div class="equip-summary-chips">
        <span class="mini-equip-tag" style="color:${wTier.badgeColor}">⚔️ +${save.equip.weapon.level} ${wTier.name}</span>
        <span class="mini-equip-tag" style="color:${aTier.badgeColor}">🛡️ +${save.equip.armor.level} ${aTier.name}</span>
        <span class="mini-equip-tag" style="color:${rTier.badgeColor}">💍 +${save.equip.ring.level} ${rTier.name}</span>
      </div>
    </div>

    <div id="camp-banner-slot" style="align-self:center;"></div>

    ${
      openDrawer === null
        ? `
      <div class="camp-bottom-dock">
        <div class="preview-strip">
          <span class="preview-label">✨ 단계별 이펙트 감상:</span>
          ${previewChips}
        </div>
        <div class="lobby-menu-bar">
          <button class="lobby-menu-btn" data-open-drawer="forge">
            <span class="menu-icon">🔨</span>
            <span class="menu-label">대장간</span>
          </button>
          <button class="lobby-menu-btn" data-open-drawer="shop">
            <span class="menu-icon">🛒</span>
            <span class="menu-label">상점</span>
          </button>
          <button class="lobby-menu-btn" data-open-drawer="status">
            <span class="menu-icon">📊</span>
            <span class="menu-label">내 정보</span>
          </button>
          <button class="lobby-menu-btn tower-cta" data-open-drawer="tower">
            <span class="menu-icon">🏰</span>
            <span class="menu-label">탑 입장</span>
          </button>
        </div>
      </div>
    `
        : `<div></div>`
    }
  `;

  hudOverlay
    .querySelector<HTMLButtonElement>('#btn-zoom-inspect')!
    .addEventListener('click', () => {
      engine.toggleZoomInspect();
      renderCampUI();
    });

  hudOverlay
    .querySelector<HTMLButtonElement>('#btn-demo-slash')!
    .addEventListener('click', () => {
      engine.triggerCampShowcaseBurst();
    });

  hudOverlay.querySelectorAll<HTMLButtonElement>('[data-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.preview;
      engine.setPreviewTier(val === 'real' ? null : Number(val));
      renderCampUI();
    });
  });

  hudOverlay
    .querySelectorAll<HTMLButtonElement>('[data-open-drawer]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        setCampDrawer(btn.dataset.openDrawer as CampDrawer);
      });
    });

  renderCampDrawerContent();
}

function formatSlotStatLine(slot: EquipSlot, lv: number): string {
  if (slot === 'weapon') {
    const cur = getWeaponStats(lv);
    const nxt = getWeaponStats(lv + 1);
    return `공격력 ${cur.atk} <span class="stat-arrow">→ ${nxt.atk}</span> · 치명타 ${cur.crit}% <span class="stat-arrow">→ ${nxt.crit}%</span>`;
  } else if (slot === 'armor') {
    const cur = getArmorStats(lv);
    const nxt = getArmorStats(lv + 1);
    return `최대체력 ${cur.hp} <span class="stat-arrow">→ ${nxt.hp}</span> · 방어력 ${cur.def} <span class="stat-arrow">→ ${nxt.def}</span>`;
  } else {
    const cur = getRingStats(lv);
    const nxt = getRingStats(lv + 1);
    return `자동회피 +${cur.autoDodge}% <span class="stat-arrow">→ +${nxt.autoDodge}%</span> · 속도 +${cur.speedPct}% <span class="stat-arrow">→ +${nxt.speedPct}%</span>`;
  }
}

function renderCampDrawerContent(): void {
  if (openDrawer === null) {
    drawerSlot.innerHTML = '';
    return;
  }

  const stats = computeHeroStats(save);
  let title = '';
  let bodyHtml = '';

  if (openDrawer === 'forge') {
    title = '🔨 대장간 (아이템 강화)';
    const slots: EquipSlot[] = ['weapon', 'armor', 'ring'];
    bodyHtml = slots
      .map((slot) => {
        const item = save.equip[slot];
        const meta = EQUIP_META[slot];
        const rule = getEnhanceRule(item.level);
        const tier = getVisualTier(item.level);
        const nextTier = getNextVisualTier(item.level);
        const rateInfo = getEffectiveEnhanceRate(save, slot);
        const canAfford =
          save.gold >= rule.goldCost && save.stones >= rule.stoneCost;
        const descText =
          slot === 'weapon'
            ? tier.weaponDesc
            : slot === 'armor'
              ? tier.armorDesc
              : tier.ringDesc;

        const rateText = rateInfo.isCeiling
          ? '🔥 100% 천장 확정 성공!'
          : rateInfo.bonusRate > 0
            ? `${rateInfo.totalRate}% (기본 ${rateInfo.baseRate}% + 보너스 ${rateInfo.bonusRate}%)`
            : `${rateInfo.totalRate}% (파괴·하락 없음)`;

        return `
          <div class="equip-card">
            <div class="equip-header">
              <div class="equip-icon" style="border-color:${tier.badgeColor}">${meta.icon}</div>
              <div>
                <div class="equip-name">
                  ${meta.name} <span style="color:#fde047">+${item.level}</span>
                  <span class="tier-tag" style="background:${tier.badgeColor}28; color:${tier.badgeColor}; border:1px solid ${tier.badgeColor}66">${tier.name}</span>
                </div>
                <div class="equip-effect-desc">✨ ${descText}</div>
              </div>
            </div>

            <div class="equip-stats-row">${formatSlotStatLine(slot, item.level)}</div>

            ${
              nextTier
                ? `<div class="next-tier-hint">🌟 +${nextTier.minLevel} 달성 시 [${nextTier.name}] 화려한 신규 이펙트 개방!</div>`
                : `<div class="next-tier-hint" style="color:#f472b6">👑 최고 신화 등급 이펙트 개방 완료!</div>`
            }

            <div>
              <div class="pity-labels">
                <span>성공률: <span class="rate-highlight">${rateText}</span></span>
                <span>천장 기운 ${item.pity}%</span>
              </div>
              <div class="pity-track"><div class="pity-fill" style="width:${item.pity}%"></div></div>
            </div>

            <button class="btn-enhance ${rateInfo.isCeiling ? 'ceiling-ready' : ''} ${!canAfford ? 'disabled' : ''}" data-enhance="${slot}">
              <span>🔨 +${item.level + 1} 강화하기</span>
              <span>🪙 ${rule.goldCost.toLocaleString()} · 💎 ${rule.stoneCost}</span>
            </button>
          </div>
        `;
      })
      .join('');
  } else if (openDrawer === 'shop') {
    title = '🛒 상점 (강화석 · 능력치 비약)';
    const stoneCards = SHOP_STONE_OFFERS.map((of) => {
      const ok = save.gold >= of.goldCost;
      return `
        <div class="shop-card">
          <div>
            <div class="shop-title">${of.icon} ${of.name}</div>
            <div class="shop-desc">${of.desc}</div>
          </div>
          <button class="btn-buy ${!ok ? 'disabled' : ''}" data-buy-stone="${of.id}">
            🪙 ${of.goldCost.toLocaleString()}
          </button>
        </div>
      `;
    }).join('');

    const elixirCards = SHOP_ELIXIR_META.map((el) => {
      const lv = save.training[el.key];
      const cost = getElixirCost(lv);
      const ok = save.gold >= cost;
      return `
        <div class="shop-card">
          <div>
            <div class="shop-title">${el.icon} ${el.name} <span style="color:#fde047">Lv.${lv}</span></div>
            <div class="shop-desc">${el.desc}</div>
          </div>
          <button class="btn-buy ${!ok ? 'disabled' : ''}" data-buy-elixir="${el.key}">
            구매 · 🪙 ${cost.toLocaleString()}
          </button>
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div class="section-sub">💎 강화석 보급</div>
      ${stoneCards}
      <div class="section-sub" style="margin-top:4px;">🧪 영구 능력치 & 회피 비약</div>
      ${elixirCards}
    `;
  } else if (openDrawer === 'status') {
    title = '📊 내 캐릭터 정보 & 회피 상세';
    bodyHtml = `
      <div class="info-box">
        <div style="font-weight:900;color:#e9d5ff;margin-bottom:3px;">⚡ 자동회피 확률 구성 (${stats.autoDodgeChance}%)</div>
        기본 <b>${stats.baseAutoDodge}%</b> + 💍반지 강화 <b>+${stats.ringAutoDodge}%</b> + ⚡바람의 비약 스탯 <b>+${stats.statAutoDodge}%</b>
        <div style="font-size:10.5px;color:#cbd5e1;margin-top:3px;">
          탑 전투에서 [자동 회피 ON] 시 위 확률로 몬스터·보스 공격을 자동 회피하며, 아스트라 각성 중에는 +15% 추가 상승합니다.
        </div>
      </div>

      <div class="stat-grid">
        <div class="stat-cell">⚔️ 공격력<div class="stat-val">${stats.atk.toLocaleString()}</div></div>
        <div class="stat-cell">💥 치명타 확률/배율<div class="stat-val">${stats.critChance}% (${stats.critMult}x)</div></div>
        <div class="stat-cell">❤️ 최대 체력 / 방어<div class="stat-val">${stats.maxHp.toLocaleString()} / ${stats.def}</div></div>
        <div class="stat-cell">🏃 공격 / 이동속도<div class="stat-val">${stats.atkSpeed}/s · ${stats.moveSpeed}</div></div>
      </div>

      <div class="shop-card" style="margin-top:4px;">
        <div>
          <div class="shop-title">⚙️ 저장 데이터 초기화</div>
          <div class="shop-desc">처음부터 새로 캐릭터를 육성합니다</div>
        </div>
        <button class="btn-buy" id="btn-reset-save" style="color:#fca5a5;border-color:#f8717166;">초기화</button>
      </div>
    `;
  } else if (openDrawer === 'tower') {
    title = '🏰 탑 출정 (층별 01 ~ 05 토벌)';
    const maxDisplayFloor = Math.max(5, save.highestFloor + 1);
    const floorCards: string[] = [];

    for (let f = 1; f <= maxDisplayFloor; f++) {
      const theme = getFloorTheme(f);
      const unlocked = f <= save.highestFloor;
      const maxUnlockedStage = f < save.highestFloor ? 5 : save.highestStage;

      const stageBtns = [1, 2, 3, 4, 5]
        .map((s) => {
          const code = `${f}층-0${s}`;
          const roleTag = s === 3 ? '💀중간' : s === 5 ? '👑층보스' : '일반';
          const cls = [
            'btn-stage-code',
            s === 3 ? 'mid-btn' : '',
            s === 5 ? 'boss-btn' : ''
          ]
            .filter(Boolean)
            .join(' ');
          const canEnter = unlocked && s <= maxUnlockedStage;
          return `
            <button class="${cls}" data-enter-floor="${f}" data-enter-stage="${s}" ${!canEnter ? 'disabled' : ''}>
              <span>${code}</span>
              <span style="font-size:9.5px;color:#fde047;">${roleTag}</span>
            </button>
          `;
        })
        .join('');

      floorCards.push(`
        <div class="floor-card ${f === save.selectedFloor ? 'selected' : ''} ${!unlocked ? 'locked' : ''}">
          <div class="floor-header">
            <span class="floor-title">${unlocked ? '🏰' : '🔒'} ${theme.name}</span>
            <span style="font-size:11px;font-weight:800;color:${stats.combatPower >= theme.recommendedPower ? '#4ade80' : '#fb923c'}">
              권장 ${theme.recommendedPower.toLocaleString()}
            </span>
          </div>
          <div style="font-size:11px;color:#cbd5e1;">
            💀 03 중간보스: <b>${theme.midBoss.name}</b> · 👑 05 층보스: <b>${theme.floorBoss.name}</b>
          </div>
          <div class="stage-select-grid">${stageBtns}</div>
        </div>
      `);
    }

    bodyHtml = `
      <div class="shop-card">
        <div>
          <div class="shop-title">⏩ 05(층보스) 토벌 후 자동 진행</div>
          <div class="shop-desc">${
            save.autoAdvance
              ? '다음 층 01 구역으로 자동 진격합니다'
              : '현재 층 01~05 구역을 반복 토벌합니다'
          }</div>
        </div>
        <button class="btn-buy" id="btn-toggle-advance">
          ${save.autoAdvance ? '다음 층 진격' : '현재 층 반복'}
        </button>
      </div>
      ${floorCards.join('')}
    `;
  }

  drawerSlot.innerHTML = `
    <section class="camp-drawer">
      <div class="drawer-header">
        <span class="drawer-title">${title}</span>
        <button class="btn-close-drawer" id="btn-drawer-close" style="white-space:nowrap;">✕ 닫기</button>
      </div>
      <div class="drawer-scroll">${bodyHtml}</div>
    </section>
  `;

  drawerSlot
    .querySelector<HTMLButtonElement>('#btn-drawer-close')!
    .addEventListener('click', () => setCampDrawer(null));

  drawerSlot
    .querySelectorAll<HTMLButtonElement>('[data-enhance]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.enhance as EquipSlot;
        engine.setPreviewTier(null);
        const res = attemptEnhance(save, slot);
        if (!res.ok) {
          showToast(res.reason ?? '강화할 수 없습니다.');
          return;
        }
        if (res.succeeded) {
          sound.playEnhanceSuccess(Boolean(res.tierUp));
          engine.celebrateEnhancement(true, res.tierUp ? res.tierUp.name : null);
          showToast(
            res.tierUp
              ? `🎉 +${res.newLevel} 성공! [${res.tierUp.name}] 화려한 이펙트 진화!`
              : `✨ ${EQUIP_META[slot].name} +${res.newLevel} 강화 성공!`
          );
        } else {
          sound.playEnhanceFail();
          engine.celebrateEnhancement(false, null);
          showToast('강화 실패 (파괴 없음! 보너스 확률 & 천장 기운 누적)');
        }
        refreshHeader();
        renderCampUI();
      });
    });

  drawerSlot
    .querySelectorAll<HTMLButtonElement>('[data-buy-stone]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = buyShopStones(save, btn.dataset.buyStone!);
        if (!res.ok) {
          showToast(res.reason ?? '골드가 부족합니다.');
          return;
        }
        sound.playEnhanceSuccess(false);
        showToast(`💎 강화석 +${res.added}개 구매 완료!`);
        refreshHeader();
        renderCampDrawerContent();
      });
    });

  drawerSlot
    .querySelectorAll<HTMLButtonElement>('[data-buy-elixir]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.buyElixir as keyof StatElixirs;
        const res = buyShopElixir(save, key);
        if (!res.ok) {
          showToast(res.reason ?? '골드가 부족합니다.');
          return;
        }
        sound.playEnhanceSuccess(false);
        showToast(`🧪 비약 복용 완료! (Lv.${res.newLv})`);
        refreshHeader();
        renderCampDrawerContent();
      });
    });

  const btnReset = drawerSlot.querySelector<HTMLButtonElement>('#btn-reset-save');
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      const fresh = resetSave();
      Object.assign(save, fresh);
      openDrawer = null;
      engine.drawerOpen = false;
      engine.setupCampScene();
      renderModeUI();
      showToast('데이터 초기화가 완료되었습니다.');
    });
  }

  const btnAdv = drawerSlot.querySelector<HTMLButtonElement>('#btn-toggle-advance');
  if (btnAdv) {
    btnAdv.addEventListener('click', () => {
      save.autoAdvance = !save.autoAdvance;
      persistSave(save);
      renderCampDrawerContent();
    });
  }

  drawerSlot
    .querySelectorAll<HTMLButtonElement>('[data-enter-floor]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = Number(btn.dataset.enterFloor);
        const s = Number(btn.dataset.enterStage || '1');
        save.selectedFloor = f;
        persistSave(save);
        openDrawer = null;
        engine.enterTower(f, s);
        renderModeUI();
      });
    });
}

// =========================================================
// 탑뷰(Top-View) 전투 화면 DOM 및 실시간 업데이트
// =========================================================
let towerDomRefs: {
  stageTitle: HTMLElement;
  stageNodes: HTMLElement;
  bossWrap: HTMLElement;
  bossName: HTMLElement;
  bossHpText: HTMLElement;
  bossFill: HTMLElement;
  bannerWrap: HTMLElement;
  bannerTitle: HTMLElement;
  bannerSub: HTMLElement;
  hpText: HTMLElement;
  lootText: HTMLElement;
  hpFill: HTMLElement;
  btnAutoSkill: HTMLButtonElement;
  btnAutoDodge: HTMLButtonElement;
  autoDodgeSub: HTMLElement;
  btnDodge: HTMLButtonElement;
  dodgeSub: HTMLElement;
  dodgeCd: HTMLElement;
  potionSub: HTMLElement;
  potionCd: HTMLElement;
  skillCds: [HTMLElement, HTMLElement, HTMLElement];
} | null = null;

function setupTowerDOM(): void {
  hudOverlay.innerHTML = `
    <div>
      <div class="hud-top-row">
        <div class="hud-badge">
          <div id="tw-stage-title">1층-01</div>
          <div class="stage-nodes" id="tw-stage-nodes"></div>
        </div>
        <button class="btn-retreat" id="btn-camp-return">🏕️ 베이스캠프</button>
      </div>
      <div class="boss-bar-wrap" id="tw-boss-wrap" style="display:none;">
        <div class="boss-bar-header">
          <span style="color:#fda4af;" id="tw-boss-name">보스</span>
          <span style="color:#fef08a;" id="tw-boss-hp">0 / 0</span>
        </div>
        <div class="boss-track">
          <div class="boss-fill" id="tw-boss-fill" style="width:100%"></div>
        </div>
      </div>
    </div>

    <div class="center-banner" id="tw-banner" style="display:none;">
      <div class="banner-title" id="tw-banner-title"></div>
      <div class="banner-sub" id="tw-banner-sub"></div>
    </div>

    <div></div>
  `;

  towerDeckSlot.innerHTML = `
    <div class="tower-deck">
      <div class="hero-hp-card">
        <div class="hp-label-row">
          <span id="tw-hp-text">❤️ 체력 0 / 0</span>
          <span id="tw-loot-text" style="color:#fde047;">토벌 보상: 🪙0 · 💎0</span>
        </div>
        <div class="hp-track">
          <div class="hp-fill" id="tw-hp-fill" style="width:100%"></div>
        </div>
      </div>

      <div class="auto-toggle-row">
        <button class="toggle-pill-btn ${save.autoSkill ? 'on' : ''}" id="btn-toggle-skill">
          <span>🤖 자동 스킬: ${save.autoSkill ? 'ON' : 'OFF'}</span>
          <span class="toggle-sub">몬스터 접근 시 자동 시전</span>
        </button>
        <button class="toggle-pill-btn ${save.autoDodge ? 'on' : ''}" id="btn-toggle-dodge">
          <span>⚡ 자동 회피: ${save.autoDodge ? 'ON' : 'OFF'}</span>
          <span class="toggle-sub" id="tw-autododge-sub">아이템·스탯 확률 발동</span>
        </button>
      </div>

      <div class="dodge-potion-row">
        <button class="action-btn btn-dodge" id="btn-act-dodge">
          <span class="act-title">💨 직접 회피 (Space)</span>
          <span class="act-sub" id="tw-dodge-sub">보스 장판 이탈 대시</span>
          <div class="cd-overlay" id="cd-dodge" style="display:none;"></div>
        </button>
        <button class="action-btn btn-potion" id="btn-act-potion">
          <span class="act-title">🧪 성수 물약</span>
          <span class="act-sub" id="tw-potion-sub">3 / 3</span>
          <div class="cd-overlay" id="cd-potion" style="display:none;"></div>
        </button>
      </div>

      <div class="skills-row">
        <button class="action-btn btn-skill-0" data-skill="0">
          <span class="act-title">⚔️ 회전섬광</span>
          <span class="act-sub">360° 베기 [1]</span>
          <div class="cd-overlay" id="cd-skill-0" style="display:none;"></div>
        </button>
        <button class="action-btn btn-skill-1" data-skill="1">
          <span class="act-title">⚡ 천벌성검</span>
          <span class="act-sub">광역 낙하 [2]</span>
          <div class="cd-overlay" id="cd-skill-1" style="display:none;"></div>
        </button>
        <button class="action-btn btn-skill-2" data-skill="2">
          <span class="act-title">🔥 아스트라</span>
          <span class="act-sub">각성·회피UP [3]</span>
          <div class="cd-overlay" id="cd-skill-2" style="display:none;"></div>
        </button>
      </div>
    </div>
  `;

  hudOverlay
    .querySelector<HTMLButtonElement>('#btn-camp-return')!
    .addEventListener('click', () => {
      openDrawer = null;
      engine.drawerOpen = false;
      engine.setupCampScene();
      renderModeUI();
      showToast('베이스캠프로 귀환했습니다.');
    });

  const btnAutoSkill = towerDeckSlot.querySelector<HTMLButtonElement>('#btn-toggle-skill')!;
  btnAutoSkill.addEventListener('click', () => {
    save.autoSkill = !save.autoSkill;
    persistSave(save);
    btnAutoSkill.classList.toggle('on', save.autoSkill);
    btnAutoSkill.querySelector('span')!.textContent = `🤖 자동 스킬: ${
      save.autoSkill ? 'ON' : 'OFF'
    }`;
  });

  const btnAutoDodge = towerDeckSlot.querySelector<HTMLButtonElement>('#btn-toggle-dodge')!;
  btnAutoDodge.addEventListener('click', () => {
    save.autoDodge = !save.autoDodge;
    persistSave(save);
    btnAutoDodge.classList.toggle('on', save.autoDodge);
  });

  towerDeckSlot
    .querySelector<HTMLButtonElement>('#btn-act-dodge')!
    .addEventListener('click', () => engine.useManualDodge());

  towerDeckSlot
    .querySelector<HTMLButtonElement>('#btn-act-potion')!
    .addEventListener('click', () => engine.usePotion());

  towerDeckSlot
    .querySelectorAll<HTMLButtonElement>('[data-skill]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.useSkill(Number(btn.dataset.skill) as 0 | 1 | 2);
      });
    });

  towerDomRefs = {
    stageTitle: hudOverlay.querySelector('#tw-stage-title')!,
    stageNodes: hudOverlay.querySelector('#tw-stage-nodes')!,
    bossWrap: hudOverlay.querySelector('#tw-boss-wrap')!,
    bossName: hudOverlay.querySelector('#tw-boss-name')!,
    bossHpText: hudOverlay.querySelector('#tw-boss-hp')!,
    bossFill: hudOverlay.querySelector('#tw-boss-fill')!,
    bannerWrap: hudOverlay.querySelector('#tw-banner')!,
    bannerTitle: hudOverlay.querySelector('#tw-banner-title')!,
    bannerSub: hudOverlay.querySelector('#tw-banner-sub')!,
    hpText: towerDeckSlot.querySelector('#tw-hp-text')!,
    lootText: towerDeckSlot.querySelector('#tw-loot-text')!,
    hpFill: towerDeckSlot.querySelector('#tw-hp-fill')!,
    btnAutoSkill,
    btnAutoDodge,
    autoDodgeSub: towerDeckSlot.querySelector('#tw-autododge-sub')!,
    btnDodge: towerDeckSlot.querySelector('#btn-act-dodge')!,
    dodgeSub: towerDeckSlot.querySelector('#tw-dodge-sub')!,
    dodgeCd: towerDeckSlot.querySelector('#cd-dodge')!,
    potionSub: towerDeckSlot.querySelector('#tw-potion-sub')!,
    potionCd: towerDeckSlot.querySelector('#cd-potion')!,
    skillCds: [
      towerDeckSlot.querySelector('#cd-skill-0')!,
      towerDeckSlot.querySelector('#cd-skill-1')!,
      towerDeckSlot.querySelector('#cd-skill-2')!
    ]
  };
}

function syncLiveHUD(snap: CombatSnapshot): void {
  if (snap.mode === 'camp') {
    const slot = document.querySelector<HTMLDivElement>('#camp-banner-slot');
    if (slot) {
      if (snap.bannerText) {
        slot.innerHTML = `
          <div class="center-banner ${snap.bannerType}">
            <div class="banner-title">${snap.bannerText}</div>
            <div class="banner-sub">${snap.bannerSubtext ?? ''}</div>
          </div>
        `;
      } else if (slot.innerHTML !== '') {
        slot.innerHTML = '';
      }
    }
    return;
  }

  if (!towerDomRefs) return;
  const r = towerDomRefs;
  const stats = computeHeroStats(save, snap.overdriveTimer > 0);

  r.stageTitle.textContent = `${formatStageCode(snap.floor, snap.stage)} · 남은 적 ${snap.remainingEnemies}/${snap.totalEnemies}`;

  const nodeLabels = ['01', '02', '💀03', '04', '👑05'];
  r.stageNodes.innerHTML = nodeLabels
    .map((lb, idx) => {
      const sNum = idx + 1;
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

  if (snap.bossInfo) {
    r.bossWrap.style.display = 'block';
    r.bossName.textContent = `[${snap.bossInfo.title}] ${snap.bossInfo.name}`;
    r.bossHpText.textContent = `${snap.bossInfo.hp.toLocaleString()} / ${snap.bossInfo.maxHp.toLocaleString()}`;
    r.bossFill.style.width = `${Math.max(0, (snap.bossInfo.hp / snap.bossInfo.maxHp) * 100)}%`;
  } else {
    r.bossWrap.style.display = 'none';
  }

  if (snap.bannerText) {
    r.bannerWrap.style.display = 'block';
    r.bannerWrap.className = `center-banner ${snap.bannerType}`;
    r.bannerTitle.textContent = snap.bannerText;
    r.bannerSub.textContent = snap.bannerSubtext ?? '';
  } else {
    r.bannerWrap.style.display = 'none';
  }

  r.hpText.textContent = `❤️ ${snap.heroHp.toLocaleString()} / ${snap.heroMaxHp.toLocaleString()}${
    snap.overdriveTimer > 0 ? ` (🔥각성 ${snap.overdriveTimer.toFixed(1)}s)` : ''
  }`;
  r.lootText.textContent = `획득: 🪙+${snap.sessionGold.toLocaleString()} · 💎+${snap.sessionStones}`;
  r.hpFill.style.width = `${Math.max(0, (snap.heroHp / snap.heroMaxHp) * 100)}%`;

  r.btnAutoDodge.querySelector('span')!.textContent = `⚡ 자동 회피: ${
    save.autoDodge ? 'ON' : 'OFF'
  }`;
  r.autoDodgeSub.textContent = save.autoDodge
    ? `회피 확률 ${stats.autoDodgeChance}% 적용 중`
    : '수동 회피만 사용';

  r.btnDodge.classList.toggle(
    'danger-pulse',
    snap.dangerAlert && snap.manualDodgeCd <= 0
  );
  r.dodgeSub.textContent = snap.dangerAlert
    ? '⚠ 보스 원형 강타! 지금 회피!'
    : snap.manualDodgeActive
      ? '✨ 무적 회피 대시 중!'
      : '보스 장판 이탈 무적 대시';

  if (snap.manualDodgeCd > 0) {
    r.dodgeCd.style.display = 'flex';
    r.dodgeCd.textContent = `${snap.manualDodgeCd.toFixed(1)}s`;
  } else {
    r.dodgeCd.style.display = 'none';
  }

  r.potionSub.textContent = `${snap.potionCharges} / ${snap.potionMaxCharges} (${stats.potionHealPct}% 회복)`;
  if (snap.potionCd > 0) {
    r.potionCd.style.display = 'flex';
    r.potionCd.textContent = `${snap.potionCd.toFixed(1)}s`;
  } else {
    r.potionCd.style.display = 'none';
  }

  for (let i = 0; i < 3; i++) {
    const cd = snap.skillCds[i];
    if (cd > 0) {
      r.skillCds[i].style.display = 'flex';
      r.skillCds[i].textContent = `${cd.toFixed(1)}s`;
    } else {
      r.skillCds[i].style.display = 'none';
    }
  }
}

// Google Flow 에셋 프리로드 및 메인 루프 가동
preloadAllAssets().then(() => {
  renderModeUI();
});
renderModeUI();

let lastTime = performance.now();
let hudAccum = 0;

function loop(now: number): void {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  engine.update(dt);
  engine.render();

  hudAccum += dt;
  if (hudAccum >= 0.06) {
    hudAccum = 0;
    const snap = engine.getSnapshot();
    syncLiveHUD(snap);
    if (snap.mode === 'tower') {
      refreshHeader();
    }
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
