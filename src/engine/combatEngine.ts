import { SoundEngine } from '../audio/soundEngine';
import {
  computePartyStats,
  formatStageCode,
  getFloorTheme,
  getStageEnemyScaling,
  VISUAL_TIERS
} from '../data/gameConfig';
import {
  EnemyArchetype,
  MemberComputedStats,
  PartyComputedSummary,
  PartySlotIndex,
  SaveData,
  StageRole
} from '../types';
import {
  AfterImageFx,
  ArenaAllyRender,
  ArenaEnemyRender,
  BeamShotFx,
  BeamSlashFx,
  drawSquadArenaCanvas,
  drawSquadShowcaseCanvas,
  FloatingTagFx,
  MicroParticleFx,
  SlimRingFx
} from './vfxRenderer';

interface LiveAllyUnit {
  slotIndex: PartySlotIndex;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  facingLeft: boolean;
  atkCooldown: number;
  specialCooldown: number;
  funnelCooldown: number;
  swingTimer: number;
  invulnTimer: number;
  damageDealt: number;
  supportDone: number;
}

interface LiveEnemyUnit {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  role: StageRole;
  archetype: EnemyArchetype;
  atkTimer: number;
  heavyCooldown: number;
  telegraphTimer: number;
  telegraphDuration: number;
  hitFlash: number;
  chillTimer: number;
  chillSlowPct: number;
  comboIcd: number;
  goldReward: number;
  stoneChance: number;
}

export interface MemberLiveMeter {
  slotIndex: PartySlotIndex;
  unlocked: boolean;
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  damageDealt: number;
  supportDone: number;
}

export interface CombatSnapshot {
  floor: number;
  stage: number;
  stageCode: string;
  stageRole: StageRole;
  remainingEnemies: number;
  totalEnemies: number;
  awakenTimer: number;
  awakenCd: number;
  awakenMaxCd: number;
  sanctuaryTimer: number;
  dangerAlert: boolean;
  bossInfo: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    isFloorBoss: boolean;
    skillName?: string;
    telegraphing: boolean;
  } | null;
  sessionGold: number;
  sessionStones: number;
  previewTier: number | null;
  selectedForgeSlot: PartySlotIndex;
  membersLive: [MemberLiveMeter, MemberLiveMeter, MemberLiveMeter];
}

export class GameEngine {
  private arenaCanvas: HTMLCanvasElement;
  private arenaCtx: CanvasRenderingContext2D;
  private showcaseCanvas: HTMLCanvasElement;
  private showcaseCtx: CanvasRenderingContext2D;

  private sound: SoundEngine;
  private getSave: () => SaveData;
  private onReward: (gold: number, stones: number) => void;
  private onStageClear: (floor: number, stage: number, clearedFloorBoss: boolean) => void;

  public readonly logicalW = 860;
  public readonly logicalH = 500;
  private showcaseW = 360;
  private showcaseH = 186;

  public previewTier: number | null = null;
  public selectedForgeSlot: PartySlotIndex = 0;

  private time = 0;
  private currentFloor = 1;
  private currentStage = 1;
  private stageRole: StageRole = 'normal';
  private totalStageEnemies = 0;
  private stageTransitionTimer = 0;
  private wipeRecoverTimer = 0;

  private awakenTimer = 0;
  private awakenCd = 0;
  private sanctuaryTimer = 0;

  private sessionGold = 0;
  private sessionStones = 0;

  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerType: 'normal' | 'warning' | 'boss' | 'victory' | 'defeat' = 'normal';
  private bannerTimer = 0;

  private nextEnemyId = 1;
  private allies: LiveAllyUnit[] = [];
  private enemies: LiveEnemyUnit[] = [];

  private slashes: BeamSlashFx[] = [];
  private shots: BeamShotFx[] = [];
  private rings: SlimRingFx[] = [];
  private particles: MicroParticleFx[] = [];
  private afterImages: AfterImageFx[] = [];
  private tags: FloatingTagFx[] = [];

  constructor(opts: {
    arenaCanvas: HTMLCanvasElement;
    showcaseCanvas: HTMLCanvasElement;
    sound: SoundEngine;
    getSave: () => SaveData;
    onReward: (gold: number, stones: number) => void;
    onStageClear: (floor: number, stage: number, clearedFloorBoss: boolean) => void;
  }) {
    this.arenaCanvas = opts.arenaCanvas;
    this.showcaseCanvas = opts.showcaseCanvas;
    this.arenaCtx = this.arenaCanvas.getContext('2d')!;
    this.showcaseCtx = this.showcaseCanvas.getContext('2d')!;
    this.sound = opts.sound;
    this.getSave = opts.getSave;
    this.onReward = opts.onReward;
    this.onStageClear = opts.onStageClear;

    this.resize();
    const save = this.getSave();
    this.sound.setBgmMode('tower');
    this.enterStage(save.selectedFloor || save.highestFloor, save.highestStage || 1);
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.arenaCanvas.width = Math.floor(this.logicalW * dpr);
    this.arenaCanvas.height = Math.floor(this.logicalH * dpr);
    this.arenaCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sRect = this.showcaseCanvas.getBoundingClientRect();
    this.showcaseW = Math.max(280, Math.floor(sRect.width || 360));
    this.showcaseH = Math.max(136, Math.floor(sRect.height || 142));
    this.showcaseCanvas.width = Math.floor(this.showcaseW * dpr);
    this.showcaseCanvas.height = Math.floor(this.showcaseH * dpr);
    this.showcaseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public setPreviewTier(tier: number | null): void {
    this.previewTier = tier;
  }

  public enterStage(floor: number, stage: number): void {
    this.currentFloor = Math.max(1, floor);
    this.currentStage = Math.max(1, Math.min(5, stage));
    this.stageTransitionTimer = 0;
    this.wipeRecoverTimer = 0;
    this.clearVfx();

    const save = this.getSave();
    const summary = computePartyStats(save, this.awakenTimer > 0, this.sanctuaryTimer > 0);
    const hasAegis = save.relics.includes('aegis_binder');

    // 파티원 3인 초기 전술 위치 배치
    const spawnCoords: [number, number][] = [
      [215, 272],
      [148, 194],
      [148, 352]
    ];

    const prevMap = new Map(this.allies.map((a) => [a.slotIndex, a]));
    this.allies = [];
    for (const m of summary.members) {
      if (!m.unlocked) continue;
      const prev = prevMap.get(m.slotIndex);
      const isFront = m.classMeta.id === 'guardian' || m.classMeta.id === 'assassin';
      const baseX = isFront ? 232 : 148;
      const baseY = spawnCoords[m.slotIndex][1];

      this.allies.push({
        slotIndex: m.slotIndex,
        x: baseX,
        y: baseY,
        hp: m.maxHp,
        maxHp: m.maxHp,
        shield: hasAegis ? Math.round(m.maxHp * 0.28) : 0,
        alive: true,
        facingLeft: false,
        atkCooldown: 0.15 + m.slotIndex * 0.12,
        specialCooldown: 1.4,
        funnelCooldown: 0.9,
        swingTimer: 0,
        invulnTimer: 0.4,
        damageDealt: 0,
        supportDone: prev ? 0 : 0
      });
    }

    this.spawnStageEnemies();
  }

  /**
   * 전투 중 동료 신규 영입·직업 변경·강화 시 전장 리셋 없이 즉시 반영
   */
  public syncPartyRosterLive(): void {
    const save = this.getSave();
    const summary = computePartyStats(save, this.awakenTimer > 0, this.sanctuaryTimer > 0);
    const existingIds = new Set(this.allies.map((a) => a.slotIndex));

    for (const m of summary.members) {
      if (m.unlocked && !existingIds.has(m.slotIndex)) {
        const yPos = m.slotIndex === 1 ? 194 : 352;
        this.allies.push({
          slotIndex: m.slotIndex,
          x: 145,
          y: yPos,
          hp: m.maxHp,
          maxHp: m.maxHp,
          shield: Math.round(m.maxHp * 0.2),
          alive: true,
          facingLeft: false,
          atkCooldown: 0.2,
          specialCooldown: 1.2,
          funnelCooldown: 0.9,
          swingTimer: 0,
          invulnTimer: 0.6,
          damageDealt: 0,
          supportDone: 0
        });
        this.rings.push({
          x: 145,
          y: yPos,
          maxR: 38,
          color: '#ffe066',
          lineWidth: 2,
          life: 0.35,
          maxLife: 0.35
        });
      }
    }

    // 강화로 최대 체력이 올랐을 때 증가분만큼 현재 체력도 보정
    for (const a of this.allies) {
      const m = summary.members[a.slotIndex];
      if (m && m.maxHp > a.maxHp) {
        const diff = m.maxHp - a.maxHp;
        a.maxHp = m.maxHp;
        if (a.alive) a.hp = Math.min(a.maxHp, a.hp + diff);
      } else if (m) {
        a.maxHp = m.maxHp;
        a.hp = Math.min(a.maxHp, a.hp);
      }
    }
  }

  public celebrateEnhance(slotIndex: number | null, greatSuccess: boolean): void {
    const target =
      slotIndex !== null
        ? this.allies.find((a) => a.slotIndex === slotIndex) ?? this.allies[0]
        : this.allies[0];
    if (!target) return;

    this.rings.push({
      x: target.x,
      y: target.y,
      maxR: greatSuccess ? 58 : 40,
      color: greatSuccess ? '#ffd43b' : '#66d9e8',
      lineWidth: greatSuccess ? 2.6 : 1.8,
      life: 0.42,
      maxLife: 0.42
    });
    this.spawnMicroParticles(
      target.x,
      target.y - 10,
      greatSuccess ? '#ffe066' : '#74c0fc',
      'star',
      greatSuccess ? 9 : 5
    );
    if (greatSuccess) {
      this.tags.push({
        x: target.x,
        y: target.y - 36,
        vy: -26,
        text: '✨ +2강 대성공!',
        color: '#ffe066',
        isEmphasis: true,
        life: 1.1,
        maxLife: 1.1
      });
    }
  }

  /**
   * 플레이어 유일 수동 액티브: ⚡ 파티 각성 · 긴급회피 (Space)
   */
  public triggerPartyAwakenDodge(): boolean {
    if (this.awakenCd > 0 || this.wipeRecoverTimer > 0) return false;
    const save = this.getSave();
    const maxCd = save.relics.includes('vernier_thruster') ? 6.8 : 9.0;

    this.awakenCd = maxCd;
    this.awakenTimer = 5.0;
    this.sound.playDodge(false);
    this.sound.playSkill(2);

    for (const a of this.allies) {
      if (!a.alive) continue;
      this.afterImages.push({
        x: a.x,
        y: a.y,
        radius: 20,
        color: '#66d9e8',
        life: 0.36,
        maxLife: 0.36
      });

      // 보스 장판이 있으면 안전 방향으로 기동 이탈
      const boss = this.enemies.find((e) => e.telegraphTimer > 0);
      if (boss) {
        const dx = a.x - boss.x;
        const dy = a.y - boss.y;
        const dist = Math.hypot(dx, dy) || 1;
        a.x = this.clampX(a.x + (dx / dist) * 86);
        a.y = this.clampY(a.y + (dy / dist) * 72);
      } else {
        a.x = this.clampX(a.x - 36);
      }

      a.invulnTimer = 1.05;
      a.shield = Math.max(a.shield, Math.round(a.maxHp * 0.24));
      a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.16));

      this.spawnMicroParticles(a.x, a.y, '#66d9e8', 'gn', 6);
      this.rings.push({
        x: a.x,
        y: a.y,
        maxR: 38,
        color: '#ffe066',
        lineWidth: 2,
        life: 0.32,
        maxLife: 0.32
      });
    }

    this.tags.push({
      x: this.logicalW * 0.35,
      y: 96,
      vy: -16,
      text: '⚡ 아스트라 파티 각성 · 무적 회피!',
      color: '#ffe066',
      isEmphasis: true,
      life: 1.05,
      maxLife: 1.05
    });
    return true;
  }

  public update(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.time += dt;

    if (this.awakenCd > 0) this.awakenCd = Math.max(0, this.awakenCd - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    const save = this.getSave();
    // 유물 선택 모달이 열려 있을 때는 전장을 일시 대기시켜 여유롭게 고를 수 있게 함
    if (save.pendingRelicChoices && save.pendingRelicChoices.length > 0) {
      this.updateVfx(dt);
      return;
    }

    const steps = save.battleSpeed || 1;
    for (let s = 0; s < steps; s++) {
      this.stepSimulation(dt);
    }
  }

  private stepSimulation(dt: number): void {
    if (this.awakenTimer > 0) this.awakenTimer = Math.max(0, this.awakenTimer - dt);
    if (this.sanctuaryTimer > 0) this.sanctuaryTimer = Math.max(0, this.sanctuaryTimer - dt);

    this.updateVfx(dt);

    if (this.wipeRecoverTimer > 0) {
      this.wipeRecoverTimer -= dt;
      if (this.wipeRecoverTimer <= 0) {
        // 보스전에서 전멸 시 자동 등반이 켜져 있으면 같은 층 01이나 직전 안전 구간에서 재정비
        const retryStage =
          this.currentStage > 1 && this.getSave().autoAdvance
            ? Math.max(1, this.currentStage - 1)
            : this.currentStage;
        this.enterStage(this.currentFloor, retryStage);
      }
      return;
    }

    if (this.stageTransitionTimer > 0) {
      this.stageTransitionTimer -= dt;
      if (this.stageTransitionTimer <= 0) {
        const save = this.getSave();
        if (save.autoAdvance) {
          if (this.currentStage < 5) {
            this.enterStage(this.currentFloor, this.currentStage + 1);
          } else {
            save.selectedFloor = this.currentFloor + 1;
            this.enterStage(this.currentFloor + 1, 1);
          }
        } else {
          this.enterStage(this.currentFloor, this.currentStage);
        }
      }
      return;
    }

    const save = this.getSave();
    const summary = computePartyStats(
      save,
      this.awakenTimer > 0,
      this.sanctuaryTimer > 0
    );
    const hasHolyPulse = save.relics.includes('holy_pulse');

    // 아군 행동 루프
    const livingAllies = this.allies.filter((a) => a.alive);
    if (livingAllies.length === 0) {
      this.wipeRecoverTimer = 1.4;
      this.showBanner(
        '전열 재정비 중...',
        '강화·보석을 점검하세요! 잠시 후 자동 재출격합니다.',
        'defeat',
        1.35
      );
      return;
    }

    for (const ally of livingAllies) {
      const mStats = summary.members[ally.slotIndex];
      if (!mStats) continue;

      if (ally.invulnTimer > 0) ally.invulnTimer = Math.max(0, ally.invulnTimer - dt);
      if (ally.swingTimer > 0) ally.swingTimer = Math.max(0, ally.swingTimer - dt);
      if (ally.atkCooldown > 0) ally.atkCooldown = Math.max(0, ally.atkCooldown - dt);
      if (ally.specialCooldown > 0) ally.specialCooldown = Math.max(0, ally.specialCooldown - dt);
      if (ally.funnelCooldown > 0) ally.funnelCooldown = Math.max(0, ally.funnelCooldown - dt);

      if (hasHolyPulse && ally.hp < ally.maxHp) {
        ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.035 * dt);
      }

      this.runAllyTacticalAI(ally, mStats, summary, dt);
    }

    // 적군 행동 루프
    for (const enemy of this.enemies) {
      if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 5);
      if (enemy.chillTimer > 0) enemy.chillTimer = Math.max(0, enemy.chillTimer - dt);
      if (enemy.comboIcd > 0) enemy.comboIcd = Math.max(0, enemy.comboIcd - dt);

      this.runEnemyAI(enemy, livingAllies, summary, dt);
    }

    // 죽은 적 정리 및 보상 지급
    this.cleanupDefeatedEnemies();

    // 스테이지 클리어 판정
    if (this.enemies.length === 0 && this.stageTransitionTimer <= 0) {
      const clearedFloorBoss = this.currentStage === 5;
      this.sound.playVictory();
      this.onStageClear(this.currentFloor, this.currentStage, clearedFloorBoss);
      this.showBanner(
        clearedFloorBoss
          ? `👑 ${this.currentFloor}층 정복 완료!`
          : `✨ ${formatStageCode(this.currentFloor, this.currentStage)} 클리어`,
        this.getSave().autoAdvance ? '다음 구간으로 진군합니다' : '현재 구간 반복 토벌 중',
        'victory',
        0.85
      );
      this.stageTransitionTimer = 0.78;
    }
  }

  private runAllyTacticalAI(
    ally: LiveAllyUnit,
    stats: MemberComputedStats,
    summary: PartyComputedSummary,
    dt: number
  ): void {
    if (this.enemies.length === 0) return;

    // 1) 프리스트 전용 아군 자동 치유 & 보호막 축복
    if (stats.classMeta.id === 'priest' && ally.specialCooldown <= 0) {
      const living = this.allies.filter((a) => a.alive);
      const injured = [...living].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      const save = this.getSave();
      const runeAmp =
        (save.relics.includes('rune_amp') ? 1.35 : 1) *
        (summary.synergies.some((s) => s.id === 'trinity') ? 1.35 : 1);

      const emeraldMult =
        stats.runeMeta?.id === 'emerald'
          ? 1 + ([0.25, 0.45, 0.7][Math.max(0, stats.runeLevel - 1)] ?? 0.25) * runeAmp
          : 1;
      const diamondMult =
        stats.runeMeta?.id === 'diamond'
          ? 1 + ([0.3, 0.55, 0.85][Math.max(0, stats.runeLevel - 1)] ?? 0.3) * runeAmp
          : 1;

      if (injured && injured.hp < injured.maxHp * 0.86) {
        const healAmt = Math.round((stats.atk * 2.1 + injured.maxHp * 0.14) * emeraldMult);
        const actualHeal = Math.min(injured.maxHp - injured.hp, healAmt);
        injured.hp += actualHeal;
        ally.supportDone += Math.max(actualHeal, Math.round(healAmt * 0.5));
        ally.specialCooldown = Math.max(1.3, 2.4 / Math.max(0.8, stats.atkSpeed * 0.85));
        ally.swingTimer = 0.22;

        this.shots.push({
          fromX: ally.x,
          fromY: ally.y - 10,
          toX: injured.x,
          toY: injured.y - 6,
          color: '#69db7c',
          coreColor: '#ffffff',
          width: 2.6,
          life: 0.22,
          maxLife: 0.22,
          kind: 'holy'
        });
        this.rings.push({
          x: injured.x,
          y: injured.y,
          maxR: 30,
          color: '#69db7c',
          lineWidth: 1.8,
          life: 0.3,
          maxLife: 0.3
        });
        this.tags.push({
          x: injured.x,
          y: injured.y - 28,
          vy: -20,
          text: `+${healAmt}`,
          color: '#69db7c',
          life: 0.65,
          maxLife: 0.65
        });
        this.triggerSanctuaryIfActive(summary);
      } else {
        // 전원 체력이 양호할 때는 파티 전체 성광 보호막 부여
        const shieldAmt = Math.round(stats.atk * 1.35 * diamondMult);
        for (const member of living) {
          member.shield = Math.min(
            Math.round(member.maxHp * 0.6),
            member.shield + shieldAmt
          );
        }
        ally.supportDone += shieldAmt * living.length;
        ally.specialCooldown = 3.4;
        this.rings.push({
          x: ally.x,
          y: ally.y,
          maxR: 52,
          color: '#ffe066',
          lineWidth: 1.8,
          life: 0.34,
          maxLife: 0.34
        });
        this.triggerSanctuaryIfActive(summary);
      }
    }

    // 2) 가디언 전용 자가 방벽 펄스
    if (stats.classMeta.id === 'guardian' && ally.specialCooldown <= 0) {
      const barrier = Math.round(ally.maxHp * 0.18);
      ally.shield = Math.min(Math.round(ally.maxHp * 0.65), ally.shield + barrier);
      ally.supportDone += barrier;
      ally.specialCooldown = 4.5;
      this.rings.push({
        x: ally.x,
        y: ally.y,
        maxR: 34,
        color: '#67b7ff',
        lineWidth: 1.8,
        life: 0.28,
        maxLife: 0.28
      });
    }

    // 3) 타겟 선정 및 이동
    const target = this.pickTargetForAlly(ally, stats);
    if (!target) return;

    const dx = target.x - ally.x;
    const dy = target.y - ally.y;
    const dist = Math.hypot(dx, dy) || 1;
    ally.facingLeft = dx < -4;

    const isRanged = stats.range > 120;
    if (dist > stats.range * 0.92) {
      ally.x = this.clampX(ally.x + (dx / dist) * stats.moveSpeed * dt);
      ally.y = this.clampY(ally.y + (dy / dist) * stats.moveSpeed * dt);
    } else if (isRanged && dist < 92) {
      // 원거리 직업 안전 거리 유지
      ally.x = this.clampX(ally.x - (dx / dist) * stats.moveSpeed * 0.72 * dt);
      ally.y = this.clampY(ally.y - (dy / dist) * stats.moveSpeed * 0.45 * dt);
    }

    // 아군 간 겹침 방지 소프트 분리
    for (const other of this.allies) {
      if (!other.alive || other.slotIndex === ally.slotIndex) continue;
      const odx = ally.x - other.x;
      const ody = ally.y - other.y;
      const od = Math.hypot(odx, ody);
      if (od > 0 && od < 42) {
        const push = ((42 - od) / 42) * 55 * dt;
        ally.x = this.clampX(ally.x + (odx / od) * push);
        ally.y = this.clampY(ally.y + (ody / od) * push);
      }
    }

    // 4) +16 신화 등급 건담 핀 판넬 비트 자동 지원 사격
    if (stats.weaponTier.tier >= 6 && ally.funnelCooldown <= 0) {
      ally.funnelCooldown = 1.25;
      const fxCol = stats.runeMeta ? stats.runeMeta.color : '#38bdf8';
      this.shots.push({
        fromX: ally.x,
        fromY: ally.y - 22,
        toX: target.x,
        toY: target.y - 4,
        color: fxCol,
        coreColor: '#ffffff',
        width: 2.0,
        life: 0.16,
        maxLife: 0.16,
        kind: 'funnel'
      });
      this.applyDamageToEnemy(ally, stats, summary, target, 0.62, false);
    }

    // 5) 기본 무기 공격 실행
    if (dist <= stats.range + 12 && ally.atkCooldown <= 0) {
      ally.atkCooldown = 1 / Math.max(0.4, stats.atkSpeed);
      ally.swingTimer = 0.22;
      this.executeClassAttack(ally, stats, summary, target);

      // 잔상 트윈 드라이브 유물 보유 시 20% 추가 연격
      if (this.getSave().relics.includes('twin_strike') && Math.random() < 0.2) {
        this.executeClassAttack(ally, stats, summary, target, 0.65);
      }
    }
  }

  private executeClassAttack(
    ally: LiveAllyUnit,
    stats: MemberComputedStats,
    summary: PartyComputedSummary,
    target: LiveEnemyUnit,
    powerScale = 1
  ): void {
    const clsId = stats.classMeta.id;
    const fxColor = stats.runeMeta
      ? stats.runeMeta.color
      : stats.weaponTier.tier >= 1
        ? stats.weaponTier.primaryColor
        : stats.classMeta.color;

    this.sound.playSlash(Math.min(4, stats.weaponTier.tier));

    if (clsId === 'guardian') {
      const ang = Math.atan2(target.y - ally.y, target.x - ally.x);
      this.slashes.push({
        x: ally.x,
        y: ally.y,
        angle: ang,
        radius: 44,
        spread: 1.75,
        color: fxColor,
        life: 0.2,
        maxLife: 0.2
      });
      // 전방 근접 범위 내 최대 3기 동시 베기
      let hitCount = 0;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - target.x, e.y - target.y) <= 58) {
          this.applyDamageToEnemy(ally, stats, summary, e, powerScale, true);
          hitCount++;
          if (hitCount >= 3) break;
        }
      }
      return;
    }

    if (clsId === 'assassin') {
      const ang = Math.atan2(target.y - ally.y, target.x - ally.x);
      this.slashes.push({
        x: ally.x + Math.cos(ang) * 8,
        y: ally.y + Math.sin(ang) * 8,
        angle: ang,
        radius: 36,
        spread: 1.45,
        color: fxColor,
        life: 0.18,
        maxLife: 0.18,
        isTwin: true
      });
      // 고속 2연타
      this.applyDamageToEnemy(ally, stats, summary, target, 0.58 * powerScale, true);
      if (target.hp > 0) {
        this.applyDamageToEnemy(ally, stats, summary, target, 0.58 * powerScale, false);
      }
      return;
    }

    if (clsId === 'ranger') {
      this.shots.push({
        fromX: ally.x + (ally.facingLeft ? -14 : 14),
        fromY: ally.y - 4,
        toX: target.x,
        toY: target.y - 4,
        color: fxColor,
        coreColor: '#ffffff',
        width: 2.6,
        life: 0.15,
        maxLife: 0.15,
        kind: 'arrow'
      });
      this.applyDamageToEnemy(ally, stats, summary, target, 1.05 * powerScale, true);

      // +4강 이상 관통 빔 애로우: 직선 근처 추가 적 1기 관통 타격
      if (stats.weaponTier.tier >= 2) {
        const behind = this.enemies.find(
          (e) =>
            e.id !== target.id &&
            e.hp > 0 &&
            Math.hypot(e.x - target.x, e.y - target.y) <= 68
        );
        if (behind) {
          this.applyDamageToEnemy(ally, stats, summary, behind, 0.65 * powerScale, false);
        }
      }
      return;
    }

    if (clsId === 'sorcerer') {
      this.shots.push({
        fromX: ally.x,
        fromY: ally.y - 12,
        toX: target.x,
        toY: target.y - 4,
        color: fxColor,
        coreColor: '#ffffff',
        width: 3.0,
        life: 0.2,
        maxLife: 0.2,
        kind: 'orb'
      });
      this.rings.push({
        x: target.x,
        y: target.y,
        maxR: 54,
        color: fxColor,
        lineWidth: 1.7,
        life: 0.24,
        maxLife: 0.24
      });
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - target.x, e.y - target.y);
        if (d <= 62) {
          const splashMult = e.id === target.id ? 1.0 : 0.72;
          this.applyDamageToEnemy(ally, stats, summary, e, splashMult * powerScale, e.id === target.id);
        }
      }
      return;
    }

    // priest 기본 성광탄
    this.shots.push({
      fromX: ally.x,
      fromY: ally.y - 10,
      toX: target.x,
      toY: target.y - 4,
      color: fxColor,
      coreColor: '#ffffff',
      width: 2.4,
      life: 0.18,
      maxLife: 0.18,
      kind: 'holy'
    });
    this.applyDamageToEnemy(ally, stats, summary, target, 0.92 * powerScale, true);
  }

  private applyDamageToEnemy(
    ally: LiveAllyUnit,
    stats: MemberComputedStats,
    summary: PartyComputedSummary,
    enemy: LiveEnemyUnit,
    skillMult: number,
    allowRuneProc: boolean
  ): void {
    if (enemy.hp <= 0) return;

    const save = this.getSave();
    const isBoss = enemy.role === 'midboss' || enemy.role === 'floorboss';
    const isCrit = Math.random() * 100 < stats.critChance;

    let dmg = stats.atk * skillMult * (isCrit ? stats.critMult : 1) * (isBoss ? stats.bossDmgMult : 1);

    const runeId = stats.runeMeta?.id ?? null;
    const rIdx = Math.max(0, Math.min(2, stats.runeLevel - 1));
    const runeAmp =
      (save.relics.includes('rune_amp') ? 1.35 : 1) *
      (summary.synergies.some((s) => s.id === 'trinity') ? 1.35 : 1);
    const comboAmp = save.relics.includes('combo_core') ? 1.5 : 1.0;

    // 1) 원소 연쇄 콤보 판정: 빙결된 적에게 루비(융해) 또는 토파즈(초전도) 적중!
    let comboTag: { text: string; color: string } | null = null;

    if (
      allowRuneProc &&
      runeId === 'ruby' &&
      enemy.chillTimer > 0 &&
      enemy.comboIcd <= 0 &&
      summary.synergies.some((s) => s.id === 'melt')
    ) {
      dmg *= 1.8 * (comboAmp > 1 ? 1.2 : 1);
      enemy.chillTimer = 0;
      enemy.comboIcd = 0.85;
      comboTag = { text: '💥융해!', color: '#ff6b6b' };
      this.rings.push({
        x: enemy.x,
        y: enemy.y,
        maxR: 48,
        color: '#ff6b6b',
        lineWidth: 2.2,
        life: 0.28,
        maxLife: 0.28
      });
    } else if (
      allowRuneProc &&
      runeId === 'topaz' &&
      enemy.chillTimer > 0 &&
      enemy.comboIcd <= 0 &&
      summary.synergies.some((s) => s.id === 'superconduct')
    ) {
      enemy.comboIcd = 0.85;
      const shockDmg = Math.round(stats.atk * 0.85 * comboAmp);
      comboTag = { text: '⚡초전도!', color: '#66d9e8' };
      this.rings.push({
        x: enemy.x,
        y: enemy.y,
        maxR: 66,
        color: '#66d9e8',
        lineWidth: 2.2,
        life: 0.3,
        maxLife: 0.3
      });
      for (const near of this.enemies) {
        if (near.hp > 0 && Math.hypot(near.x - enemy.x, near.y - enemy.y) <= 68) {
          near.hp -= shockDmg;
          ally.damageDealt += shockDmg;
        }
      }
    }

    // 2) 성광 다이아 방어 무시 신성 추가타
    if (allowRuneProc && runeId === 'diamond' && stats.runeLevel > 0) {
      const holyPct = ([0.15, 0.28, 0.45][rIdx] ?? 0.15) * runeAmp;
      dmg += stats.atk * holyPct;
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    enemy.hp -= finalDmg;
    enemy.hitFlash = 1;
    ally.damageDealt += finalDmg;

    const hitColor = stats.runeMeta
      ? stats.runeMeta.color
      : isCrit
        ? '#ffe066'
        : '#f8fafc';

    this.spawnMicroParticles(
      enemy.x,
      enemy.y - 6,
      hitColor,
      runeId === 'sapphire'
        ? 'snow'
        : runeId === 'emerald'
          ? 'gn'
          : runeId === 'ruby'
            ? 'ember'
            : 'star',
      isCrit ? 4 : 2
    );

    if (comboTag) {
      this.tags.push({
        x: enemy.x,
        y: enemy.y - 34,
        vy: -24,
        text: `${comboTag.text} ${finalDmg.toLocaleString()}`,
        color: comboTag.color,
        isEmphasis: true,
        life: 0.72,
        maxLife: 0.72
      });
    } else if (isCrit || this.tags.length < 18) {
      this.tags.push({
        x: enemy.x + (Math.random() * 12 - 6),
        y: enemy.y - 22,
        vy: -18,
        text: isCrit ? `✦${finalDmg.toLocaleString()}` : `${finalDmg.toLocaleString()}`,
        color: isCrit ? '#ffe066' : '#e9ecef',
        isEmphasis: isCrit,
        life: 0.52,
        maxLife: 0.52
      });
    }

    // 3) 보석 고유 온히트 효과
    if (!allowRuneProc || !runeId || stats.runeLevel <= 0) return;

    if (runeId === 'sapphire') {
      enemy.chillTimer = 2.6;
      enemy.chillSlowPct = [0.25, 0.35, 0.45][rIdx] ?? 0.25;
    } else if (runeId === 'ruby') {
      const procChance = ([0.3, 0.35, 0.4][rIdx] ?? 0.3) * Math.min(1.5, runeAmp);
      if (Math.random() < procChance) {
        const blastDmg = Math.round(stats.atk * ([0.48, 0.68, 0.92][rIdx] ?? 0.48) * runeAmp);
        this.rings.push({
          x: enemy.x,
          y: enemy.y,
          maxR: 54,
          color: '#ff4d6d',
          lineWidth: 1.8,
          life: 0.24,
          maxLife: 0.24
        });
        for (const near of this.enemies) {
          if (near.hp > 0 && Math.hypot(near.x - enemy.x, near.y - enemy.y) <= 56) {
            near.hp -= blastDmg;
            ally.damageDealt += blastDmg;
          }
        }
      }
    } else if (runeId === 'topaz') {
      const procChance = 0.34 * Math.min(1.5, runeAmp);
      if (Math.random() < procChance) {
        const maxTargets = rIdx >= 1 ? 3 : 2;
        const chainDmg = Math.round(stats.atk * ([0.52, 0.72, 0.96][rIdx] ?? 0.52) * runeAmp);
        const candidates = this.enemies
          .filter((e) => e.id !== enemy.id && e.hp > 0)
          .sort(
            (a, b) =>
              Math.hypot(a.x - enemy.x, a.y - enemy.y) -
              Math.hypot(b.x - enemy.x, b.y - enemy.y)
          )
          .slice(0, maxTargets);

        let prevX = enemy.x;
        let prevY = enemy.y;
        for (const c of candidates) {
          c.hp -= chainDmg;
          c.hitFlash = 0.8;
          ally.damageDealt += chainDmg;
          this.shots.push({
            fromX: prevX,
            fromY: prevY,
            toX: c.x,
            toY: c.y,
            color: '#ffd43b',
            coreColor: '#ffffff',
            width: 1.8,
            life: 0.18,
            maxLife: 0.18,
            kind: 'lightning'
          });
          prevX = c.x;
          prevY = c.y;
        }
      }
    } else if (runeId === 'emerald') {
      const living = this.allies.filter((a) => a.alive);
      const lowest = [...living].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (lowest && lowest.hp < lowest.maxHp) {
        const leech = Math.max(
          2,
          Math.round(finalDmg * ([0.07, 0.11, 0.16][rIdx] ?? 0.07) * runeAmp)
        );
        const actual = Math.min(lowest.maxHp - lowest.hp, leech);
        lowest.hp += actual;
        ally.supportDone += actual;
        this.triggerSanctuaryIfActive(summary);
      }
    }
  }

  private triggerSanctuaryIfActive(summary: PartyComputedSummary): void {
    if (summary.synergies.some((s) => s.id === 'sanctuary')) {
      this.sanctuaryTimer = 3.0;
    }
  }

  private runEnemyAI(
    enemy: LiveEnemyUnit,
    livingAllies: LiveAllyUnit[],
    summary: PartyComputedSummary,
    dt: number
  ): void {
    if (enemy.hp <= 0 || livingAllies.length === 0) return;
    const slowMult = enemy.chillTimer > 0 ? 1 - enemy.chillSlowPct : 1;

    // 보스 원형 강타 차징 처리
    if (enemy.telegraphTimer > 0) {
      enemy.telegraphTimer -= dt * slowMult;
      if (enemy.telegraphTimer <= 0) {
        const r = enemy.archetype.aoeRadius ?? 118;
        this.rings.push({
          x: enemy.x,
          y: enemy.y,
          maxR: r,
          color: '#ff4d6d',
          lineWidth: 2.8,
          life: 0.34,
          maxLife: 0.34
        });
        for (const ally of livingAllies) {
          if (Math.hypot(ally.x - enemy.x, ally.y - enemy.y) <= r) {
            this.damageAlly(ally, summary.members[ally.slotIndex], Math.round(enemy.atk * 1.85));
          }
        }
      }
      return;
    }

    // 어그로 가중치(가디언 우선 타겟) 반영 타겟 선택
    let chosen = livingAllies[0];
    let bestScore = Infinity;
    for (const a of livingAllies) {
      const m = summary.members[a.slotIndex];
      const taunt = m ? m.classMeta.tauntWeight : 1;
      const score = Math.hypot(a.x - enemy.x, a.y - enemy.y) / taunt;
      if (score < bestScore) {
        bestScore = score;
        chosen = a;
      }
    }

    const dx = chosen.x - enemy.x;
    const dy = chosen.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const atkRange = enemy.archetype.isRanged ? 195 : 54;

    if (enemy.archetype.hasHeavySkill) {
      enemy.heavyCooldown -= dt * slowMult;
      if (enemy.heavyCooldown <= 0 && dist <= (enemy.archetype.aoeRadius ?? 118)) {
        enemy.telegraphDuration = 1.45;
        enemy.telegraphTimer = 1.45;
        enemy.heavyCooldown = 6.2;
        this.sound.playBossWarning(enemy.role === 'floorboss');
        return;
      }
    }

    if (dist > atkRange) {
      enemy.x = this.clampX(enemy.x + (dx / dist) * enemy.archetype.speed * slowMult * dt);
      enemy.y = this.clampY(enemy.y + (dy / dist) * enemy.archetype.speed * slowMult * dt);
    } else {
      enemy.atkTimer -= dt * slowMult;
      if (enemy.atkTimer <= 0) {
        enemy.atkTimer = 1.25;
        if (enemy.archetype.isRanged) {
          this.shots.push({
            fromX: enemy.x,
            fromY: enemy.y - 4,
            toX: chosen.x,
            toY: chosen.y - 4,
            color: '#ff6b6b',
            coreColor: '#ffe3e8',
            width: 2.0,
            life: 0.18,
            maxLife: 0.18,
            kind: 'arrow'
          });
        }
        this.damageAlly(chosen, summary.members[chosen.slotIndex], enemy.atk);
      }
    }
  }

  private damageAlly(
    ally: LiveAllyUnit,
    stats: MemberComputedStats | undefined,
    rawDmg: number
  ): void {
    if (!ally.alive || ally.invulnTimer > 0) return;

    const dodgeChance = stats?.dodgeChance ?? 8;
    if (Math.random() * 100 < dodgeChance) {
      this.afterImages.push({
        x: ally.x,
        y: ally.y,
        radius: 19,
        color: '#66d9e8',
        life: 0.24,
        maxLife: 0.24
      });
      this.tags.push({
        x: ally.x,
        y: ally.y - 26,
        vy: -18,
        text: '회피!',
        color: '#66d9e8',
        life: 0.48,
        maxLife: 0.48
      });
      return;
    }

    const def = stats?.def ?? 10;
    const reduced = Math.max(1, Math.round(rawDmg * (100 / (100 + def * 1.4))));

    let remain = reduced;
    if (ally.shield > 0) {
      const absorbed = Math.min(ally.shield, remain);
      ally.shield -= absorbed;
      remain -= absorbed;
    }

    if (remain > 0) {
      ally.hp = Math.max(0, ally.hp - remain);
      if (ally.hp <= 0) {
        ally.alive = false;
      }
    }
  }

  private pickTargetForAlly(
    ally: LiveAllyUnit,
    stats: MemberComputedStats
  ): LiveEnemyUnit | null {
    const aliveEnemies = this.enemies.filter((e) => e.hp > 0);
    if (aliveEnemies.length === 0) return null;

    if (stats.classMeta.id === 'sorcerer') {
      // 적 밀집도가 높은 적 우선
      let best = aliveEnemies[0];
      let bestCluster = -1;
      for (const cand of aliveEnemies) {
        let count = 0;
        for (const other of aliveEnemies) {
          if (Math.hypot(other.x - cand.x, other.y - cand.y) <= 68) count++;
        }
        if (count > bestCluster) {
          bestCluster = count;
          best = cand;
        }
      }
      return best;
    }

    let nearest = aliveEnemies[0];
    let minD = Infinity;
    for (const e of aliveEnemies) {
      const d = Math.hypot(e.x - ally.x, e.y - ally.y);
      if (d < minD) {
        minD = d;
        nearest = e;
      }
    }
    return nearest;
  }

  private spawnStageEnemies(): void {
    this.enemies = [];
    const theme = getFloorTheme(this.currentFloor);
    const scaling = getStageEnemyScaling(this.currentFloor, this.currentStage);
    this.stageRole = scaling.role;

    const spawnRight = (
      arch: EnemyArchetype,
      role: StageRole,
      x: number,
      y: number
    ) => {
      const maxHp = Math.round(scaling.baseHp * arch.hpMult);
      const atk = Math.round(scaling.baseAtk * arch.atkMult);
      const goldMult = role === 'floorboss' ? 4.8 : role === 'midboss' ? 2.8 : 1.0;

      this.enemies.push({
        id: this.nextEnemyId++,
        x,
        y,
        hp: maxHp,
        maxHp,
        atk,
        role,
        archetype: arch,
        atkTimer: 0.7 + Math.random() * 0.5,
        heavyCooldown: 2.8,
        telegraphTimer: 0,
        telegraphDuration: 1.45,
        hitFlash: 0,
        chillTimer: 0,
        chillSlowPct: 0,
        comboIcd: 0,
        goldReward: Math.round(scaling.goldBase * goldMult),
        stoneChance: role === 'normal' ? scaling.stoneChance : 1.0
      });
    };

    for (let i = 0; i < scaling.minionCount; i++) {
      const arch = theme.minions[i % theme.minions.length];
      const rx = 565 + (i % 3) * 72 + Math.random() * 24;
      const ry = 115 + ((i * 82) % 300) + (Math.random() * 24 - 12);
      spawnRight(arch, 'normal', this.clampX(rx), this.clampY(ry));
    }

    if (scaling.role === 'midboss') {
      spawnRight(theme.midBoss, 'midboss', 725, 268);
      this.showBanner(
        `💀 중간보스 출현: ${theme.midBoss.name}`,
        '원형 강타 예고 시 [SPACE] 파티 각성·회피를 활용하세요',
        'warning',
        1.8
      );
    } else if (scaling.role === 'floorboss') {
      spawnRight(theme.floorBoss, 'floorboss', 738, 268);
      this.showBanner(
        `👑 ${this.currentFloor}층 보스: ${theme.floorBoss.name}`,
        '최초 토벌 시 전술 코어 유물 카드 3택 보상 획득!',
        'boss',
        2.1
      );
    }

    this.totalStageEnemies = this.enemies.length;
  }

  private cleanupDefeatedEnemies(): void {
    const save = this.getSave();
    const rewardMult = save.relics.includes('gold_drone') ? 1.32 : 1.0;
    const survivors: LiveEnemyUnit[] = [];

    for (const e of this.enemies) {
      if (e.hp > 0) {
        survivors.push(e);
        continue;
      }

      const goldGain = Math.max(1, Math.round(e.goldReward * rewardMult));
      let stoneGain = 0;
      if (e.role === 'floorboss') {
        stoneGain = Math.round(2 * rewardMult);
      } else if (e.role === 'midboss') {
        stoneGain = 1;
      } else if (Math.random() < e.stoneChance * rewardMult) {
        stoneGain = 1;
      }

      this.sessionGold += goldGain;
      this.sessionStones += stoneGain;
      this.onReward(goldGain, stoneGain);

      this.spawnMicroParticles(e.x, e.y, '#ffe066', 'star', e.role === 'normal' ? 4 : 8);
    }

    this.enemies = survivors;
  }

  private spawnMicroParticles(
    x: number,
    y: number,
    color: string,
    shape: MicroParticleFx['shape'],
    count: number
  ): void {
    if (this.particles.length > 75) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 54;
      const life = 0.28 + Math.random() * 0.22;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        size: shape === 'star' ? 4.2 : 2.6,
        color,
        shape,
        life,
        maxLife: life
      });
    }
  }

  private updateVfx(dt: number): void {
    this.slashes = this.slashes.filter((s) => {
      s.life -= dt;
      return s.life > 0;
    });
    this.shots = this.shots.filter((s) => {
      s.life -= dt;
      return s.life > 0;
    });
    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      return r.life > 0;
    });
    this.afterImages = this.afterImages.filter((a) => {
      a.life -= dt;
      return a.life > 0;
    });
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0;
    });
    this.tags = this.tags.filter((t) => {
      t.y += t.vy * dt;
      t.life -= dt;
      return t.life > 0;
    });
  }

  private clearVfx(): void {
    this.slashes = [];
    this.shots = [];
    this.rings = [];
    this.particles = [];
    this.afterImages = [];
    this.tags = [];
  }

  private showBanner(
    title: string,
    sub: string,
    type: CombatSnapshot['bossInfo'] extends null ? never : typeof this.bannerType,
    duration: number
  ): void {
    this.bannerText = title;
    this.bannerSubtext = sub;
    this.bannerType = type;
    this.bannerTimer = duration;
  }

  private clampX(x: number): number {
    return Math.max(44, Math.min(this.logicalW - 44, x));
  }

  private clampY(y: number): number {
    return Math.max(82, Math.min(this.logicalH - 36, y));
  }

  public render(): void {
    const save = this.getSave();
    const partySummary = computePartyStats(
      save,
      this.awakenTimer > 0,
      this.sanctuaryTimer > 0
    );

    // 1) 좌측 상단 3인 스쿼드 제련 쇼케이스 캔버스
    drawSquadShowcaseCanvas(this.showcaseCtx, {
      w: this.showcaseW,
      h: this.showcaseH,
      time: this.time,
      partySummary,
      previewTier: this.previewTier,
      selectedSlot: this.selectedForgeSlot,
      tiers: VISUAL_TIERS
    });

    // 2) 우측 메인 다크 석판 탑뷰 아레나 캔버스
    const theme = getFloorTheme(this.currentFloor);
    const allyRenders: ArenaAllyRender[] = this.allies
      .filter((a) => a.alive)
      .map((a) => ({
        slotIndex: a.slotIndex,
        x: a.x,
        y: a.y,
        hp: a.hp,
        maxHp: a.maxHp,
        shield: a.shield,
        facingLeft: a.facingLeft,
        swingProgress: a.swingTimer > 0 ? a.swingTimer / 0.22 : 0,
        isDashing: a.invulnTimer > 0.5,
        stats: partySummary.members[a.slotIndex]
      }));

    const enemyRenders: ArenaEnemyRender[] = this.enemies.map((e) => ({
      id: e.id,
      x: e.x,
      y: e.y,
      hp: e.hp,
      maxHp: e.maxHp,
      role: e.role,
      archetype: e.archetype,
      hitFlash: e.hitFlash,
      chillTimer: e.chillTimer,
      telegraphProgress:
        e.telegraphTimer > 0 ? 1 - e.telegraphTimer / e.telegraphDuration : 0
    }));

    drawSquadArenaCanvas(this.arenaCtx, {
      w: this.logicalW,
      h: this.logicalH,
      time: this.time,
      theme,
      stage: this.currentStage,
      remainingEnemies: this.enemies.length,
      totalEnemies: this.totalStageEnemies,
      partySummary,
      allies: allyRenders,
      enemies: enemyRenders,
      slashes: this.slashes,
      shots: this.shots,
      rings: this.rings,
      particles: this.particles,
      afterImages: this.afterImages,
      tags: this.tags,
      awakenActive: this.awakenTimer > 0,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerType: this.bannerType
    });
  }

  public getSnapshot(): CombatSnapshot {
    const save = this.getSave();
    const summary = computePartyStats(
      save,
      this.awakenTimer > 0,
      this.sanctuaryTimer > 0
    );
    const boss = this.enemies.find(
      (e) => e.role === 'floorboss' || e.role === 'midboss'
    );
    const dangerAlert = this.enemies.some((e) => e.telegraphTimer > 0);
    const awakenMaxCd = save.relics.includes('vernier_thruster') ? 6.8 : 9.0;

    const membersLive = [0, 1, 2].map((i): MemberLiveMeter => {
      const slot = summary.members[i];
      const live = this.allies.find((a) => a.slotIndex === i);
      return {
        slotIndex: i as PartySlotIndex,
        unlocked: slot.unlocked,
        alive: live ? live.alive : false,
        hp: live ? Math.round(live.hp) : slot.maxHp,
        maxHp: live ? Math.round(live.maxHp) : slot.maxHp,
        shield: live ? Math.round(live.shield) : 0,
        damageDealt: live ? Math.round(live.damageDealt) : 0,
        supportDone: live ? Math.round(live.supportDone) : 0
      };
    }) as [MemberLiveMeter, MemberLiveMeter, MemberLiveMeter];

    return {
      floor: this.currentFloor,
      stage: this.currentStage,
      stageCode: formatStageCode(this.currentFloor, this.currentStage),
      stageRole: this.stageRole,
      remainingEnemies: this.enemies.length,
      totalEnemies: this.totalStageEnemies,
      awakenTimer: this.awakenTimer,
      awakenCd: this.awakenCd,
      awakenMaxCd,
      sanctuaryTimer: this.sanctuaryTimer,
      dangerAlert,
      bossInfo: boss
        ? {
            name: boss.archetype.name,
            title: boss.archetype.title ?? '보스',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.round(boss.maxHp),
            isFloorBoss: boss.role === 'floorboss',
            skillName: boss.archetype.heavySkillName,
            telegraphing: boss.telegraphTimer > 0
          }
        : null,
      sessionGold: this.sessionGold,
      sessionStones: this.sessionStones,
      previewTier: this.previewTier,
      selectedForgeSlot: this.selectedForgeSlot,
      membersLive
    };
  }
}
