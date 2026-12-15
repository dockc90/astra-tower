import {
  EnemyArchetype,
  FloorTheme,
  HeroClassId,
  MemberComputedStats,
  PartyComputedSummary,
  RuneElementId,
  StageRole,
  VisualTierInfo
} from '../types';
import { getClassAvatarImage } from './assetLoader';

export interface MicroParticleFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: 'gn' | 'star' | 'snow' | 'ember';
  life: number;
  maxLife: number;
}

export interface BeamSlashFx {
  x: number;
  y: number;
  angle: number;
  radius: number;
  spread: number;
  color: string;
  life: number;
  maxLife: number;
  isTwin?: boolean;
}

export interface BeamShotFx {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  coreColor: string;
  width: number;
  life: number;
  maxLife: number;
  kind: 'arrow' | 'orb' | 'holy' | 'funnel' | 'lightning';
}

export interface SlimRingFx {
  x: number;
  y: number;
  maxR: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface AfterImageFx {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingTagFx {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  isEmphasis?: boolean;
  life: number;
  maxLife: number;
}

export interface ArenaAllyRender {
  slotIndex: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  facingLeft: boolean;
  swingProgress: number;
  isDashing: boolean;
  stats: MemberComputedStats;
}

export interface ArenaEnemyRender {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  role: StageRole;
  archetype: EnemyArchetype;
  hitFlash: number;
  chillTimer: number;
  telegraphProgress: number;
}

/**
 * 씰온라인 특유의 맑고 선명한 4각·8각 별빛 스파클(✦) 렌더링 (뿌연 블러 없이 샤프한 바늘 광채)
 */
function drawSealStarSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  eightPoint = false,
  alpha = 1
): void {
  if (size <= 0.4 || alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  const drawFourStar = (r: number, w: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(w, -w, r, 0);
    ctx.quadraticCurveTo(w, w, 0, r);
    ctx.quadraticCurveTo(-w, w, -r, 0);
    ctx.quadraticCurveTo(-w, -w, 0, -r);
    ctx.closePath();
    ctx.fill();
  };

  // 외곽 컬러 별빛
  drawFourStar(size, size * 0.16, color);

  // 8각 프리즘 서브 광선 (.DG / .XG 고강화 또는 다이아 보석)
  if (eightPoint) {
    ctx.save();
    ctx.rotate(Math.PI / 4);
    drawFourStar(size * 0.62, size * 0.12, color);
    ctx.restore();
  }

  // 고휘도 순백 중심 코어
  drawFourStar(size * 0.56, size * 0.1, '#ffffff');
  ctx.restore();
}

/**
 * 사파이어 인챈트용 선명한 육각 눈꽃 마이크로 결정
 */
function drawMicroSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.15;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 무기 주변 씰온라인 제련 스파클 + 보석 인챈트 고유 마이크로 이펙트
 */
function drawWeaponSealRefinementFx(
  ctx: CanvasRenderingContext2D,
  anchors: { x: number; y: number }[],
  tier: number,
  runeId: RuneElementId | null,
  runeLv: number,
  baseColor: string,
  time: number,
  seedOffset: number,
  scale = 1
): void {
  if (tier < 1 && !runeId) return;

  const fxColor = runeId ? baseColor : baseColor;
  const sparkleCount = Math.min(5, (tier >= 2 ? 1 + Math.floor(tier * 0.7) : 0) + runeLv);

  // 1) 씰온라인 별빛 스파클(✦) — 무기 라인을 따라 톡톡 맺혔다 사라짐
  for (let i = 0; i < sparkleCount; i++) {
    const phase = time * (2.2 + (i % 3) * 0.45) + seedOffset * 1.7 + i * 2.05;
    const wave = Math.sin(phase);
    if (wave <= 0.08) continue;

    const p = (wave - 0.08) / 0.92; // 0..1
    const anchor = anchors[i % anchors.length];
    const jitterX = Math.cos(i * 2.7 + seedOffset) * 5 * scale;
    const jitterY = Math.sin(i * 3.4 + seedOffset) * 5 * scale;
    const starSize = (3.4 + (tier >= 4 ? 1.5 : 0) + runeLv * 0.7) * Math.sin(p * Math.PI) * scale;
    const eightPt = tier >= 3 || runeId === 'diamond';

    drawSealStarSparkle(
      ctx,
      anchor.x + jitterX,
      anchor.y + jitterY,
      starSize,
      fxColor,
      eightPt,
      Math.min(0.95, 0.45 + p * 0.55)
    );
  }

  // 2) 보석(룬) 인챈트별 시그니처 마이크로 파티클 (과하지 않고 또렷하게)
  if (!runeId || runeLv <= 0) return;
  const tip = anchors[0];
  const mid = anchors[Math.min(1, anchors.length - 1)];

  if (runeId === 'sapphire') {
    for (let i = 0; i < runeLv; i++) {
      const ph = (time * 1.6 + i * 2.1 + seedOffset) % (Math.PI * 2);
      const pulse = Math.max(0, Math.sin(ph));
      if (pulse < 0.15) continue;
      const sx = tip.x + Math.cos(ph * 1.3) * 8 * scale;
      const sy = tip.y + Math.sin(ph * 1.3) * 8 * scale;
      drawMicroSnowflake(ctx, sx, sy, (2.6 + runeLv * 0.4) * scale, '#74c0fc', pulse * 0.9);
    }
  } else if (runeId === 'topaz') {
    // 무기 날을 타고 흐르는 얇은 마이크로 전류 아크
    if (Math.sin(time * 11 + seedOffset) > -0.25) {
      ctx.save();
      ctx.strokeStyle = '#fff3bf';
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      const mx = (tip.x + mid.x) * 0.5 + Math.sin(time * 29 + seedOffset) * 4.5 * scale;
      const my = (tip.y + mid.y) * 0.5 + Math.cos(time * 23 + seedOffset) * 4.5 * scale;
      ctx.lineTo(mx, my);
      ctx.lineTo(mid.x, mid.y);
      ctx.stroke();
      ctx.restore();
    }
  } else if (runeId === 'emerald') {
    // 건담 GN 입자 스타일 미세 사각 에메랄드 픽셀 부유
    for (let i = 0; i < runeLv + 1; i++) {
      const cycle = (time * 1.2 + i * 0.37 + seedOffset) % 1;
      const gx = mid.x + Math.sin(i * 4.1 + time * 2) * 7 * scale;
      const gy = mid.y + (4 - cycle * 16) * scale;
      const sz = (2.1 + (runeLv >= 3 ? 0.6 : 0)) * (1 - cycle * 0.5) * scale;
      ctx.save();
      ctx.globalAlpha = (1 - cycle) * 0.88;
      ctx.fillStyle = '#69db7c';
      ctx.fillRect(gx - sz / 2, gy - sz / 2, sz, sz);
      ctx.restore();
    }
  } else if (runeId === 'ruby') {
    // 선명한 루비 마름모 불꽃 티끌
    for (let i = 0; i < runeLv + 1; i++) {
      const cycle = (time * 1.45 + i * 0.41 + seedOffset) % 1;
      const rx = tip.x + Math.cos(i * 3.3 + time * 2.5) * 6 * scale;
      const ry = tip.y + (3 - cycle * 15) * scale;
      const sz = 2.4 * (1 - cycle * 0.45) * scale;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = (1 - cycle) * 0.9;
      ctx.fillStyle = i % 2 === 0 ? '#ff4d6d' : '#ffd43b';
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  } else if (runeId === 'diamond') {
    // 프리즘 다이아 추가 십자 광채
    const pulse = 0.55 + Math.sin(time * 4.5 + seedOffset) * 0.4;
    drawSealStarSparkle(
      ctx,
      tip.x,
      tip.y,
      (4.2 + runeLv * 0.8) * scale,
      '#e5dbff',
      true,
      pulse
    );
  }
}

/**
 * 5대 직업별 전용 무기 벡터 렌더링 (검·방패 / 장궁 / 성홀 / 마법 스태프 / 쌍검)
 * + 무기 날 네온 림 광택 + 스파클 기준점 반환
 */
function drawClassDedicatedWeapon(
  ctx: CanvasRenderingContext2D,
  classId: HeroClassId,
  rimColor: string,
  hasGlow: boolean,
  swingProgress: number,
  scale: number
): { x: number; y: number }[] {
  const swingRot = swingProgress > 0 ? Math.sin(swingProgress * Math.PI) * 0.58 : 0;
  ctx.save();
  ctx.scale(scale, scale);

  const strokeRim = (width = 1.8) => {
    ctx.strokeStyle = hasGlow ? rimColor : '#cbd5e1';
    ctx.lineWidth = width;
    ctx.stroke();
  };

  if (classId === 'guardian') {
    // 좌측 성채 방패
    ctx.save();
    ctx.translate(-14, 3);
    ctx.fillStyle = '#1f293d';
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(6, -8);
    ctx.lineTo(6, 2);
    ctx.lineTo(0, 10);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();
    strokeRim(1.7);
    ctx.fillStyle = rimColor;
    ctx.fillRect(-1.2, -4, 2.4, 8);
    ctx.restore();

    // 우측 브로드 대검 (건담 빔 에지 스타일)
    ctx.save();
    ctx.translate(16, 4);
    ctx.rotate(0.22 + swingRot);
    ctx.fillStyle = hasGlow ? '#f8fafc' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(3.6, -4);
    ctx.lineTo(-3.6, -4);
    ctx.closePath();
    ctx.fill();
    strokeRim(1.8);
    // 크로스가드
    ctx.fillStyle = '#ffd43b';
    ctx.fillRect(-5.5, -4, 11, 2.5);
    ctx.restore();

    ctx.restore();
    return [
      { x: 18 * scale, y: -18 * scale },
      { x: 16 * scale, y: -7 * scale }
    ];
  }

  if (classId === 'ranger') {
    // 우측 천궁 장궁 + 시위에 걸린 빔 애로우
    ctx.save();
    ctx.translate(15, 0);
    ctx.rotate(swingRot * 0.35);
    ctx.strokeStyle = hasGlow ? rimColor : '#a3e635';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-4, 0, 16, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();

    // 활시위
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-1, -15);
    ctx.lineTo(-4 - swingProgress * 4, 0);
    ctx.lineTo(-1, 15);
    ctx.stroke();

    // 장전된 샤프 빔 애로우
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(13, -3);
    ctx.lineTo(13, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
    return [
      { x: 31 * scale, y: 0 },
      { x: 24 * scale, y: -11 * scale }
    ];
  }

  if (classId === 'priest') {
    // 성광의 성홀 (골드 샤프트 + 다이아 크리스탈 헤드, 날개 장식 0%)
    ctx.save();
    ctx.translate(16, 2);
    ctx.rotate(0.12 + swingRot * 0.4);
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -14);
    ctx.stroke();

    // 상단 성광 링 & 코어 크리스탈
    ctx.strokeStyle = hasGlow ? rimColor : '#ffe066';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -18, 6.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(3.5, -18);
    ctx.lineTo(0, -13);
    ctx.lineTo(-3.5, -18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
    return [
      { x: 18 * scale, y: -16 * scale },
      { x: 16 * scale, y: -6 * scale }
    ];
  }

  if (classId === 'sorcerer') {
    // 아케인 스태프 (기하학 마름모 코어 헤드)
    ctx.save();
    ctx.translate(16, 2);
    ctx.rotate(0.14 + swingRot * 0.4);
    ctx.strokeStyle = '#b197fc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(0, -13);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = hasGlow ? rimColor : '#c78bff';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
    ctx.restore();
    ctx.restore();

    ctx.restore();
    return [
      { x: 18 * scale, y: -16 * scale },
      { x: 16 * scale, y: -5 * scale }
    ];
  }

  // assassin: 양손 역수 트윈 쌍검
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(dir * 15, 2);
    ctx.rotate(dir * (0.38 + swingRot * 0.75));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(2.4, -2);
    ctx.lineTo(-2.4, -2);
    ctx.closePath();
    ctx.fill();
    strokeRim(1.5);
    ctx.restore();
  }

  ctx.restore();
  return [
    { x: 19 * scale, y: -11 * scale },
    { x: -19 * scale, y: -11 * scale }
  ];
}

/**
 * 파티원 유닛 아바타 공통 렌더러 (트랙 2 다크·골드 토큰 스타일 + 건담 바인더/판넬 + 씰온라인 보석 제련광)
 */
function drawSquadUnitToken(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    radius: number;
    stats: MemberComputedStats;
    armorTier: VisualTierInfo;
    ringTier: VisualTierInfo;
    facingLeft: boolean;
    swingProgress: number;
    time: number;
    showBadge: boolean;
    awakenActive?: boolean;
  }
): void {
  const {
    x,
    y,
    radius,
    stats,
    armorTier,
    ringTier,
    facingLeft,
    swingProgress,
    time,
    showBadge,
    awakenActive
  } = opts;

  const scale = radius / 20;
  const wTier = stats.weaponTier.tier;
  const aTier = armorTier.tier;
  const rTier = ringTier.tier;
  const runeId = stats.runeMeta?.id ?? null;
  const weaponColor = stats.runeMeta
    ? stats.runeMeta.color
    : wTier >= 1
      ? stats.weaponTier.primaryColor
      : stats.classMeta.color;

  // 1) 발밑 접지 그림자
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(x, y + radius + 3 * scale, radius * 0.9, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2) 반지 이펙트: 과한 마법진 대신 가늘고 정교한 기하학 전술 궤도 링
  if (rTier >= 1 || awakenActive) {
    ctx.save();
    ctx.translate(x, y + radius * 0.82);
    ctx.scale(1, 0.38);
    ctx.strokeStyle = awakenActive ? '#ffe066' : ringTier.primaryColor;
    ctx.globalAlpha = awakenActive ? 0.72 : 0.34 + Math.min(0.28, rTier * 0.05);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -time * 18;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3) 공용 갑옷 +10 이상 (Tier 4+): 거대 깃털 날개 대신 슬림한 건담 V자 광학 바인더 핀
  if (aTier >= 4 || awakenActive) {
    const binderColor = awakenActive ? '#ffe066' : armorTier.primaryColor;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(x + dir * radius * 0.72, y - radius * 0.25);
      ctx.rotate(dir * (0.48 + Math.sin(time * 2.6) * 0.04));
      ctx.fillStyle = binderColor;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(dir * 16 * scale, -13 * scale);
      ctx.lineTo(dir * 13 * scale, -7 * scale);
      ctx.lineTo(0, 3 * scale);
      ctx.closePath();
      ctx.fill();
      // 바인더 화이트 코어 슬릿
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(dir * 2 * scale, -1 * scale);
      ctx.lineTo(dir * 14 * scale, -11 * scale);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4) 무기 +16 이상 (Tier 6): 어깨 후방 슬림 건담 핀 판넬 비트 2기 호위
  if (wTier >= 6) {
    for (const dir of [-1, 1]) {
      const hover = Math.sin(time * 3.4 + dir) * 3 * scale;
      const fx = x + dir * radius * 1.22;
      const fy = y - radius * 0.95 + hover;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(dir * 0.24);
      ctx.fillStyle = '#181426';
      ctx.strokeStyle = weaponColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -8 * scale);
      ctx.lineTo(3.2 * scale, 0);
      ctx.lineTo(0, 6 * scale);
      ctx.lineTo(-3.2 * scale, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-0.8 * scale, -5 * scale, 1.6 * scale, 8 * scale);
      ctx.restore();
    }
  }

  // 5) 본체 다크·골드 아바타 메달리온 (컨펌된 고해상도 영웅 일러스트 클리핑 + 폴백 아이콘)
  const avatarImg = getClassAvatarImage(stats.classMeta.id, stats.skinIndex);

  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = '#120d1d';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  if (avatarImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.2, 0, Math.PI * 2);
    ctx.clip();
    if (facingLeft) ctx.scale(-1, 1);
    const drawSz = radius * 2.24;
    ctx.drawImage(avatarImg, -drawSz * 0.5, -drawSz * 0.45, drawSz, drawSz);
    ctx.restore();
  } else {
    ctx.font = `${Math.round(radius * 0.98)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stats.classMeta.icon, 0, 1);
    ctx.textBaseline = 'alphabetic';
  }

  // 외곽 클래스·제련 컬러 메달리온 테두리
  ctx.strokeStyle = stats.runeMeta ? stats.runeMeta.color : stats.classMeta.color;
  ctx.lineWidth = aTier >= 2 ? 2.6 : 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  if (aTier >= 1) {
    ctx.strokeStyle = armorTier.primaryColor;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 6) 전용 무기 & 씰온라인 제련 별빛 스파클 + 보석 인챈트 이펙트
  ctx.save();
  if (facingLeft) ctx.scale(-1, 1);
  if (avatarImg) {
    // 초상화 내 캐릭터 얼굴을 가리지 않도록 메달리온 우측 무기 끝단에 씰 제련 스파클 정밀 배치
    const rimAnchors = [
      { x: radius * 0.96, y: -radius * 0.62 },
      { x: radius * 1.08, y: radius * 0.08 }
    ];
    drawWeaponSealRefinementFx(
      ctx,
      rimAnchors,
      wTier,
      runeId,
      stats.runeLevel,
      weaponColor,
      time,
      stats.slotIndex * 3.1,
      scale * 1.08
    );
  } else {
    const anchors = drawClassDedicatedWeapon(
      ctx,
      stats.classMeta.id,
      weaponColor,
      wTier >= 1 || runeId !== null,
      swingProgress,
      scale
    );
    drawWeaponSealRefinementFx(
      ctx,
      anchors,
      wTier,
      runeId,
      stats.runeLevel,
      weaponColor,
      time,
      stats.slotIndex * 3.1,
      scale
    );
  }
  ctx.restore();

  ctx.restore();

  // 7) 하단 무기 강화도 & 보석 미니 배지
  if (showBadge) {
    const badgeW = 40 * Math.max(0.9, scale * 0.88);
    const badgeH = 14.5;
    const by = y + radius - 5;
    ctx.fillStyle = '#120e1d';
    ctx.strokeStyle = weaponColor;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(x - badgeW / 2, by, badgeW, badgeH, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3bf';
    ctx.font = 'bold 9.5px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    const gemMark = stats.runeMeta ? stats.runeMeta.icon : '';
    ctx.fillText(`${gemMark}+${stats.weaponLevel}`, x, by + 10.5);
  }
}

// =========================================================
// 1. 좌측 패널 상단: 3인 스쿼드 제련 & 보석 스파클 쇼케이스 캔버스
// =========================================================
export function drawSquadShowcaseCanvas(
  ctx: CanvasRenderingContext2D,
  opts: {
    w: number;
    h: number;
    time: number;
    partySummary: PartyComputedSummary;
    previewTier: number | null;
    selectedSlot: number;
    tiers: VisualTierInfo[];
  }
): void {
  const { w, h, time, partySummary, previewTier, selectedSlot, tiers } = opts;
  ctx.clearRect(0, 0, w, h);

  // 다크 석조 제단 배경
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#161024');
  bg.addColorStop(0.68, '#1e1631');
  bg.addColorStop(1, '#120d1d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 단상 타원 석판 라인 (142px 컴팩트 쇼케이스 중앙 정렬)
  const pedestalY = h * 0.58;
  ctx.fillStyle = 'rgba(10, 7, 18, 0.72)';
  ctx.strokeStyle = 'rgba(235, 192, 108, 0.26)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, pedestalY + 14, w * 0.42, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const positions = [w * 0.5, w * 0.22, w * 0.78]; // 중앙: 1번 리더, 좌: 2번 동료, 우: 3번 동료
  const order = [1, 2, 0]; // 뒤쪽 동료 먼저, 중앙 리더 전면 배치

  const overrideTier =
    previewTier !== null ? tiers[Math.max(0, Math.min(tiers.length - 1, previewTier))] : null;

  for (const idx of order) {
    const member = partySummary.members[idx];
    const px = positions[idx];
    const py = idx === 0 ? pedestalY - 6 : pedestalY - 12;
    const isFocused = idx === selectedSlot;

    if (!member.unlocked) {
      // 미영입 동료 슬롯 실루엣
      ctx.save();
      ctx.strokeStyle = 'rgba(181, 168, 204, 0.28)';
      ctx.fillStyle = 'rgba(20, 15, 32, 0.55)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(181, 168, 204, 0.7)';
      ctx.font = 'bold 10px "Pretendard", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+${idx + 1}번 동료`, px, py + 4);
      ctx.restore();
      continue;
    }

    // 선택 슬롯 포커스 글로우 링 (텍스트와 겹치지 않도록 아바타 외곽에 깔끔하게 표시)
    if (isFocused) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 212, 59, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(px, py, (idx === 0 ? 25 : 22) + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const displayStats: MemberComputedStats = overrideTier
      ? {
          ...member,
          weaponLevel: overrideTier.minLevel,
          weaponTier: overrideTier
        }
      : member;

    drawSquadUnitToken(ctx, {
      x: px,
      y: py,
      radius: idx === 0 ? 27 : 24,
      stats: displayStats,
      armorTier: overrideTier ?? partySummary.armorTier,
      ringTier: overrideTier ?? partySummary.ringTier,
      facingLeft: false,
      swingProgress: 0,
      time,
      showBadge: true
    });

    // 이름 라벨
    ctx.fillStyle = isFocused ? '#ffe066' : '#d0c4e8';
    ctx.font = 'bold 10px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${idx === 0 ? '리더' : `동료${idx}`} · ${member.classMeta.shortName}`,
      px,
      py + 39
    );
  }
}

// =========================================================
// 2. 우측 메인: 다크 석판 탑뷰 아레나 캔버스 (860 x 500 논리 해상도)
// =========================================================
export function drawSquadArenaCanvas(
  ctx: CanvasRenderingContext2D,
  opts: {
    w: number;
    h: number;
    time: number;
    theme: FloorTheme;
    stage: number;
    remainingEnemies: number;
    totalEnemies: number;
    partySummary: PartyComputedSummary;
    allies: ArenaAllyRender[];
    enemies: ArenaEnemyRender[];
    slashes: BeamSlashFx[];
    shots: BeamShotFx[];
    rings: SlimRingFx[];
    particles: MicroParticleFx[];
    afterImages: AfterImageFx[];
    tags: FloatingTagFx[];
    awakenActive: boolean;
    bannerText: string | null;
    bannerSubtext: string | null;
    bannerType: 'normal' | 'warning' | 'boss' | 'victory' | 'defeat';
  }
): void {
  const {
    w,
    h,
    time,
    theme,
    stage,
    remainingEnemies,
    totalEnemies,
    partySummary,
    allies,
    enemies,
    slashes,
    shots,
    rings,
    particles,
    afterImages,
    tags,
    awakenActive,
    bannerText,
    bannerSubtext,
    bannerType
  } = opts;

  ctx.clearRect(0, 0, w, h);

  // 1) 트랙 2 스타일 고대비 다크 던전 석판 아레나 배경
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#161121');
  bgGrad.addColorStop(0.55, '#1c1528');
  bgGrad.addColorStop(1, '#23121e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = theme.floorTint;
  ctx.fillRect(0, 44, w, h - 44);

  // 정갈한 석판 타일 격자
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.036)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 44) {
    ctx.beginPath();
    ctx.moveTo(gx, 44);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 44; gy < h; gy += 44) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // 외곽 권역 룬 테두리 (절제된 1.5px 라인)
  ctx.strokeStyle = theme.ambientColor;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 56, w - 28, h - 70);
  ctx.globalAlpha = 1;

  // 상단 44px 아레나 상태 바
  ctx.fillStyle = 'rgba(10, 7, 16, 0.82)';
  ctx.fillRect(0, 0, w, 44);
  ctx.strokeStyle = 'rgba(235, 192, 108, 0.34)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(w, 44);
  ctx.stroke();

  const roleBadge =
    stage === 5 ? '👑 층보스 결전' : stage === 3 ? '💀 중간보스전' : '⚔️ 마탑 토벌';
  ctx.fillStyle = stage === 5 ? '#ff6b6b' : stage === 3 ? '#ffa94d' : '#ffe066';
  ctx.font = 'bold 13.5px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    `${roleBadge} · ${theme.name} (${String(stage).padStart(2, '0')}/05)`,
    16,
    27
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ced4da';
  ctx.font = '12px "Pretendard", "Malgun Gothic", sans-serif';
  const activeSynergyTxt =
    partySummary.synergies.length > 0
      ? `공명: ${partySummary.synergies.map((s) => s.name).join(' · ')}  |  `
      : '';
  ctx.fillText(
    `${activeSynergyTxt}남은 적군: ${remainingEnemies}/${totalEnemies}기`,
    w - 16,
    27
  );

  // 우측 적 출현 차원 균열 게이트 (절제된 타원 링)
  const portalX = w - 68;
  const portalY = 272;
  const pulse = 1 + Math.sin(time * 3.1) * 0.05;
  const pGrad = ctx.createRadialGradient(portalX, portalY, 8, portalX, portalY, 64 * pulse);
  pGrad.addColorStop(0, 'rgba(255, 77, 109, 0.34)');
  pGrad.addColorStop(1, 'rgba(255, 77, 109, 0)');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.arc(portalX, portalY, 64 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 107, 129, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(portalX, portalY, 18 * pulse, 48 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 2) 보스 원형 강타 예고 장판 (바닥 레이어)
  for (const e of enemies) {
    if (e.telegraphProgress > 0) {
      const r = e.archetype.aoeRadius ?? 118;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 77, 109, 0.11)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 107, 129, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r * e.telegraphProgress, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 3) 건담 버니어 회피 잔상 (바닥/유닛 뒤)
  for (const ai of afterImages) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, (ai.life / ai.maxLife) * 0.42);
    ctx.strokeStyle = ai.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ai.x, ai.y, ai.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4) 슬림 파동 링 (회복·보호막·원소 콤보 충격파)
  for (const ring of rings) {
    const p = 1 - ring.life / ring.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.lineWidth;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, Math.max(4, ring.maxR * p), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5) Y좌표 깊이 정렬 유닛 렌더링 (아군 3인 + 적군)
  type UnitDrawItem =
    | { kind: 'ally'; y: number; ally: ArenaAllyRender }
    | { kind: 'enemy'; y: number; enemy: ArenaEnemyRender };

  const drawItems: UnitDrawItem[] = [
    ...allies.map((ally) => ({ kind: 'ally' as const, y: ally.y, ally })),
    ...enemies.map((enemy) => ({ kind: 'enemy' as const, y: enemy.y, enemy }))
  ];
  drawItems.sort((a, b) => a.y - b.y);

  for (const item of drawItems) {
    if (item.kind === 'ally') {
      const a = item.ally;
      drawSquadUnitToken(ctx, {
        x: a.x,
        y: a.y,
        radius: 22,
        stats: a.stats,
        armorTier: partySummary.armorTier,
        ringTier: partySummary.ringTier,
        facingLeft: a.facingLeft,
        swingProgress: a.swingProgress,
        time,
        showBadge: true,
        awakenActive
      });

      // 아군 머리 위 선명한 슬림 체력바 + 보호막바
      const barW = 44;
      const barH = 5;
      const bx = a.x - barW / 2;
      const by = a.y - 33;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(bx, by, barW, barH);
      const hpRatio = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
      ctx.fillStyle = '#51cf66';
      ctx.fillRect(bx, by, barW * hpRatio, barH);

      if (a.shield > 0) {
        const sRatio = Math.min(1, a.shield / Math.max(1, a.maxHp * 0.5));
        ctx.fillStyle = '#74c0fc';
        ctx.fillRect(bx, by - 3, barW * sRatio, 2.2);
      }
    } else {
      drawEnemyArenaToken(ctx, item.enemy, time);
    }
  }

  // 6) 건담 빔 사벨 초승달 참격 (뭉툭하지 않은 화이트 코어 + 컬러 에지)
  for (const sl of slashes) {
    const alpha = Math.max(0, sl.life / sl.maxLife);
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.rotate(sl.angle);
    ctx.globalAlpha = alpha;

    const drawArcBlade = (rOffset: number, strokeCol: string, lw: number) => {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius + rOffset, -sl.spread * 0.5, sl.spread * 0.5);
      ctx.stroke();
    };

    drawArcBlade(0, sl.color, 4.2);
    drawArcBlade(0, '#ffffff', 1.7);
    if (sl.isTwin) {
      drawArcBlade(-8, sl.color, 3.0);
      drawArcBlade(-8, '#ffffff', 1.2);
    }
    ctx.restore();
  }

  // 7) 직선 빔 애로우 · 성광탄 · 비전 오브 · 핀 판넬 레이저 · 연쇄 번개
  for (const sh of shots) {
    const alpha = Math.max(0.15, sh.life / sh.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (sh.kind === 'lightning') {
      ctx.strokeStyle = sh.color;
      ctx.lineWidth = sh.width;
      ctx.beginPath();
      ctx.moveTo(sh.fromX, sh.fromY);
      const mx1 = sh.fromX + (sh.toX - sh.fromX) * 0.35 + Math.sin(time * 45) * 9;
      const my1 = sh.fromY + (sh.toY - sh.fromY) * 0.35 - Math.cos(time * 41) * 9;
      const mx2 = sh.fromX + (sh.toX - sh.fromX) * 0.7 - Math.sin(time * 39) * 8;
      const my2 = sh.fromY + (sh.toY - sh.fromY) * 0.7 + Math.cos(time * 37) * 8;
      ctx.lineTo(mx1, my1);
      ctx.lineTo(mx2, my2);
      ctx.lineTo(sh.toX, sh.toY);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = sh.color;
      ctx.lineWidth = sh.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sh.fromX, sh.fromY);
      ctx.lineTo(sh.toX, sh.toY);
      ctx.stroke();

      ctx.strokeStyle = sh.coreColor;
      ctx.lineWidth = Math.max(1.1, sh.width * 0.45);
      ctx.beginPath();
      ctx.moveTo(sh.fromX, sh.fromY);
      ctx.lineTo(sh.toX, sh.toY);
      ctx.stroke();

      if (sh.kind === 'orb' || sh.kind === 'holy') {
        drawSealStarSparkle(
          ctx,
          sh.toX,
          sh.toY,
          sh.kind === 'orb' ? 6 : 5,
          sh.color,
          true,
          alpha
        );
      }
    }
    ctx.restore();
  }

  // 8) 미세 GN 입자 · 별빛 스파클 · 눈꽃 파편
  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    if (pt.shape === 'star') {
      drawSealStarSparkle(ctx, pt.x, pt.y, pt.size, pt.color, false, alpha);
    } else if (pt.shape === 'snow') {
      drawMicroSnowflake(ctx, pt.x, pt.y, pt.size, pt.color, alpha);
    } else {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      if (pt.shape === 'ember') ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
      ctx.restore();
    }
  }

  // 9) 타격 데미지 & 원소 콤보 플로팅 태그
  for (const tg of tags) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (tg.life / tg.maxLife) * 1.5);
    ctx.font = tg.isEmphasis
      ? 'bold 14.5px "Pretendard", "Malgun Gothic", sans-serif'
      : 'bold 12px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(tg.text, tg.x + 1, tg.y + 1);
    ctx.fillStyle = tg.color;
    ctx.fillText(tg.text, tg.x, tg.y);
    ctx.restore();
  }

  // 10) 스테이지 전환/보스 경고 슬림 토스트 배너 (캔버스 상단 중앙에 간결하게 표시)
  if (bannerText) {
    const borderCol =
      bannerType === 'boss' || bannerType === 'defeat'
        ? '#ff6b6b'
        : bannerType === 'victory'
          ? '#51cf66'
          : '#ffe066';
    const bw = 340;
    const bh = bannerSubtext ? 50 : 34;
    const bx = (w - bw) / 2;
    const by = 58;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 10, 25, 0.92)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = borderCol;
    ctx.font = 'bold 13.5px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillText(bannerText, w * 0.5, by + 20);

    if (bannerSubtext) {
      ctx.fillStyle = '#d0c4e8';
      ctx.font = '11.5px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.fillText(bannerSubtext, w * 0.5, by + 39);
    }
    ctx.restore();
  }
}

function drawEnemyArenaToken(
  ctx: CanvasRenderingContext2D,
  e: ArenaEnemyRender,
  time: number
): void {
  const isBoss = e.role === 'floorboss' || e.role === 'midboss';
  const radius = Math.round(18 * e.archetype.scale);

  // 접지 그림자
  ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
  ctx.beginPath();
  ctx.ellipse(e.x, e.y + radius + 2, radius * 0.86, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // 사파이어 빙결 둔화 상태 표시 (깔끔한 슬림 아이스 링)
  if (e.chillTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#74c0fc';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    ctx.lineDashOffset = time * 14;
    ctx.beginPath();
    ctx.arc(e.x, e.y, radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 본체 다크 크림슨 토큰
  ctx.fillStyle =
    e.hitFlash > 0
      ? 'rgba(255, 255, 255, 0.88)'
      : isBoss
        ? 'rgba(48, 16, 30, 0.96)'
        : 'rgba(36, 18, 28, 0.94)';
  ctx.strokeStyle = e.hitFlash > 0 ? '#ffffff' : e.archetype.tintColor;
  ctx.lineWidth = e.role === 'floorboss' ? 3.4 : e.role === 'midboss' ? 2.8 : 2.1;
  ctx.beginPath();
  ctx.arc(e.x, e.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 아이콘
  ctx.font = `${Math.round(radius * 1.02)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e.archetype.icon, e.x, e.y + 1);
  ctx.textBaseline = 'alphabetic';

  // 슬림 체력바
  const barW = e.role === 'floorboss' ? 68 : e.role === 'midboss' ? 54 : 38;
  const barH = isBoss ? 6 : 4.5;
  const bx = e.x - barW / 2;
  const by = e.y - radius - 11;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
  ctx.fillRect(bx, by, barW, barH);
  const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
  ctx.fillStyle = e.role === 'floorboss' ? '#ff4d6d' : e.role === 'midboss' ? '#ffa94d' : '#ff6b6b';
  ctx.fillRect(bx, by, barW * ratio, barH);
}
