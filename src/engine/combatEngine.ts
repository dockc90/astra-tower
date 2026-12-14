import { SoundEngine } from '../audio/soundEngine';
import {
  computeHeroStats,
  formatStageCode,
  getFloorTheme,
  getStageEnemyScaling,
  VISUAL_TIERS
} from '../data/gameConfig';
import { ComputedStats, EnemyArchetype, SaveData, StageRole } from '../types';
import {
  AfterImage2D,
  Bolt2D,
  drawBaseCampShowcase,
  drawTopViewWorld,
  FloatingText2D,
  LootOrb2D,
  Particle2D,
  Pillar2D,
  Slash2D,
  WaveProj2D,
  WispShot2D
} from './vfxRenderer';

interface LiveEnemy2D {
  id: number;
  x: number;
  y: number;
  maxHp: number;
  hp: number;
  atk: number;
  archetype: EnemyArchetype;
  role: 'normal' | 'midboss' | 'floorboss';
  facingLeft: boolean;
  atkTimer: number;
  heavyCooldown: number;
  telegraphTimer: number;
  telegraphDuration: number;
  hitFlash: number;
  goldReward: number;
  stoneReward: number;
}

export interface CombatSnapshot {
  mode: 'camp' | 'tower';
  floor: number;
  stage: number; // 1~5
  stageCode: string; // 예: "1층-01", "1층-03 (중간보스)"
  stageRole: StageRole;
  remainingEnemies: number;
  totalEnemies: number;
  heroHp: number;
  heroMaxHp: number;
  overdriveTimer: number;
  manualDodgeCd: number;
  manualDodgeMaxCd: number;
  manualDodgeActive: boolean;
  skillCds: [number, number, number];
  skillMaxCds: [number, number, number];
  potionCharges: number;
  potionMaxCharges: number;
  potionCd: number;
  bossInfo: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    isFloorBoss: boolean;
    telegraphing: boolean;
    skillName?: string;
  } | null;
  dangerAlert: boolean;
  bannerText: string | null;
  bannerSubtext: string | null;
  bannerType: 'normal' | 'warning' | 'boss' | 'victory' | 'defeat';
  sessionGold: number;
  sessionStones: number;
  previewTier: number | null;
  zoomInspect: boolean;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundEngine;
  private getSave: () => SaveData;
  private onReward: (gold: number, stones: number) => void;
  private onProgress: (floor: number, stage: number, clearedFloor: boolean) => void;
  private onReturnCamp: (reason: 'manual' | 'defeat' | 'victory') => void;

  public mode: 'camp' | 'tower' = 'camp';
  public previewTier: number | null = null;
  public drawerOpen = false;
  public zoomInspect = false;

  private viewW = 420;
  private viewH = 760;
  private readonly worldW = 1080;
  private readonly worldH = 1080;
  private camX = 0;
  private camY = 0;

  private time = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  // 타워 진행 상태
  private currentFloor = 1;
  private currentStage = 1;
  private stageRole: StageRole = 'normal';
  private totalStageEnemies = 0;
  private stageTransitionTimer = 0;
  private defeatTimer = 0;
  private sessionGold = 0;
  private sessionStones = 0;

  // 배너 알림
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerType: CombatSnapshot['bannerType'] = 'normal';
  private bannerTimer = 0;

  // 탑뷰 영웅 좌표 & 전투 상태
  private heroX = 680;
  private heroY = 780;
  private heroFacingLeft = false;
  private heroIsMoving = false;
  private lastAttackAngle = 0;
  private heroHp = 200;

  private swingTimer = 0;
  private readonly swingDuration = 0.24;
  private atkCooldown = 0;
  private wispCooldown = 1.0;

  private manualDodgeTimer = 0;
  private autoDodgeAnimTimer = 0;
  private manualDodgeCd = 0;
  private skillCds: [number, number, number] = [0, 0, 0];
  private overdriveTimer = 0;
  private potionCharges = 3;
  private potionCd = 0;

  private campDemoTimer = 1.2;

  private nextEnemyId = 1;
  private enemies: LiveEnemy2D[] = [];
  private slashes: Slash2D[] = [];
  private waves: WaveProj2D[] = [];
  private bolts: Bolt2D[] = [];
  private pillars: Pillar2D[] = [];
  private particles: Particle2D[] = [];
  private afterImages: AfterImage2D[] = [];
  private loots: LootOrb2D[] = [];
  private wisps: WispShot2D[] = [];
  private texts: FloatingText2D[] = [];

  constructor(opts: {
    canvas: HTMLCanvasElement;
    sound: SoundEngine;
    getSave: () => SaveData;
    onReward: (gold: number, stones: number) => void;
    onProgress: (floor: number, stage: number, clearedFloor: boolean) => void;
    onReturnCamp: (reason: 'manual' | 'defeat' | 'victory') => void;
  }) {
    this.canvas = opts.canvas;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('2D Canvas not supported');
    this.ctx = context;
    this.sound = opts.sound;
    this.getSave = opts.getSave;
    this.onReward = opts.onReward;
    this.onProgress = opts.onProgress;
    this.onReturnCamp = opts.onReturnCamp;

    this.resize();
    this.setupCampScene();

    this.canvas.addEventListener('pointerdown', () => {
      if (this.mode === 'camp') {
        this.triggerCampShowcaseBurst();
      }
    });
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = Math.max(300, rect.width);
    this.viewH = Math.max(260, rect.height);
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private getEffectiveStats(): ComputedStats {
    const save = this.getSave();
    const real = computeHeroStats(save, this.overdriveTimer > 0);
    if (this.mode === 'camp' && this.previewTier !== null) {
      const t = VISUAL_TIERS[Math.max(0, Math.min(VISUAL_TIERS.length - 1, this.previewTier))];
      return {
        ...real,
        weaponTier: t,
        armorTier: t,
        ringTier: t
      };
    }
    return real;
  }

  public setupCampScene(): void {
    this.mode = 'camp';
    this.sound.setBgmMode('camp');
    this.enemies = [];
    this.clearVfx();
    this.bannerText = null;
    this.bannerTimer = 0;
    this.overdriveTimer = 0;
    this.defeatTimer = 0;
    this.stageTransitionTimer = 0;

    const stats = computeHeroStats(this.getSave(), false);
    this.heroHp = stats.maxHp;
  }

  public setPreviewTier(tier: number | null): void {
    this.previewTier = tier;
    if (this.mode === 'camp') {
      this.triggerCampShowcaseBurst();
    }
  }

  public toggleZoomInspect(): boolean {
    this.zoomInspect = !this.zoomInspect;
    return this.zoomInspect;
  }

  public triggerCampShowcaseBurst(): void {
    if (this.mode !== 'camp') return;
    const stats = this.getEffectiveStats();
    const wTier = stats.weaponTier;
    const t = wTier.tier;
    this.swingTimer = this.swingDuration;
    this.sound.playSlash(t);

    const cx = this.viewW * 0.5;
    const cy = this.drawerOpen ? this.viewH * 0.28 : this.viewH * 0.52;

    this.slashes.push({
      x: cx,
      y: cy,
      angle: -0.35,
      radius: 68 + t * 10,
      spread: 2.1,
      color: wTier.primaryColor,
      coreColor: '#ffffff',
      thickness: 10 + t * 2,
      life: 0.32,
      maxLife: 0.32
    });

    if (t >= 1) {
      this.slashes.push({
        x: cx,
        y: cy,
        angle: 2.65,
        radius: 58 + t * 9,
        spread: 1.9,
        color: wTier.secondaryColor,
        coreColor: '#ffffff',
        thickness: 8 + t * 1.6,
        life: 0.34,
        maxLife: 0.34
      });
    }

    this.spawnSparks(cx, cy, wTier.primaryColor, 18 + t * 4, 150);

    if (t >= 3) {
      for (let b = 0; b < 3; b++) {
        const ang = (b * Math.PI * 2) / 3 - 0.5;
        this.bolts.push({
          points: [
            { x: cx, y: cy },
            { x: cx + Math.cos(ang) * 55, y: cy + Math.sin(ang) * 45 - 14 },
            { x: cx + Math.cos(ang) * 115, y: cy + Math.sin(ang) * 85 }
          ],
          color: t >= 5 ? '#f43f5e' : '#22d3ee',
          life: 0.28,
          maxLife: 0.28,
          width: 3
        });
      }
    }

    if (t >= 4) {
      this.pillars.push({
        x: cx,
        y: this.drawerOpen ? this.viewH * 0.42 : this.viewH * 0.72,
        width: 58 + (t - 4) * 14,
        color: wTier.primaryColor,
        coreColor: '#ffffff',
        life: 0.42,
        maxLife: 0.42
      });
    }
  }

  public celebrateEnhancement(succeeded: boolean, tierUpName: string | null): void {
    const cx = this.viewW * 0.5;
    const footY = this.drawerOpen ? this.viewH * 0.42 : this.viewH * 0.72;
    if (succeeded) {
      this.pillars.push({
        x: cx,
        y: footY,
        width: tierUpName ? 92 : 56,
        color: tierUpName ? '#f472b6' : '#facc15',
        coreColor: '#ffffff',
        life: 0.7,
        maxLife: 0.7
      });
      this.spawnSparks(cx, footY - 80, '#fde047', 34, 180);
      this.shake(tierUpName ? 8 : 4, 0.26);
      if (tierUpName) {
        this.showBanner(
          `✨ 화려한 이펙트 진화! [${tierUpName}]`,
          '캐릭터의 오라와 무기·마법진 이펙트가 한 단계 진화했습니다!',
          'victory',
          2.4
        );
      }
      this.triggerCampShowcaseBurst();
    } else {
      this.spawnSparks(cx, footY - 70, '#94a3b8', 14, 90);
      this.texts.push({
        x: cx,
        y: footY - 125,
        vy: -28,
        text: '장인의 기운 누적! (+성공률 보너스)',
        color: '#38bdf8',
        scale: 1.0,
        life: 1.0,
        maxLife: 1.0
      });
    }
  }

  // =========================================================
  // 탑뷰(Top-View) 스테이지 입장 및 맵 전역 몬스터 무리 배치
  // =========================================================
  public enterTower(floor: number, startStage = 1): void {
    this.mode = 'tower';
    this.drawerOpen = false;
    this.previewTier = null;
    this.zoomInspect = false;
    this.sound.setBgmMode('tower');

    this.currentFloor = floor;
    this.currentStage = startStage;
    this.sessionGold = 0;
    this.sessionStones = 0;
    this.clearVfx();

    const stats = computeHeroStats(this.getSave(), false);
    this.heroHp = stats.maxHp;
    this.potionCharges = stats.potionMaxCharges;
    this.potionCd = 0;
    this.manualDodgeCd = 0;
    this.manualDodgeTimer = 0;
    this.overdriveTimer = 0;
    this.skillCds = [0, 0, 0];
    this.defeatTimer = 0;

    this.startStage(this.currentFloor, this.currentStage);
  }

  private startStage(floor: number, stage: number): void {
    this.currentFloor = floor;
    this.currentStage = stage;
    this.enemies = [];
    this.loots = [];
    this.stageTransitionTimer = 0;

    // 영웅 시작 위치: 성벽 안쪽 남단 입구
    this.heroX = this.worldW * 0.5;
    this.heroY = this.worldH * 0.76;
    this.snapCameraToHero();

    const theme = getFloorTheme(floor);
    const scaling = getStageEnemyScaling(floor, stage);
    const code = formatStageCode(floor, stage);

    if (stage === 3) {
      this.stageRole = 'midboss';
      this.showBanner(
        `⚠ ${code} 출현!`,
        `${theme.midBoss.name} 및 호위 부대를 토벌하세요!`,
        'warning',
        2.2
      );
      this.sound.playBossWarning(false);

      // 좌·우 전초 무리 + 중앙 마법진 제단에 중간보스 배치!
      this.spawnPack(300, 620, 2, theme.minions, scaling);
      this.spawnPack(780, 620, 2, theme.minions, scaling);
      this.spawnPack(540, 340, 2, theme.minions, scaling);
      this.enemies.push(
        this.makeEnemy(theme.midBoss, 'midboss', 540, 480, scaling, 2)
      );
    } else if (stage === 5) {
      this.stageRole = 'floorboss';
      this.showBanner(
        `👑 ${code} 강림!`,
        `${theme.floorBoss.name} — 층의 지배자를 토벌하세요!`,
        'boss',
        2.5
      );
      this.sound.playBossWarning(true);

      // 좌·우 수호병 + 정중앙 마법진(540, 520)에 거대 층 보스 배치!
      this.spawnPack(310, 540, 2, theme.minions, scaling);
      this.spawnPack(770, 540, 2, theme.minions, scaling);
      this.enemies.push(
        this.makeEnemy(theme.floorBoss, 'floorboss', 540, 500, scaling, 4)
      );
    } else {
      this.stageRole = 'normal';
      this.showBanner(
        `⚔️ ${code} 토벌 시작`,
        '맵 곳곳에 퍼진 몬스터 무리를 자동 추적하여 섬멸합니다',
        'normal',
        1.5
      );

      // 성벽 안쪽(180 ~ 900) 사방에 몬스터 캠프 무리 분산 배치!
      const camps =
        stage === 1
          ? [
              { x: 290, y: 710, n: 3 },
              { x: 790, y: 700, n: 3 },
              { x: 300, y: 310, n: 3 },
              { x: 780, y: 310, n: 3 }
            ]
          : [
              { x: 275, y: 730, n: 3 },
              { x: 805, y: 720, n: 3 },
              { x: 540, y: 530, n: 3 },
              { x: 290, y: 290, n: 3 },
              { x: 790, y: 290, n: 3 }
            ];

      for (const c of camps) {
        this.spawnPack(c.x, c.y, c.n, theme.minions, scaling);
      }
    }

    this.totalStageEnemies = this.enemies.length;
  }

  private spawnPack(
    cx: number,
    cy: number,
    count: number,
    pool: EnemyArchetype[],
    scaling: { baseHp: number; baseAtk: number; goldDrop: number }
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 36 + Math.random() * 34;
      const arch = pool[i % pool.length];
      this.enemies.push(
        this.makeEnemy(
          arch,
          'normal',
          Math.max(165, Math.min(this.worldW - 165, cx + Math.cos(ang) * dist)),
          Math.max(165, Math.min(this.worldH - 165, cy + Math.sin(ang) * dist)),
          scaling,
          Math.random() < 0.25 ? 1 : 0
        )
      );
    }
  }

  private makeEnemy(
    arch: EnemyArchetype,
    role: 'normal' | 'midboss' | 'floorboss',
    x: number,
    y: number,
    scaling: { baseHp: number; baseAtk: number; goldDrop: number },
    guaranteedStones: number
  ): LiveEnemy2D {
    const maxHp = Math.floor(scaling.baseHp * arch.hpMult);
    const atk = Math.max(4, Math.floor(scaling.baseAtk * arch.atkMult));
    const goldMult = role === 'floorboss' ? 5.2 : role === 'midboss' ? 2.8 : 1.0;

    return {
      id: this.nextEnemyId++,
      x,
      y,
      maxHp,
      hp: maxHp,
      atk,
      archetype: arch,
      role,
      facingLeft: false,
      atkTimer: 1.0 + Math.random() * 0.5,
      heavyCooldown: role === 'floorboss' ? 3.2 : 3.8,
      telegraphTimer: 0,
      telegraphDuration: role === 'floorboss' ? 1.2 : 1.3,
      hitFlash: 0,
      goldReward: Math.floor(scaling.goldDrop * goldMult),
      stoneReward: guaranteedStones
    };
  }

  private snapCameraToHero(): void {
    this.camX = Math.max(
      0,
      Math.min(this.worldW - this.viewW, this.heroX - this.viewW / 2)
    );
    this.camY = Math.max(
      0,
      Math.min(this.worldH - this.viewH, this.heroY - this.viewH / 2)
    );
  }

  private clearVfx(): void {
    this.slashes = [];
    this.waves = [];
    this.bolts = [];
    this.pillars = [];
    this.particles = [];
    this.afterImages = [];
    this.loots = [];
    this.wisps = [];
    this.texts = [];
  }

  private showBanner(
    title: string,
    sub: string,
    type: CombatSnapshot['bannerType'],
    duration: number
  ): void {
    this.bannerText = title;
    this.bannerSubtext = sub;
    this.bannerType = type;
    this.bannerTimer = duration;
  }

  private shake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  // =========================================================
  // 탑뷰 수동/자동 스킬 & 수동 회피 기동
  // =========================================================
  public useManualDodge(): boolean {
    if (this.mode !== 'tower' || this.defeatTimer > 0) return false;
    if (this.manualDodgeCd > 0) return false;

    const stats = this.getEffectiveStats();
    this.manualDodgeCd = this.getManualDodgeMaxCd(stats);
    this.manualDodgeTimer = 0.78;

    this.sound.playDodge(false);

    // 가장 가까운 적/보스 장판 반대·측면 방향으로 민첩하게 구르기 대시!
    const nearest = this.findNearestEnemy();
    const awayAngle = nearest
      ? Math.atan2(this.heroY - nearest.y, this.heroX - nearest.x) + 0.55
      : this.lastAttackAngle + Math.PI;

    for (let i = 0; i < 4; i++) {
      this.afterImages.push({
        x: this.heroX + Math.cos(awayAngle) * (i * 18),
        y: this.heroY + Math.sin(awayAngle) * (i * 18),
        color: stats.ringTier.primaryColor,
        life: 0.34 - i * 0.05,
        maxLife: 0.34
      });
    }

    this.heroX = Math.max(
      80,
      Math.min(this.worldW - 80, this.heroX + Math.cos(awayAngle) * 82)
    );
    this.heroY = Math.max(
      80,
      Math.min(this.worldH - 80, this.heroY + Math.sin(awayAngle) * 82)
    );

    this.texts.push({
      x: this.heroX,
      y: this.heroY - 42,
      vy: -32,
      text: '💨 회피 대시!',
      color: '#38bdf8',
      scale: 0.98,
      life: 0.75,
      maxLife: 0.75
    });
    return true;
  }

  public useSkill(index: 0 | 1 | 2): boolean {
    if (this.mode !== 'tower' || this.defeatTimer > 0) return false;
    if (this.skillCds[index] > 0) return false;

    const stats = this.getEffectiveStats();
    const maxCds = this.getSkillMaxCds(stats);
    const alive = this.enemies.filter((e) => e.hp > 0);
    const nearest = this.findNearestEnemy();

    if (index !== 2 && !nearest) return false;
    if (
      index === 0 &&
      nearest &&
      Math.hypot(nearest.x - this.heroX, nearest.y - this.heroY) > 195
    ) {
      return false;
    }

    this.skillCds[index] = maxCds[index];
    this.sound.playSkill(index);
    const wTier = stats.weaponTier;

    if (index === 0 && nearest) {
      // 스킬 1: 360° 회전 섬광참 + 사방 검기 방출!
      this.swingTimer = this.swingDuration;
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + 0.3;
        this.slashes.push({
          x: this.heroX,
          y: this.heroY - 8,
          angle: ang,
          radius: 62 + wTier.tier * 5,
          spread: 1.85,
          color: wTier.primaryColor,
          coreColor: '#ffffff',
          thickness: 11 + wTier.tier,
          life: 0.32,
          maxLife: 0.32
        });
      }

      const skillDmg = Math.floor(stats.atk * 2.4 * stats.skillPowerMult);
      for (const e of alive) {
        if (Math.hypot(e.x - this.heroX, e.y - this.heroY) <= 145) {
          this.applyDamageToEnemy(e, skillDmg, true, wTier.primaryColor);
        }
      }

      // 전방 대형 검기 파동도 추가 발사
      const aim = Math.atan2(nearest.y - this.heroY, nearest.x - this.heroX);
      this.waves.push({
        x: this.heroX,
        y: this.heroY - 8,
        vx: Math.cos(aim) * 380,
        vy: Math.sin(aim) * 380,
        angle: aim,
        radius: 38 + wTier.tier * 3,
        color: wTier.primaryColor,
        damage: Math.floor(skillDmg * 0.75),
        life: 0.8,
        maxLife: 0.8,
        hitIds: new Set(),
        tier: Math.max(2, wTier.tier)
      });

      this.texts.push({
        x: this.heroX,
        y: this.heroY - 52,
        vy: -28,
        text: '⚔️ 회전 섬광참!',
        color: wTier.primaryColor,
        scale: 1.08,
        life: 0.85,
        maxLife: 0.85
      });
      this.shake(6, 0.2);
    } else if (index === 1 && nearest) {
      // 스킬 2: 천벌의 성검 (타겟 몬스터 무리 한가운데 거대 성검 낙하 광역기!)
      const tx = nearest.x;
      const ty = nearest.y;
      this.pillars.push({
        x: tx,
        y: ty,
        width: 82 + wTier.tier * 6,
        color: wTier.tier >= 3 ? wTier.primaryColor : '#f59e0b',
        coreColor: '#fef08a',
        life: 0.68,
        maxLife: 0.68,
        isGiantSword: true
      });
      this.spawnSparks(tx, ty, '#fde047', 30, 180);

      const aoeDmg = Math.floor(stats.atk * 3.35 * stats.skillPowerMult);
      for (const e of alive) {
        if (Math.hypot(e.x - tx, e.y - ty) <= 140) {
          this.applyDamageToEnemy(e, aoeDmg, true, '#fde047');
        }
      }
      this.texts.push({
        x: tx,
        y: ty - 68,
        vy: -26,
        text: '⚡ 천벌의 성검!',
        color: '#fef08a',
        scale: 1.16,
        life: 0.95,
        maxLife: 0.95
      });
      this.shake(9, 0.3);
    } else {
      // 스킬 3: 아스트라 각성
      this.overdriveTimer = 6.0;
      this.pillars.push({
        x: this.heroX,
        y: this.heroY,
        width: 64,
        color: '#a855f7',
        coreColor: '#fef08a',
        life: 0.52,
        maxLife: 0.52
      });
      this.spawnSparks(this.heroX, this.heroY - 12, '#fef08a', 26, 150);
      this.texts.push({
        x: this.heroX,
        y: this.heroY - 56,
        vy: -28,
        text: '🔥 아스트라 각성! (화력·회피 UP)',
        color: '#fde047',
        scale: 1.06,
        life: 1.1,
        maxLife: 1.1
      });
      this.shake(6, 0.22);
    }

    return true;
  }

  public usePotion(): boolean {
    if (this.mode !== 'tower' || this.defeatTimer > 0) return false;
    if (this.potionCharges <= 0 || this.potionCd > 0) return false;
    const stats = this.getEffectiveStats();
    if (this.heroHp >= stats.maxHp) return false;

    this.potionCharges -= 1;
    this.potionCd = 2.0;
    const heal = Math.floor(stats.maxHp * (stats.potionHealPct / 100));
    this.heroHp = Math.min(stats.maxHp, this.heroHp + heal);

    this.spawnSparks(this.heroX, this.heroY - 14, '#4ade80', 18, 100);
    this.texts.push({
      x: this.heroX,
      y: this.heroY - 46,
      vy: -30,
      text: `+${heal} 회복!`,
      color: '#4ade80',
      scale: 1.05,
      life: 0.9,
      maxLife: 0.9
    });
    return true;
  }

  private getManualDodgeMaxCd(stats: ComputedStats): number {
    return Number((2.5 * (1 - stats.cooldownReduction / 100)).toFixed(2));
  }

  private getSkillMaxCds(stats: ComputedStats): [number, number, number] {
    const mult = 1 - stats.cooldownReduction / 100;
    return [
      Number((4.5 * mult).toFixed(1)),
      Number((8.0 * mult).toFixed(1)),
      Number((14.0 * mult).toFixed(1))
    ];
  }

  private findNearestEnemy(): LiveEnemy2D | null {
    let best: LiveEnemy2D | null = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - this.heroX, e.y - this.heroY);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // =========================================================
  // 60fps 메인 루프
  // =========================================================
  public update(dt: number): void {
    const clampedDt = Math.min(0.05, dt);
    this.time += clampedDt;

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - clampedDt);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - clampedDt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }
    if (this.swingTimer > 0) this.swingTimer = Math.max(0, this.swingTimer - clampedDt);

    const stats = this.getEffectiveStats();

    if (this.mode === 'camp') {
      if (this.previewTier !== null) {
        this.campDemoTimer -= clampedDt;
        if (this.campDemoTimer <= 0) {
          this.campDemoTimer = 1.15;
          this.triggerCampShowcaseBurst();
        }
      }
    } else {
      this.updateTopViewTower(clampedDt, stats);
    }

    this.updateVfx(clampedDt);
  }

  private updateTopViewTower(dt: number, stats: ComputedStats): void {
    const save = this.getSave();

    if (this.manualDodgeTimer > 0) this.manualDodgeTimer = Math.max(0, this.manualDodgeTimer - dt);
    if (this.autoDodgeAnimTimer > 0) this.autoDodgeAnimTimer = Math.max(0, this.autoDodgeAnimTimer - dt);
    if (this.manualDodgeCd > 0) this.manualDodgeCd = Math.max(0, this.manualDodgeCd - dt);
    if (this.potionCd > 0) this.potionCd = Math.max(0, this.potionCd - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    for (let i = 0; i < 3; i++) {
      if (this.skillCds[i] > 0) this.skillCds[i] = Math.max(0, this.skillCds[i] - dt);
    }

    // 카메라 부드러운 추적 보간
    const targetCamX = Math.max(
      0,
      Math.min(this.worldW - this.viewW, this.heroX - this.viewW / 2)
    );
    const targetCamY = Math.max(
      0,
      Math.min(this.worldH - this.viewH, this.heroY - this.viewH / 2)
    );
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 8.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 8.5);

    if (this.defeatTimer > 0) {
      this.defeatTimer -= dt;
      if (this.defeatTimer <= 0) {
        this.setupCampScene();
        this.onReturnCamp('defeat');
      }
      return;
    }

    if (this.heroHp > 0 && this.heroHp < stats.maxHp) {
      this.heroHp = Math.min(stats.maxHp, this.heroHp + stats.hpRegen * dt);
    }
    if (this.heroHp > 0 && this.heroHp < stats.maxHp * 0.32 && this.potionCharges > 0 && this.potionCd <= 0) {
      this.usePotion();
    }

    if (this.stageTransitionTimer > 0) {
      this.heroIsMoving = false;
      this.stageTransitionTimer -= dt;
      if (this.stageTransitionTimer <= 0) {
        if (this.currentStage < 5) {
          this.startStage(this.currentFloor, this.currentStage + 1);
        } else {
          if (save.autoAdvance) {
            this.currentFloor += 1;
            this.potionCharges = stats.potionMaxCharges;
            this.heroHp = stats.maxHp;
            this.startStage(this.currentFloor, 1);
          } else {
            this.potionCharges = stats.potionMaxCharges;
            this.heroHp = stats.maxHp;
            this.startStage(this.currentFloor, 1);
          }
        }
      }
      return;
    }

    const nearest = this.findNearestEnemy();
    if (!nearest) {
      this.handleStageCleared();
      return;
    }

    // =========================================================
    // 영웅 자동 추적 이동: 가장 가까운 몬스터 무리로 자동 질주!
    // =========================================================
    const dx = nearest.x - this.heroX;
    const dy = nearest.y - this.heroY;
    const dist = Math.hypot(dx, dy);
    const attackRange = 76 + Math.min(22, stats.weaponTier.tier * 3);

    this.lastAttackAngle = Math.atan2(dy, dx);
    if (Math.abs(dx) > 4) {
      this.heroFacingLeft = dx < 0;
    }

    if (dist > attackRange) {
      this.heroIsMoving = true;
      const step = Math.min(dist - attackRange * 0.85, stats.moveSpeed * dt);
      this.heroX += (dx / dist) * step;
      this.heroY += (dy / dist) * step;
    } else {
      this.heroIsMoving = false;
    }

    // 자동 스킬 발동
    if (save.autoSkill && dist <= 185) {
      if (this.skillCds[2] <= 0 && (this.stageRole !== 'normal' || this.enemies.filter((e) => e.hp > 0).length >= 4)) {
        this.useSkill(2);
      } else if (this.skillCds[1] <= 0) {
        this.useSkill(1);
      } else if (this.skillCds[0] <= 0 && dist <= 135) {
        this.useSkill(0);
      }
    }

    // 기본 자동 공격
    this.atkCooldown -= dt;
    if (dist <= attackRange + 14 && this.atkCooldown <= 0) {
      this.atkCooldown = 1 / Math.max(0.5, stats.atkSpeed);
      this.performTopViewAttack(nearest, stats);
    }

    // 반지 Tier 3+ (+7 이상): 공전 비전 위습 자동 유도 마력탄 발사
    if (stats.ringTier.tier >= 3 && dist <= 320) {
      this.wispCooldown -= dt;
      if (this.wispCooldown <= 0) {
        this.wispCooldown = Math.max(0.5, 1.3 - (stats.ringTier.tier - 3) * 0.22);
        this.wisps.push({
          x: this.heroX,
          y: this.heroY - 18,
          targetId: nearest.id,
          color: stats.ringTier.primaryColor,
          damage: Math.floor(stats.atk * 0.5),
          life: 1.5
        });
      }
    }

    // 몬스터 AI (영웅이 어그로 반경 290px 내에 접근하면 영웅을 향해 포위 공격!)
    const alive = this.enemies.filter((e) => e.hp > 0);
    for (const e of alive) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      const edx = this.heroX - e.x;
      const edy = this.heroY - e.y;
      const eDist = Math.hypot(edx, edy) || 1;
      if (Math.abs(edx) > 3) e.facingLeft = edx < 0;

      // 보스/중간보스 360° 원형 강타 예고 패턴!
      if (e.archetype.hasHeavySkill && eDist <= 220) {
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            e.heavyCooldown = e.role === 'floorboss' ? 4.6 : 5.2;
            const aoeR = e.archetype.aoeRadius ?? 115;
            this.spawnSparks(e.x, e.y, '#ef4444', 24, 175);
            this.shake(7, 0.24);
            if (eDist <= aoeR + 12) {
              this.resolveEnemyHitOnHero(e, Math.floor(e.atk * 2.4), true, stats);
            } else {
              this.texts.push({
                x: this.heroX,
                y: this.heroY - 46,
                vy: -26,
                text: '장판 범위 밖 회피!',
                color: '#4ade80',
                scale: 0.96,
                life: 0.8,
                maxLife: 0.8
              });
            }
          }
          continue;
        } else {
          e.heavyCooldown -= dt;
          if (e.heavyCooldown <= 0 && eDist <= 135) {
            e.telegraphTimer = e.telegraphDuration;
            continue;
          }
        }
      }

      // 어그로 반경 내 이동 및 근접 공격
      if (eDist < 310 && eDist > 52) {
        e.x += (edx / eDist) * e.archetype.speed * dt;
        e.y += (edy / eDist) * e.archetype.speed * dt;
      }

      // 몬스터끼리 과도하게 겹치지 않도록 가벼운 분리 힘 적용
      for (const other of alive) {
        if (other.id === e.id) continue;
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sDist = Math.hypot(sdx, sdy);
        if (sDist > 0 && sDist < 32) {
          e.x += (sdx / sDist) * 35 * dt;
          e.y += (sdy / sDist) * 35 * dt;
        }
      }

      if (eDist <= 68) {
        e.atkTimer -= dt;
        if (e.atkTimer <= 0) {
          e.atkTimer = 1.4 + Math.random() * 0.35;
          this.resolveEnemyHitOnHero(e, e.atk, false, stats);
        }
      }
    }
  }

  private performTopViewAttack(target: LiveEnemy2D, stats: ComputedStats): void {
    this.swingTimer = this.swingDuration;
    const wTier = stats.weaponTier;
    const t = wTier.tier;
    const angle = Math.atan2(target.y - this.heroY, target.x - this.heroX);
    this.lastAttackAngle = angle;

    this.sound.playSlash(t);

    // 1. 360° 방향성 참격 아크
    this.slashes.push({
      x: this.heroX + Math.cos(angle) * 18,
      y: this.heroY - 8 + Math.sin(angle) * 18,
      angle,
      radius: 42 + t * 5,
      spread: 1.75 + t * 0.08,
      color: wTier.primaryColor,
      coreColor: '#ffffff',
      thickness: 7 + t * 1.8,
      life: 0.23,
      maxLife: 0.23
    });

    if (t >= 1) {
      this.slashes.push({
        x: this.heroX + Math.cos(angle) * 22,
        y: this.heroY - 8 + Math.sin(angle) * 22,
        angle: angle + 0.35,
        radius: 36 + t * 4.5,
        spread: 1.5,
        color: wTier.secondaryColor,
        coreColor: '#ffffff',
        thickness: 5 + t * 1.3,
        life: 0.25,
        maxLife: 0.25
      });
    }

    const isCrit = Math.random() * 100 < stats.critChance;
    const baseDmg = Math.floor(stats.atk * (isCrit ? stats.critMult : 1));

    // 전방 부채꼴 범위 내 근접 적 타격!
    const cleaveR = 95 + t * 6;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - this.heroX, e.y - this.heroY);
      if (e.id === target.id || d <= cleaveR * 0.72) {
        const mult = e.id === target.id ? 1.0 : 0.65;
        this.applyDamageToEnemy(
          e,
          Math.floor(baseDmg * mult),
          isCrit,
          isCrit ? '#fde047' : '#f8fafc'
        );
      }
    }
    this.sound.playHit(isCrit, t);

    // Tier 2+ (+4 이상): 타겟 방향으로 날아가는 관통 초승달 검기!
    if (t >= 2) {
      const spd = 330 + t * 25;
      this.waves.push({
        x: this.heroX + Math.cos(angle) * 20,
        y: this.heroY - 8 + Math.sin(angle) * 20,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        angle,
        radius: 26 + t * 3.5,
        color: wTier.primaryColor,
        damage: Math.floor(stats.atk * 0.58),
        life: 0.75,
        maxLife: 0.75,
        hitIds: new Set([target.id]),
        tier: t
      });
    }

    // Tier 3+ (+7 이상): 주변 몬스터 무리 연쇄 번개(Chain Lightning)!
    if (t >= 3) {
      const nearby = this.enemies
        .filter(
          (e) =>
            e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 210
        )
        .slice(0, 4);
      const pts: { x: number; y: number }[] = [
        { x: this.heroX, y: this.heroY - 14 }
      ];
      for (const trg of nearby) {
        const last = pts[pts.length - 1];
        pts.push({
          x: (last.x + trg.x) / 2 + (Math.random() - 0.5) * 24,
          y: (last.y + trg.y) / 2 + (Math.random() - 0.5) * 24
        });
        pts.push({ x: trg.x, y: trg.y - 10 });
        if (trg.id !== target.id) {
          this.applyDamageToEnemy(
            trg,
            Math.floor(stats.atk * 0.48),
            false,
            '#22d3ee'
          );
        }
      }
      this.bolts.push({
        points: pts,
        color: t >= 5 ? '#f43f5e' : '#22d3ee',
        life: 0.22,
        maxLife: 0.22,
        width: 2.6 + (t - 3) * 0.7
      });
    }

    // Tier 4+ (+10 이상): 천상의 심판 빛기둥 낙하!
    if (t >= 4 && (isCrit || Math.random() < 0.5)) {
      this.pillars.push({
        x: target.x,
        y: target.y,
        width: 38 + (t - 4) * 10,
        color: wTier.primaryColor,
        coreColor: '#ffffff',
        life: 0.36,
        maxLife: 0.36
      });
      for (const e of this.enemies) {
        if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 72) {
          this.applyDamageToEnemy(
            e,
            Math.floor(stats.atk * 0.55),
            false,
            '#fef08a'
          );
        }
      }
      this.shake(3.5, 0.12);
    }

    // Tier 6 (+16 이상): 환영 신검 협동 광선 포격!
    if (t >= 6) {
      const cols = ['#38bdf8', '#f472b6', '#fde047'];
      cols.forEach((col, idx) => {
        const ox = this.heroX + Math.cos(this.time * 3 + idx * 2) * 32;
        const oy = this.heroY - 12 + Math.sin(this.time * 3 + idx * 2) * 22;
        this.bolts.push({
          points: [
            { x: ox, y: oy },
            { x: target.x, y: target.y - 10 }
          ],
          color: col,
          life: 0.22,
          maxLife: 0.22,
          width: 3
        });
      });
      this.applyDamageToEnemy(
        target,
        Math.floor(stats.atk * 0.65),
        true,
        '#f472b6'
      );
    }
  }

  private resolveEnemyHitOnHero(
    attacker: LiveEnemy2D,
    rawDamage: number,
    isHeavySkill: boolean,
    stats: ComputedStats
  ): void {
    const save = this.getSave();

    // 1. 수동 회피 무적 판정
    if (this.manualDodgeTimer > 0) {
      this.onSuccessfulDodge(attacker, stats, '✨ 완벽 회피!', '#38bdf8');
      return;
    }

    // 2. 자동 회피 ON: 아이템(반지) + 스탯(바람의 비약) 확률 판정!
    if (save.autoDodge) {
      if (Math.random() * 100 < stats.autoDodgeChance) {
        this.autoDodgeAnimTimer = 0.36;
        this.sound.playDodge(true);
        // 살짝 옆으로 잔상 스텝 이동!
        const sideAng =
          Math.atan2(this.heroY - attacker.y, this.heroX - attacker.x) + 0.9;
        this.afterImages.push({
          x: this.heroX,
          y: this.heroY,
          color: stats.ringTier.primaryColor,
          life: 0.32,
          maxLife: 0.32
        });
        this.heroX = Math.max(
          80,
          Math.min(this.worldW - 80, this.heroX + Math.cos(sideAng) * 32)
        );
        this.heroY = Math.max(
          80,
          Math.min(this.worldH - 80, this.heroY + Math.sin(sideAng) * 32)
        );
        this.onSuccessfulDodge(
          attacker,
          stats,
          `⚡ 자동 회피! (${stats.autoDodgeChance}%)`,
          '#c084fc'
        );
        return;
      }
    }

    const mitigated = Math.max(
      1,
      Math.floor(rawDamage * (100 / (100 + stats.def * 2.2)) - stats.def * 0.35)
    );
    this.heroHp = Math.max(0, this.heroHp - mitigated);

    this.spawnSparks(
      this.heroX,
      this.heroY - 14,
      isHeavySkill ? '#ef4444' : '#fb923c',
      isHeavySkill ? 18 : 8,
      115
    );
    this.texts.push({
      x: this.heroX,
      y: this.heroY - 40,
      vy: -26,
      text: isHeavySkill ? `💥 -${mitigated}` : `-${mitigated}`,
      color: '#f87171',
      scale: isHeavySkill ? 1.15 : 0.92,
      life: 0.75,
      maxLife: 0.75
    });

    if (this.heroHp <= 0 && this.defeatTimer <= 0) {
      this.defeatTimer = 1.7;
      this.showBanner(
        '전투 불능 — 베이스캠프 귀환',
        '획득한 골드와 강화석은 모두 안전하게 보존됩니다!',
        'defeat',
        1.7
      );
    }
  }

  private onSuccessfulDodge(
    attacker: LiveEnemy2D,
    stats: ComputedStats,
    label: string,
    color: string
  ): void {
    this.spawnSparks(this.heroX, this.heroY - 12, color, 14, 110);
    this.texts.push({
      x: this.heroX,
      y: this.heroY - 48,
      vy: -32,
      text: label,
      color,
      scale: 1.04,
      life: 0.85,
      maxLife: 0.85
    });

    // 반지 +13 (Tier 5+) 반격 뇌격!
    if (stats.ringTier.tier >= 5 && attacker.hp > 0) {
      this.bolts.push({
        points: [
          { x: attacker.x, y: attacker.y - 220 },
          { x: attacker.x - 12, y: attacker.y - 110 },
          { x: attacker.x, y: attacker.y - 10 }
        ],
        color: '#f43f5e',
        life: 0.28,
        maxLife: 0.28,
        width: 4
      });
      this.applyDamageToEnemy(
        attacker,
        Math.floor(stats.atk * 1.45),
        true,
        '#fb7185'
      );
    }
  }

  private applyDamageToEnemy(
    enemy: LiveEnemy2D,
    dmg: number,
    isCrit: boolean,
    color: string
  ): void {
    if (enemy.hp <= 0) return;
    enemy.hitFlash = 0.11;
    enemy.hp = Math.max(0, enemy.hp - dmg);

    this.spawnSparks(
      enemy.x,
      enemy.y - 14,
      color,
      isCrit ? 12 : 6,
      isCrit ? 125 : 80
    );

    this.texts.push({
      x: enemy.x + (Math.random() - 0.5) * 20,
      y: enemy.y - 34 * enemy.archetype.scale,
      vy: -32,
      text: isCrit ? `✦${dmg}!` : `${dmg}`,
      color,
      scale: isCrit ? 1.18 : 0.95,
      life: 0.7,
      maxLife: 0.7
    });

    if (enemy.hp <= 0) {
      this.spawnSparks(enemy.x, enemy.y - 12, '#facc15', 18, 135);
      this.sessionGold += enemy.goldReward;
      this.sessionStones += enemy.stoneReward;
      this.onReward(enemy.goldReward, enemy.stoneReward);

      // 자석으로 빨려 들어오는 골드 & 강화석 전리품 오브 생성
      for (let c = 0; c < 3; c++) {
        this.loots.push({
          x: enemy.x + (Math.random() - 0.5) * 26,
          y: enemy.y + (Math.random() - 0.5) * 26,
          isStone: false,
          life: 1.2
        });
      }
      for (let s = 0; s < enemy.stoneReward; s++) {
        this.loots.push({
          x: enemy.x + (Math.random() - 0.5) * 28,
          y: enemy.y + (Math.random() - 0.5) * 28,
          isStone: true,
          life: 1.4
        });
      }

      const dropMsg =
        enemy.stoneReward > 0
          ? `+${enemy.goldReward}G · 💎+${enemy.stoneReward}`
          : `+${enemy.goldReward}G`;
      this.texts.push({
        x: enemy.x,
        y: enemy.y - 16,
        vy: -24,
        text: dropMsg,
        color: '#fde047',
        scale: 0.92,
        life: 0.95,
        maxLife: 0.95
      });
    }
  }

  private handleStageCleared(): void {
    const isFloorBoss = this.currentStage === 5;
    const isMidBoss = this.currentStage === 3;
    const code = formatStageCode(this.currentFloor, this.currentStage);
    this.sound.playVictory();

    const bonusGold = Math.floor(
      40 *
        Math.pow(1.58, this.currentFloor - 1) *
        (isFloorBoss ? 3.2 : isMidBoss ? 1.9 : 1)
    );
    const bonusStones = isFloorBoss
      ? 3 + Math.floor(this.currentFloor / 2)
      : isMidBoss
        ? 2
        : 1;

    this.sessionGold += bonusGold;
    this.sessionStones += bonusStones;
    this.onReward(bonusGold, bonusStones);
    this.onProgress(this.currentFloor, this.currentStage, isFloorBoss);

    if (isFloorBoss) {
      this.showBanner(
        `🎉 ${code} 정복 완료!`,
        `보너스 +${bonusGold}G · 강화석 +${bonusStones}개! (${this.currentFloor + 1}층 개방)`,
        'victory',
        1.85
      );
      this.spawnSparks(this.heroX, this.heroY - 20, '#fde047', 42, 185);
      this.stageTransitionTimer = 1.9;
    } else {
      this.showBanner(
        `✨ ${code} 토벌 완료!`,
        `보너스 +${bonusGold}G · 강화석 +${bonusStones}개! 다음 구역 이동`,
        'victory',
        1.25
      );
      this.stageTransitionTimer = 1.25;
    }
  }

  private spawnSparks(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.8 + Math.random() * 2.8,
        color,
        alpha: 1,
        life: 0.32 + Math.random() * 0.28,
        maxLife: 0.6,
        glow: true
      });
    }
  }

  private updateVfx(dt: number): void {
    // 2D 검기 파동 충돌
    for (const wv of this.waves) {
      wv.x += wv.vx * dt;
      wv.y += wv.vy * dt;
      wv.life -= dt;
      for (const e of this.enemies) {
        if (
          e.hp > 0 &&
          !wv.hitIds.has(e.id) &&
          Math.hypot(e.x - wv.x, e.y - wv.y) < wv.radius + 20
        ) {
          wv.hitIds.add(e.id);
          this.applyDamageToEnemy(e, wv.damage, false, wv.color);
        }
      }
    }
    this.waves = this.waves.filter((w) => w.life > 0);

    // 비전 위습 유도탄
    for (const wp of this.wisps) {
      wp.life -= dt;
      const target =
        this.enemies.find((e) => e.id === wp.targetId && e.hp > 0) ||
        this.findNearestEnemy();
      if (target) {
        const dx = target.x - wp.x;
        const dy = target.y - 10 - wp.y;
        const dist = Math.hypot(dx, dy) || 1;
        wp.x += (dx / dist) * 340 * dt;
        wp.y += (dy / dist) * 340 * dt;
        if (dist < 20) {
          this.applyDamageToEnemy(target, wp.damage, false, wp.color);
          wp.life = 0;
        }
      } else {
        wp.life = 0;
      }
    }
    this.wisps = this.wisps.filter((w) => w.life > 0);

    // 자석 전리품 영웅 흡수 연출
    for (const lt of this.loots) {
      lt.life -= dt;
      const dx = this.heroX - lt.x;
      const dy = this.heroY - 10 - lt.y;
      const dist = Math.hypot(dx, dy) || 1;
      lt.x += (dx / dist) * 340 * dt;
      lt.y += (dy / dist) * 340 * dt;
      if (dist < 16) lt.life = 0;
    }
    this.loots = this.loots.filter((l) => l.life > 0);

    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);

    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);

    for (const p of this.pillars) p.life -= dt;
    this.pillars = this.pillars.filter((p) => p.life > 0);

    for (const ai of this.afterImages) ai.life -= dt;
    this.afterImages = this.afterImages.filter((ai) => ai.life > 0);

    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    for (const ft of this.texts) {
      ft.y += ft.vy * dt;
      ft.life -= dt;
    }
    this.texts = this.texts.filter((ft) => ft.life > 0);
  }

  public render(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTimer > 0) {
      ctx.translate(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity
      );
    }

    const stats = this.getEffectiveStats();
    const swingProgress =
      this.swingTimer > 0 ? 1 - this.swingTimer / this.swingDuration : 0;

    if (this.mode === 'camp') {
      drawBaseCampShowcase(ctx, {
        w: this.viewW,
        h: this.viewH,
        time: this.time,
        drawerOpen: this.drawerOpen,
        zoomInspect: this.zoomInspect,
        swingProgress,
        weaponTier: stats.weaponTier,
        armorTier: stats.armorTier,
        ringTier: stats.ringTier,
        slashes: this.slashes,
        bolts: this.bolts,
        pillars: this.pillars,
        particles: this.particles,
        texts: this.texts
      });
    } else {
      const theme = getFloorTheme(this.currentFloor);
      const aliveRender = this.enemies
        .filter((e) => e.hp > 0)
        .map((e) => ({
          id: e.id,
          x: e.x,
          y: e.y,
          hp: e.hp,
          maxHp: e.maxHp,
          archetype: e.archetype,
          role: e.role,
          facingLeft: e.facingLeft,
          hitFlash: e.hitFlash,
          telegraphProgress:
            e.telegraphTimer > 0
              ? 1 - e.telegraphTimer / e.telegraphDuration
              : 0
        }));

      drawTopViewWorld(ctx, {
        viewW: this.viewW,
        viewH: this.viewH,
        worldW: this.worldW,
        worldH: this.worldH,
        camX: this.camX,
        camY: this.camY,
        time: this.time,
        theme,
        hero: {
          x: this.heroX,
          y: this.heroY,
          facingLeft: this.heroFacingLeft,
          isMoving: this.heroIsMoving,
          isDodging: this.manualDodgeTimer > 0 || this.autoDodgeAnimTimer > 0,
          overdrive: this.overdriveTimer > 0,
          swingProgress,
          attackAngle: this.lastAttackAngle
        },
        weaponTier: stats.weaponTier,
        armorTier: stats.armorTier,
        ringTier: stats.ringTier,
        enemies: aliveRender,
        slashes: this.slashes,
        waves: this.waves,
        bolts: this.bolts,
        pillars: this.pillars,
        particles: this.particles,
        afterImages: this.afterImages,
        loots: this.loots,
        wisps: this.wisps,
        texts: this.texts
      });
    }

    ctx.restore();
  }

  public getSnapshot(): CombatSnapshot {
    const stats = this.getEffectiveStats();
    const alive = this.enemies.filter((e) => e.hp > 0);
    const boss = alive.find(
      (e) => e.role === 'midboss' || e.role === 'floorboss'
    );
    const dangerAlert = alive.some(
      (e) =>
        e.telegraphTimer > 0 &&
        Math.hypot(e.x - this.heroX, e.y - this.heroY) <=
          (e.archetype.aoeRadius ?? 115) + 25
    );

    return {
      mode: this.mode,
      floor: this.currentFloor,
      stage: this.currentStage,
      stageCode: formatStageCode(this.currentFloor, this.currentStage),
      stageRole: this.stageRole,
      remainingEnemies: alive.length,
      totalEnemies: this.totalStageEnemies,
      heroHp: Math.ceil(this.heroHp),
      heroMaxHp: stats.maxHp,
      overdriveTimer: this.overdriveTimer,
      manualDodgeCd: this.manualDodgeCd,
      manualDodgeMaxCd: this.getManualDodgeMaxCd(stats),
      manualDodgeActive: this.manualDodgeTimer > 0,
      skillCds: [...this.skillCds] as [number, number, number],
      skillMaxCds: this.getSkillMaxCds(stats),
      potionCharges: this.potionCharges,
      potionMaxCharges: stats.potionMaxCharges,
      potionCd: this.potionCd,
      bossInfo: boss
        ? {
            name: boss.archetype.name,
            title: boss.archetype.title ?? '보스',
            hp: Math.ceil(boss.hp),
            maxHp: boss.maxHp,
            isFloorBoss: boss.role === 'floorboss',
            telegraphing: boss.telegraphTimer > 0,
            skillName: boss.archetype.heavySkillName
          }
        : null,
      dangerAlert,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerType: this.bannerType,
      sessionGold: this.sessionGold,
      sessionStones: this.sessionStones,
      previewTier: this.previewTier,
      zoomInspect: this.zoomInspect
    };
  }
}
