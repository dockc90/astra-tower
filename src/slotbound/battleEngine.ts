import { SlotSoundEngine } from './slotAudio';
import { computeUnitCombatStats } from './slotData';
import { PlayerUnit, WaveInfo } from './types';

interface FighterActor {
  id: string;
  isAlly: boolean;
  unitRef?: PlayerUnit;
  name: string;
  icon: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  atk: number;
  atkSpeed: number;
  range: number;
  moveSpeed: number;
  critChance: number;
  armorPen: number;
  chainChance: number;
  cooldown: number;
  auraCooldown: number;
  frenzyTimer: number;
  stunTimer: number;
  isBoss: boolean;
  isAssassin: boolean;
  goldBounty: number;
}

interface ProjectileFx {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  life: number;
  maxLife: number;
  width: number;
  isLightning?: boolean;
}

interface FloatingTextFx {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  isBig?: boolean;
}

interface RingNovaFx {
  x: number;
  y: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BattleCallbacks {
  onKillGold: (gold: number) => void;
  onDamageUpdate: () => void;
  onBattleEnd: (victory: boolean, survivingEnemies: number) => void;
}

export class SlotBattleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SlotSoundEngine;
  private callbacks: BattleCallbacks;

  public inBattle = false;
  public speedMult: 1 | 2 | 4 = 1;
  public selectedUid: string | null = null;
  public dragSourceUid: string | null = null;
  public dragPointer: { x: number; y: number } | null = null;

  private allies: FighterActor[] = [];
  private enemies: FighterActor[] = [];
  private spawnQueue: Omit<FighterActor, 'x' | 'y'>[] = [];
  private spawnTimer = 0;

  private projectiles: ProjectileFx[] = [];
  private texts: FloatingTextFx[] = [];
  private rings: RingNovaFx[] = [];

  private fieldUnits: PlayerUnit[] = [];
  private activeCores: string[] = [];
  private currentWave: WaveInfo | null = null;
  private lastTs = 0;
  private rafId = 0;

  // 4x4 배치 그리드 좌표 영역 (캔버스 내부 논리 해상도 860 x 500 기준)
  public readonly logicalW = 860;
  public readonly logicalH = 500;
  private readonly gridOriginX = 72;
  private readonly gridOriginY = 98;
  private readonly cellW = 78;
  private readonly cellH = 82;

  constructor(canvas: HTMLCanvasElement, sound: SlotSoundEngine, callbacks: BattleCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.sound = sound;
    this.callbacks = callbacks;
    this.canvas.width = this.logicalW;
    this.canvas.height = this.logicalH;
  }

  public syncPrepState(fieldUnits: PlayerUnit[], activeCores: string[], waveInfo: WaveInfo): void {
    this.fieldUnits = fieldUnits;
    this.activeCores = activeCores;
    this.currentWave = waveInfo;
  }

  public startLoop(): void {
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;
      if (this.inBattle) {
        const steps = this.speedMult;
        for (let s = 0; s < steps; s++) {
          this.updateBattle(rawDt);
          if (!this.inBattle) break;
        }
      } else {
        this.updateFxOnly(rawDt);
      }
      this.render(now / 1000);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  public triggerAbsorbFx(gridCol: number, gridRow: number, label: string): void {
    const pos = this.gridToPixel(gridCol, gridRow);
    this.rings.push({
      x: pos.x,
      y: pos.y,
      maxR: 62,
      color: '#ffd43b',
      life: 0.45,
      maxLife: 0.45
    });
    this.texts.push({
      x: pos.x,
      y: pos.y - 24,
      text: label,
      color: '#ffe066',
      life: 1.0,
      isBig: true
    });
  }

  public startWaveBattle(fieldUnits: PlayerUnit[], activeCores: string[], wave: WaveInfo): void {
    this.fieldUnits = fieldUnits;
    this.activeCores = activeCores;
    this.currentWave = wave;
    this.allies = [];
    this.enemies = [];
    this.spawnQueue = [];
    this.projectiles = [];
    this.texts = [];
    this.rings = [];

    // 아군 스폰
    for (const u of fieldUnits) {
      u.totalDamageDealt = 0;
      const stats = computeUnitCombatStats(u, activeCores);
      const pos = this.gridToPixel(u.gridCol, u.gridRow);
      this.allies.push({
        id: u.uid,
        isAlly: true,
        unitRef: u,
        name: u.name,
        icon: u.icon,
        color: stats.color,
        x: pos.x,
        y: pos.y,
        radius: u.promotedId ? 23 : 19,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        shield: stats.shieldStart,
        atk: stats.atk,
        atkSpeed: stats.atkSpeed,
        range: stats.range,
        moveSpeed: stats.moveSpeed,
        critChance: stats.critChance,
        armorPen: stats.armorPen,
        chainChance: stats.chainChance,
        cooldown: Math.random() * 0.35,
        auraCooldown: 1.4,
        frenzyTimer: 0,
        stunTimer: 0,
        isBoss: false,
        isAssassin: false,
        goldBounty: 0
      });
    }

    // 적 스폰 큐 생성
    for (let i = 0; i < wave.enemyCount; i++) {
      const isAssassin = wave.hasAssassin && i % 4 === 2;
      const isBrute = i % 3 === 0;
      const baseHp = isBrute ? 370 : isAssassin ? 235 : 265;
      const baseAtk = isBrute ? 34 : isAssassin ? 44 : 27;
      this.spawnQueue.push({
        id: `enemy_${wave.wave}_${i}`,
        isAlly: false,
        name: isAssassin ? '그림자 암살자' : isBrute ? '심연 중갑병' : '마계 약탈병',
        icon: isAssassin ? '🗡️' : isBrute ? '👹' : '💀',
        color: isAssassin ? '#e599f7' : isBrute ? '#ff8787' : '#adb5bd',
        radius: isBrute ? 21 : 17,
        hp: Math.round(baseHp * wave.hpScale),
        maxHp: Math.round(baseHp * wave.hpScale),
        shield: 0,
        atk: Math.round(baseAtk * wave.atkScale),
        atkSpeed: isAssassin ? 1.35 : 0.95,
        range: i % 5 === 4 ? 175 : 48,
        moveSpeed: isAssassin ? 128 : isBrute ? 56 : 74,
        critChance: 0.05,
        armorPen: 0,
        chainChance: 0,
        cooldown: 0.3,
        auraCooldown: 99,
        frenzyTimer: 0,
        stunTimer: 0,
        isBoss: false,
        isAssassin,
        goldBounty: 7 + Math.floor(wave.wave * 0.8)
      });
    }

    if (wave.type === 'boss') {
      const bossHp = Math.round(3100 * wave.hpScale);
      this.spawnQueue.push({
        id: `boss_${wave.wave}`,
        isAlly: false,
        name: wave.bossName || '공허의 마룡',
        icon: '🐉',
        color: '#ff4d6d',
        radius: 34,
        hp: bossHp,
        maxHp: bossHp,
        shield: 450,
        atk: Math.round(78 * wave.atkScale),
        atkSpeed: 0.85,
        range: 145,
        moveSpeed: 48,
        critChance: 0.15,
        armorPen: 15,
        chainChance: 0,
        cooldown: 0.6,
        auraCooldown: 3.2,
        frenzyTimer: 0,
        stunTimer: 0,
        isBoss: true,
        isAssassin: false,
        goldBounty: 150
      });
    }

    this.spawnTimer = 0.05;
    this.inBattle = true;
  }

  private updateFxOnly(dt: number): void {
    this.texts = this.texts.filter((t) => {
      t.life -= dt;
      t.y -= 24 * dt;
      return t.life > 0;
    });
    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      return r.life > 0;
    });
  }

  private updateBattle(dt: number): void {
    // 적 순차 스폰 (우측 마계 차원문, 암살자는 후열 측면 기습!)
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const next = this.spawnQueue.shift()!;
        const spawnX = next.isAssassin ? 115 + Math.random() * 60 : 758 + (Math.random() * 34 - 17);
        const spawnY = next.isAssassin
          ? (Math.random() < 0.5 ? 88 : 418)
          : 115 + Math.random() * 280;

        this.enemies.push({
          ...next,
          x: spawnX,
          y: spawnY
        });
        this.rings.push({
          x: spawnX,
          y: spawnY,
          maxR: next.isBoss ? 68 : 34,
          color: next.isAssassin ? '#da77f2' : '#ff4d6d',
          life: 0.35,
          maxLife: 0.35
        });
        this.spawnTimer = next.isBoss ? 0.65 : 0.42;
      }
    }

    // 전투원 행동 처리
    this.stepTeam(this.allies, this.enemies, dt);
    this.stepTeam(this.enemies, this.allies, dt);

    // 사망 정리
    this.allies = this.allies.filter((a) => a.hp > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);

    // 이펙트 갱신
    this.projectiles = this.projectiles.filter((p) => {
      p.life -= dt;
      return p.life > 0;
    });
    this.updateFxOnly(dt);

    // 승패 체크
    if (this.enemies.length === 0 && this.spawnQueue.length === 0) {
      this.inBattle = false;
      this.sound.playWaveClear();
      this.callbacks.onBattleEnd(true, 0);
      return;
    }

    if (this.allies.length === 0) {
      const remain = this.enemies.length + this.spawnQueue.length;
      this.inBattle = false;
      this.callbacks.onBattleEnd(false, remain);
    }
  }

  private stepTeam(actors: FighterActor[], foes: FighterActor[], dt: number): void {
    for (const actor of actors) {
      if (actor.hp <= 0) continue;
      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
        continue;
      }
      if (actor.frenzyTimer > 0) {
        actor.frenzyTimer -= dt;
      }

      // 성기사 / 암흑군주 / 마룡 특수 오라
      actor.auraCooldown -= dt;
      if (actor.auraCooldown <= 0) {
        const promo = actor.unitRef?.promotedId;
        if (promo === 'paladin') {
          actor.auraCooldown = 2.5;
          this.rings.push({ x: actor.x, y: actor.y, maxR: 115, color: '#ffd43b', life: 0.4, maxLife: 0.4 });
          for (const friend of actors) {
            if (Math.hypot(friend.x - actor.x, friend.y - actor.y) <= 125) {
              const heal = Math.round(actor.maxHp * 0.08 + 38);
              friend.hp = Math.min(friend.maxHp, friend.hp + heal);
            }
          }
          this.texts.push({ x: actor.x, y: actor.y - 26, text: '+성광 치유', color: '#ffe066', life: 0.65 });
        } else if (promo === 'darklord') {
          actor.auraCooldown = 1.8;
          this.rings.push({ x: actor.x, y: actor.y, maxR: 95, color: '#ff4d6d', life: 0.35, maxLife: 0.35 });
          for (const foe of foes) {
            if (foe.hp > 0 && Math.hypot(foe.x - actor.x, foe.y - actor.y) <= 95) {
              const burn = Math.round(actor.atk * 0.65);
              this.applyDamage(actor, foe, burn, false);
              actor.hp = Math.min(actor.maxHp, actor.hp + Math.round(burn * 0.25));
            }
          }
        } else if (actor.isBoss) {
          actor.auraCooldown = 3.6;
          this.rings.push({ x: actor.x, y: actor.y, maxR: 165, color: '#ff3b5c', life: 0.5, maxLife: 0.5 });
          for (const foe of foes) {
            if (foe.hp > 0 && Math.hypot(foe.x - actor.x, foe.y - actor.y) <= 165) {
              this.applyDamage(actor, foe, Math.round(actor.atk * 0.7), false);
            }
          }
          this.texts.push({ x: actor.x, y: actor.y - 42, text: '심연 브레스!', color: '#ff6b6b', life: 0.85, isBig: true });
        } else {
          actor.auraCooldown = 99;
        }
      }

      if (foes.length === 0) continue;

      // 타겟 선정 (저격수는 최대 체력 높은 적 우선, 그 외는 가장 가까운 적)
      let target: FighterActor | null = null;
      if (actor.unitRef?.promotedId === 'sniper') {
        let bestScore = -1;
        for (const f of foes) {
          if (f.hp <= 0) continue;
          if (f.maxHp > bestScore) {
            bestScore = f.maxHp;
            target = f;
          }
        }
      } else {
        let bestDist = Infinity;
        for (const f of foes) {
          if (f.hp <= 0) continue;
          const d = Math.hypot(f.x - actor.x, f.y - actor.y);
          if (d < bestDist) {
            bestDist = d;
            target = f;
          }
        }
      }

      if (!target) continue;
      const dist = Math.hypot(target.x - actor.x, target.y - actor.y);
      const effectiveRange = actor.range + target.radius;

      if (dist > effectiveRange) {
        const angle = Math.atan2(target.y - actor.y, target.x - actor.x);
        actor.x = Math.max(40, Math.min(this.logicalW - 40, actor.x + Math.cos(angle) * actor.moveSpeed * dt));
        actor.y = Math.max(70, Math.min(this.logicalH - 42, actor.y + Math.sin(angle) * actor.moveSpeed * dt));
      } else {
        actor.cooldown -= dt * (actor.frenzyTimer > 0 ? 1.45 : 1);
        if (actor.cooldown <= 0) {
          actor.cooldown = 1 / Math.max(0.3, actor.atkSpeed);
          this.performAttack(actor, target, actors, foes);
        }
      }
    }
  }

  private performAttack(
    attacker: FighterActor,
    primaryTarget: FighterActor,
    friends: FighterActor[],
    foes: FighterActor[]
  ): void {
    const promo = attacker.unitRef?.promotedId;
    const isCrit = Math.random() < attacker.critChance;
    let dmg = Math.round(attacker.atk * (isCrit ? 1.75 : 1) + attacker.armorPen);

    if (promo === 'slayer' && primaryTarget.hp / primaryTarget.maxHp <= 0.35) {
      dmg = Math.round(dmg * 1.8);
    }

    // 투사체 / 검기 시각 효과
    if (attacker.range > 85) {
      this.projectiles.push({
        fromX: attacker.x,
        fromY: attacker.y,
        toX: primaryTarget.x,
        toY: primaryTarget.y,
        color: attacker.color,
        life: 0.14,
        maxLife: 0.14,
        width: promo === 'sniper' || promo === 'emperor' ? 4 : 2.5
      });
    }

    this.applyDamage(attacker, primaryTarget, dmg, isCrit);

    // 전직별 특수 타격
    if (promo === 'slayer' || promo === 'emperor') {
      this.rings.push({ x: primaryTarget.x, y: primaryTarget.y, maxR: 64, color: attacker.color, life: 0.25, maxLife: 0.25 });
      for (const foe of foes) {
        if (foe !== primaryTarget && foe.hp > 0 && Math.hypot(foe.x - primaryTarget.x, foe.y - primaryTarget.y) <= 68) {
          this.applyDamage(attacker, foe, Math.round(dmg * 0.6), false);
        }
      }
    } else if (promo === 'stormranger') {
      let extraShots = 0;
      for (const foe of foes) {
        if (foe !== primaryTarget && foe.hp > 0 && extraShots < 2) {
          extraShots++;
          this.projectiles.push({
            fromX: attacker.x,
            fromY: attacker.y,
            toX: foe.x,
            toY: foe.y,
            color: '#38d9a9',
            life: 0.14,
            maxLife: 0.14,
            width: 2.2
          });
          this.applyDamage(attacker, foe, Math.round(dmg * 0.78), false);
        }
      }
    } else if (promo === 'saint') {
      // 가장 체력 비율 낮은 아군 치유
      let hurtFriend: FighterActor | null = null;
      let lowestRatio = 1.01;
      for (const f of friends) {
        if (f.hp > 0 && f.hp / f.maxHp < lowestRatio) {
          lowestRatio = f.hp / f.maxHp;
          hurtFriend = f;
        }
      }
      if (hurtFriend) {
        const healAmt = Math.round(attacker.atk * 1.15);
        hurtFriend.hp = Math.min(hurtFriend.maxHp, hurtFriend.hp + healAmt);
        this.projectiles.push({
          fromX: attacker.x,
          fromY: attacker.y,
          toX: hurtFriend.x,
          toY: hurtFriend.y,
          color: '#ffe066',
          life: 0.18,
          maxLife: 0.18,
          width: 3
        });
      }
    } else if (promo === 'dragoon') {
      primaryTarget.stunTimer = Math.max(primaryTarget.stunTimer, 0.55);
      primaryTarget.x = Math.min(this.logicalW - 35, primaryTarget.x + 14);
    }

    // 연쇄 번개 각인 & 대현자 발동
    if (attacker.isAlly && attacker.chainChance > 0 && Math.random() < attacker.chainChance) {
      const maxBounces = promo === 'archmage' ? 3 : 2;
      let prev = primaryTarget;
      let bounced = 0;
      for (const foe of foes) {
        if (foe !== primaryTarget && foe.hp > 0 && bounced < maxBounces) {
          if (Math.hypot(foe.x - prev.x, foe.y - prev.y) <= 170) {
            bounced++;
            this.projectiles.push({
              fromX: prev.x,
              fromY: prev.y,
              toX: foe.x,
              toY: foe.y,
              color: '#d0bfff',
              life: 0.18,
              maxLife: 0.18,
              width: 2.6,
              isLightning: true
            });
            this.applyDamage(attacker, foe, Math.round(dmg * 0.62), false);
            prev = foe;
          }
        }
      }
    }
  }

  private applyDamage(attacker: FighterActor, victim: FighterActor, amount: number, isCrit: boolean): void {
    if (victim.hp <= 0) return;
    let remain = amount;
    if (victim.shield > 0) {
      const absorbed = Math.min(victim.shield, remain);
      victim.shield -= absorbed;
      remain -= absorbed;
    }
    victim.hp -= remain;

    if (attacker.isAlly && attacker.unitRef) {
      attacker.unitRef.totalDamageDealt += amount;
      this.callbacks.onDamageUpdate();
    }

    if (Math.random() < 0.45 || isCrit) {
      this.sound.playHit(isCrit);
    }

    this.texts.push({
      x: victim.x + (Math.random() * 16 - 8),
      y: victim.y - victim.radius - 4,
      text: isCrit ? `${amount}!` : `${amount}`,
      color: isCrit ? '#ffd43b' : attacker.isAlly ? '#ffffff' : '#ff8787',
      life: 0.55,
      isBig: isCrit
    });

    if (victim.hp <= 0) {
      if (!victim.isAlly) {
        let bounty = victim.goldBounty;
        if (attacker.unitRef?.promotedId === 'royallancer') {
          bounty += 8;
        }
        this.callbacks.onKillGold(bounty);

        if (attacker.unitRef && attacker.unitRef.imprints.horse > 0) {
          attacker.frenzyTimer = 3.0;
        }
        if (this.activeCores.includes('blood_frenzy')) {
          attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(attacker.maxHp * 0.08));
        }
      }
    }
  }

  public gridToPixel(col: number, row: number): { x: number; y: number } {
    return {
      x: this.gridOriginX + col * this.cellW + this.cellW / 2,
      y: this.gridOriginY + row * this.cellH + this.cellH / 2
    };
  }

  public pixelToGrid(px: number, py: number): { col: number; row: number } | null {
    const col = Math.floor((px - this.gridOriginX) / this.cellW);
    const row = Math.floor((py - this.gridOriginY) / this.cellH);
    if (col >= 0 && col < 4 && row >= 0 && row < 4) {
      return { col, row };
    }
    return null;
  }

  public canvasEventToLogical(e: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.logicalW,
      y: ((e.clientY - rect.top) / rect.height) * this.logicalH
    };
  }

  private render(timeSec: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.logicalW, this.logicalH);

    // 1. 다크 던전 석조 아레나 배경 (슬롯바운드 감성)
    const bgGrad = ctx.createLinearGradient(0, 0, this.logicalW, this.logicalH);
    bgGrad.addColorStop(0, '#181322');
    bgGrad.addColorStop(0.55, '#1d1628');
    bgGrad.addColorStop(1, '#26121d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.logicalW, this.logicalH);

    // 던전 석판 타일 격자
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.logicalW; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 48);
      ctx.lineTo(x, this.logicalH);
      ctx.stroke();
    }
    for (let y = 48; y < this.logicalH; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.logicalW, y);
      ctx.stroke();
    }

    // 상단 아레나 배너 바
    ctx.fillStyle = 'rgba(10, 7, 16, 0.76)';
    ctx.fillRect(0, 0, this.logicalW, 46);
    ctx.strokeStyle = 'rgba(202, 164, 98, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.lineTo(this.logicalW, 46);
    ctx.stroke();

    if (this.currentWave) {
      const badgeColor =
        this.currentWave.type === 'boss'
          ? '#ff4d6d'
          : this.currentWave.type === 'judgment'
          ? '#ffa94d'
          : '#d0bfff';
      ctx.fillStyle = badgeColor;
      ctx.font = 'bold 14px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.textAlign = 'left';
      const prefix =
        this.currentWave.type === 'boss'
          ? '🐉 BOSS WAVE'
          : this.currentWave.type === 'judgment'
          ? '⚖️ 심판 웨이브'
          : '⚔️ 일반 웨이브';
      ctx.fillText(`${prefix} · WAVE ${this.currentWave.wave} — ${this.currentWave.title}`, 18, 28);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ced4da';
      ctx.font = '12px "Pretendard", "Malgun Gothic", sans-serif';
      const statusTxt = this.inBattle
        ? `남은 적군: ${this.enemies.length + this.spawnQueue.length}기 | 아군 생존: ${this.allies.length}기`
        : '정비 중: 유닛을 드래그해 전열/후열 배치 또는 다른 유닛 위에 드롭해 [흡수·각인] 하세요';
      ctx.fillText(statusTxt, this.logicalW - 18, 28);
    }

    // 우측 마계 차원문 (적 스폰 게이트)
    const portalX = 776;
    const portalY = 262;
    const pulse = 1 + Math.sin(timeSec * 3.4) * 0.07;
    const portalGrad = ctx.createRadialGradient(portalX, portalY, 10, portalX, portalY, 92 * pulse);
    portalGrad.addColorStop(0, 'rgba(255, 62, 98, 0.65)');
    portalGrad.addColorStop(0.55, 'rgba(155, 28, 72, 0.28)');
    portalGrad.addColorStop(1, 'rgba(30, 10, 24, 0)');
    ctx.fillStyle = portalGrad;
    ctx.beginPath();
    ctx.arc(portalX, portalY, 92 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 92, 124, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(portalX, portalY, 26 * pulse, 68 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 2. 정비 페이즈일 때 4x4 아군 전술 그리드 표시
    if (!this.inBattle) {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const x = this.gridOriginX + c * this.cellW;
          const y = this.gridOriginY + r * this.cellH;
          const isFront = c >= 2;
          ctx.fillStyle = isFront ? 'rgba(255, 135, 135, 0.07)' : 'rgba(116, 192, 252, 0.07)';
          ctx.strokeStyle = isFront ? 'rgba(255, 135, 135, 0.28)' : 'rgba(116, 192, 252, 0.26)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(x + 4, y + 4, this.cellW - 8, this.cellH - 8, 10);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.font = 'bold 12px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(116, 192, 252, 0.78)';
      ctx.fillText('🏹 후열 (원거리·마법)', this.gridOriginX + this.cellW, this.gridOriginY - 10);
      ctx.fillStyle = 'rgba(255, 135, 135, 0.85)';
      ctx.fillText('🛡️ 전열 (탱커·근접)', this.gridOriginX + this.cellW * 3, this.gridOriginY - 10);

      if (this.currentWave?.hasAssassin) {
        ctx.fillStyle = 'rgba(229, 153, 247, 0.88)';
        ctx.textAlign = 'left';
        ctx.fillText('⚠️ 이번 웨이브: 그림자 암살자 후열 기습 주의!', this.gridOriginX, this.gridOriginY + this.cellH * 4 + 24);
      }

      // 정비 중인 아군 유닛 렌더링
      for (const u of this.fieldUnits) {
        const pos = this.gridToPixel(u.gridCol, u.gridRow);
        const stats = computeUnitCombatStats(u, this.activeCores);
        const isSelected = u.uid === this.selectedUid;
        this.drawUnitToken(ctx, pos.x, pos.y, u.promotedId ? 23 : 19, u.icon, stats.color, u.level, isSelected, u.pendingPromotion, this.countImprints(u));
      }

      // 드래그 가이드 선
      if (this.dragSourceUid && this.dragPointer) {
        const src = this.fieldUnits.find((u) => u.uid === this.dragSourceUid);
        if (src) {
          const from = this.gridToPixel(src.gridCol, src.gridRow);
          ctx.strokeStyle = '#ffd43b';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(this.dragPointer.x, this.dragPointer.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    } else {
      // 3. 전투 중 렌더링
      for (const ring of this.rings) {
        const p = 1 - ring.life / ring.maxLife;
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.maxR * p, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      for (const actor of [...this.allies, ...this.enemies]) {
        const isSelected = actor.unitRef?.uid === this.selectedUid;
        const lv = actor.unitRef ? actor.unitRef.level : this.currentWave?.wave || 1;
        const imprints = actor.unitRef ? this.countImprints(actor.unitRef) : 0;
        this.drawUnitToken(
          ctx,
          actor.x,
          actor.y,
          actor.radius,
          actor.icon,
          actor.color,
          lv,
          isSelected,
          false,
          imprints,
          !actor.isAlly,
          actor.isBoss
        );

        // HP & Shield 바
        const barW = actor.isBoss ? 72 : 42;
        const barH = actor.isBoss ? 7 : 5;
        const bx = actor.x - barW / 2;
        const by = actor.y - actor.radius - 13;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(bx, by, barW, barH);
        const ratio = Math.max(0, Math.min(1, actor.hp / actor.maxHp));
        ctx.fillStyle = actor.isAlly ? '#51cf66' : actor.isBoss ? '#ff4d6d' : '#ff6b6b';
        ctx.fillRect(bx, by, barW * ratio, barH);

        if (actor.shield > 0) {
          const sRatio = Math.min(1, actor.shield / (actor.maxHp * 0.5));
          ctx.fillStyle = '#74c0fc';
          ctx.fillRect(bx, by - 3, barW * sRatio, 2.5);
        }
      }

      // 투사체 및 번개
      for (const proj of this.projectiles) {
        ctx.strokeStyle = proj.color;
        ctx.lineWidth = proj.width;
        ctx.globalAlpha = Math.max(0.2, proj.life / proj.maxLife);
        ctx.beginPath();
        ctx.moveTo(proj.fromX, proj.fromY);
        if (proj.isLightning) {
          const midX = (proj.fromX + proj.toX) / 2 + (Math.random() * 18 - 9);
          const midY = (proj.fromY + proj.toY) / 2 + (Math.random() * 18 - 9);
          ctx.lineTo(midX, midY);
        }
        ctx.lineTo(proj.toX, proj.toY);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // 비전투 중 링/플로팅 텍스트도 표시
    if (!this.inBattle) {
      for (const ring of this.rings) {
        const p = 1 - ring.life / ring.maxLife;
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.maxR * p, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    for (const ft of this.texts) {
      ctx.globalAlpha = Math.min(1, ft.life * 1.6);
      ctx.font = ft.isBig
        ? 'bold 16px "Pretendard", "Malgun Gothic", sans-serif'
        : 'bold 13px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.globalAlpha = 1;
    }
  }

  private countImprints(u: PlayerUnit): number {
    return u.imprints.shield + u.imprints.sword + u.imprints.bow + u.imprints.hat + u.imprints.horse;
  }

  private drawUnitToken(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    icon: string,
    color: string,
    level: number,
    isSelected: boolean,
    pendingPromotion: boolean,
    imprintTotal: number,
    isEnemy = false,
    isBoss = false
  ): void {
    // 접지 그림자
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + radius - 2, radius * 0.85, radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (pendingPromotion) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(x, y, radius + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 토큰 본체
    ctx.fillStyle = isEnemy ? 'rgba(42, 18, 28, 0.94)' : 'rgba(24, 22, 38, 0.95)';
    ctx.strokeStyle = color;
    ctx.lineWidth = isBoss ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 아이콘
    ctx.font = `${Math.round(radius * 1.05)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, x, y + 1);
    ctx.textBaseline = 'alphabetic';

    // 레벨 배지
    if (!isEnemy) {
      ctx.fillStyle = '#14111f';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x - 16, y + radius - 7, 32, 15, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3bf';
      ctx.font = 'bold 10px "Pretendard", sans-serif';
      ctx.fillText(`Lv.${level}`, x, y + radius + 4);
    }

    // 각인(Imprint) 별 표시
    if (imprintTotal > 0 && !isEnemy) {
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 10px "Pretendard", sans-serif';
      ctx.fillText(`✦${imprintTotal}`, x + radius - 2, y - radius + 4);
    }
  }
}
