import { EnemyArchetype, FloorTheme, VisualTierInfo } from '../types';
import { ASSETS } from './assetLoader';

export interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  glow?: boolean;
}

export interface Slash2D {
  x: number;
  y: number;
  angle: number;
  radius: number;
  spread: number;
  color: string;
  coreColor: string;
  thickness: number;
  life: number;
  maxLife: number;
}

export interface WaveProj2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  color: string;
  damage: number;
  life: number;
  maxLife: number;
  hitIds: Set<number>;
  tier: number;
}

export interface Bolt2D {
  points: { x: number; y: number }[];
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface Pillar2D {
  x: number;
  y: number;
  width: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  isGiantSword?: boolean;
}

export interface AfterImage2D {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LootOrb2D {
  x: number;
  y: number;
  isStone: boolean;
  life: number;
}

export interface FloatingText2D {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface WispShot2D {
  x: number;
  y: number;
  targetId: number;
  color: string;
  damage: number;
  life: number;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  verticalAlign = 0.5
): { offsetX: number; offsetY: number; dw: number; dh: number } {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const offsetX = (w - dw) / 2;
  const offsetY = (h - dh) * verticalAlign;
  ctx.drawImage(img, offsetX, offsetY, dw, dh);
  return { offsetX, offsetY, dw, dh };
}

// =========================================================
// 1. 베이스캠프: 대형 캐릭터 & 단계별 강화 이펙트 정밀 쇼케이스
// =========================================================
export function drawBaseCampShowcase(
  ctx: CanvasRenderingContext2D,
  opts: {
    w: number;
    h: number;
    time: number;
    drawerOpen: boolean;
    zoomInspect: boolean;
    swingProgress: number;
    weaponTier: VisualTierInfo;
    armorTier: VisualTierInfo;
    ringTier: VisualTierInfo;
    slashes: Slash2D[];
    bolts: Bolt2D[];
    pillars: Pillar2D[];
    particles: Particle2D[];
    texts: FloatingText2D[];
  }
): void {
  const {
    w,
    h,
    time,
    drawerOpen,
    zoomInspect,
    swingProgress,
    weaponTier,
    armorTier,
    ringTier
  } = opts;

  // 1) 베이스캠프 일러스트 배경 (Google Flow 9:16 배경 — 하단 원형 석조 단상이 메뉴바 위로 온전히 보이도록 0.72 정렬)
  let bgRect = { offsetX: 0, offsetY: 0, dw: w, dh: h };
  if (ASSETS.campBg) {
    bgRect = drawCoverImage(ctx, ASSETS.campBg, w, h, 0.72);
    // 캐릭터 이펙트가 더욱 돋보이도록 은은한 비네팅
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.48,
      w * 0.15,
      w * 0.5,
      h * 0.5,
      h * 0.72
    );
    vig.addColorStop(0, 'rgba(8, 11, 24, 0.05)');
    vig.addColorStop(1, 'rgba(4, 6, 15, 0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0a0f24');
    grad.addColorStop(0.6, '#1a1635');
    grad.addColorStop(1, '#0d0b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // 모루/대장간이 열려 있으면 상단 중앙에 배치, 평소에는 9:16 배경 이미지 속 원형 석조 단상 정중앙(0.795 * dh)에 정확히 접지!
  const cx = w * 0.5;
  const baseHeroH = drawerOpen
    ? Math.min(220, h * 0.31)
    : Math.min(340, h * 0.44);
  const heroH = baseHeroH * (zoomInspect && !drawerOpen ? 1.2 : 1.0);
  const pedestalCenterY = Math.min(
    bgRect.offsetY + bgRect.dh * 0.795,
    h - 145
  );
  // groundY: 양발 사이 무게중심(원형 석조 단상 중앙), footY: 앞발 부츠 최하단 접지선
  const groundY = drawerOpen
    ? h * 0.43
    : zoomInspect
      ? Math.min(pedestalCenterY + 12, h - 134)
      : pedestalCenterY;
  const footY = groundY + heroH * 0.02;
  // 발은 바닥에 고정된 채 상체만 미세하게 호흡하도록 수직 호흡 스케일 사용 (공중 부양 방지)
  const breatheScale = 1 + Math.sin(time * 2.4) * 0.006;
  const breathe = Math.sin(time * 2.4) * 2.0;

  const wTier = weaponTier.tier;
  const aTier = armorTier.tier;
  const rTier = ringTier.tier;

  // 2) 발밑 반지(Ring) 강화 이펙트: 원형 석조 단상 바닥면에 일치하는 원근 회전 마법진!
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const circleRadius = heroH * (0.46 + rTier * 0.062);

  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(1, 0.36);

  if (ASSETS.vfxCircle && rTier >= 1) {
    // 외곽 주 마법진 회전
    ctx.save();
    ctx.rotate(time * (0.7 + rTier * 0.15));
    ctx.globalAlpha = Math.min(1, 0.48 + rTier * 0.1);
    ctx.drawImage(
      ASSETS.vfxCircle,
      -circleRadius,
      -circleRadius,
      circleRadius * 2,
      circleRadius * 2
    );
    ctx.restore();

    // 고강화 역회전 이중 마법진
    if (rTier >= 3) {
      ctx.save();
      ctx.rotate(-time * 1.15);
      ctx.globalAlpha = 0.45 + (rTier - 3) * 0.12;
      const r2 = circleRadius * 1.28;
      ctx.drawImage(ASSETS.vfxCircle, -r2, -r2, r2 * 2, r2 * 2);
      ctx.restore();
    }
  } else {
    // 기본 +0~+1 또는 폴백 마력 고리
    ctx.strokeStyle = ringTier.primaryColor;
    ctx.globalAlpha = rTier === 0 ? 0.35 : 0.75;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, circleRadius * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 발밑 스포트라이트 글로우
  const pg = ctx.createRadialGradient(0, 0, 6, 0, 0, circleRadius * 1.15);
  pg.addColorStop(0, ringTier.primaryColor);
  pg.addColorStop(0.5, armorTier.primaryColor);
  pg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.22 + rTier * 0.04;
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(0, 0, circleRadius * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 3) 갑옷(Armor) 강화 이펙트: 전신 배후 오라 & Google Flow 빛의 수호 날개!
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (aTier >= 1) {
    const auraR = heroH * (0.52 + aTier * 0.06);
    const ag = ctx.createRadialGradient(
      cx,
      footY - heroH * 0.52,
      10,
      cx,
      footY - heroH * 0.52,
      auraR
    );
    ag.addColorStop(0, armorTier.primaryColor);
    ag.addColorStop(0.5, armorTier.secondaryColor);
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.11 + aTier * 0.025;
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(cx, footY - heroH * 0.52, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // +10 이상 (Tier 4+): 화려한 빛의 날개 (ASSETS.vfxWings)
  if (aTier >= 4) {
    const flapScale = 1 + Math.sin(time * 3.2) * 0.045;
    const wingW = heroH * (1.38 + (aTier - 4) * 0.2) * flapScale;
    const wingH = wingW * 0.72;
    const wingCenterY = footY - heroH * 0.62 + breathe;

    if (ASSETS.vfxWings) {
      if (aTier >= 5) {
        // 다중 대천사 광익 레이어
        ctx.save();
        ctx.translate(cx, wingCenterY - heroH * 0.07);
        ctx.scale(1.12, 0.92);
        ctx.globalAlpha = 0.34;
        ctx.drawImage(ASSETS.vfxWings, -wingW / 2, -wingH / 2, wingW, wingH);
        ctx.restore();
      }
      ctx.save();
      ctx.translate(cx, wingCenterY);
      ctx.globalAlpha = Math.min(0.75, 0.56 + (aTier - 4) * 0.08);
      ctx.drawImage(ASSETS.vfxWings, -wingW / 2, -wingH / 2, wingW, wingH);
      ctx.restore();
    } else {
      // 폴백 프로시저럴 광익
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + dir * 16, wingCenterY);
        ctx.scale(dir, 1);
        ctx.fillStyle = armorTier.primaryColor;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(wingW * 0.35, -wingH * 0.45, wingW * 0.5, -wingH * 0.1);
        ctx.quadraticCurveTo(wingW * 0.3, wingH * 0.25, 0, 18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // +16 이상 (Tier 6): 신화 황금 헤일로(후광)
  if (aTier >= 6) {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      footY - heroH * 0.98 + breathe,
      heroH * 0.15,
      heroH * 0.045,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
  ctx.restore();

  // 4) 무기 Tier 6 (+16 이상): 영웅 등 뒤를 호위하는 부유 환영 신검 4자루!
  if (wTier >= 6) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const swordColors = ['#38bdf8', '#f472b6', '#fde047', '#c084fc'];
    const offsets = [
      { dx: -heroH * 0.42, dy: -heroH * 0.68, rot: -0.35 },
      { dx: heroH * 0.42, dy: -heroH * 0.68, rot: 0.35 },
      { dx: -heroH * 0.54, dy: -heroH * 0.44, rot: -0.55 },
      { dx: heroH * 0.54, dy: -heroH * 0.44, rot: 0.55 }
    ];
    offsets.forEach((o, idx) => {
      const hover = Math.sin(time * 3.6 + idx * 1.4) * 7;
      ctx.save();
      ctx.translate(cx + o.dx, footY + o.dy + hover);
      ctx.rotate(o.rot);
      ctx.shadowColor = swordColors[idx];
      ctx.shadowBlur = 16;
      ctx.fillStyle = swordColors[idx];
      ctx.beginPath();
      ctx.moveTo(0, -heroH * 0.22);
      ctx.lineTo(6, -heroH * 0.04);
      ctx.lineTo(0, heroH * 0.04);
      ctx.lineTo(-6, -heroH * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1.5, -heroH * 0.19, 3, heroH * 0.18);
      ctx.restore();
    });
    ctx.restore();
  }

  // 5) 뒤쪽 공전 비전 위습 (3D 깊이감: sin(a) < 0 인 위습은 캐릭터 뒤에 그림)
  drawOrbitingWisps3D(ctx, cx, footY - heroH * 0.48, heroH * 0.42, time, ringTier, 'back');

  // 6) 발밑 사실적 접지 그림자(Contact Ground Shadow) + 대형 메인 영웅 캐릭터 스프라이트 렌더링!
  ctx.save();
  const shadowRx = heroH * 0.24;
  const shadowRy = heroH * 0.058;
  const shadowGrad = ctx.createRadialGradient(
    cx,
    groundY + 2,
    shadowRx * 0.12,
    cx,
    groundY + 2,
    shadowRx
  );
  shadowGrad.addColorStop(0, 'rgba(3, 6, 15, 0.68)');
  shadowGrad.addColorStop(0.55, 'rgba(3, 6, 15, 0.38)');
  shadowGrad.addColorStop(1, 'rgba(3, 6, 15, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.save();
  ctx.translate(cx, groundY + 2);
  ctx.scale(1, shadowRy / shadowRx);
  ctx.beginPath();
  ctx.arc(0, 0, shadowRx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  ctx.save();
  const lungeScale = swingProgress > 0 ? 1 + Math.sin(swingProgress * Math.PI) * 0.06 : 1;
  // 발끝(footY)을 피벗으로 고정하여 발이 바닥에서 절대 뜨지 않게 렌더링
  ctx.translate(cx, footY);
  ctx.scale(lungeScale, lungeScale * breatheScale);

  if (ASSETS.heroCamp) {
    const iw = ASSETS.heroCamp.width;
    const ih = ASSETS.heroCamp.height;
    const drawW = heroH * (iw / ih);

    // 강화 단계에 따른 외곽 림라이트 글로우
    if (wTier >= 1 || aTier >= 1) {
      ctx.shadowColor = wTier >= aTier ? weaponTier.primaryColor : armorTier.primaryColor;
      ctx.shadowBlur = 12 + Math.max(wTier, aTier) * 4;
    }
    ctx.drawImage(ASSETS.heroCamp, -drawW / 2, -heroH, drawW, heroH);
    ctx.shadowBlur = 0;
  } else {
    // 폴백 대형 기사 일러스트
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = armorTier.primaryColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-heroH * 0.16, -heroH * 0.72, heroH * 0.32, heroH * 0.45, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, -heroH * 0.82, heroH * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 7) 무기(Weapon) 검신 마력 오라 & 번개 방전 이펙트 (캐릭터 오른손 성검 위치 정렬!)
  if (wTier >= 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const swordX = cx - heroH * 0.24;
    const swordY = footY - heroH * 0.43 + breathe;
    const glowR = heroH * (0.19 + wTier * 0.048);

    const wg = ctx.createRadialGradient(swordX, swordY, 3, swordX, swordY, glowR);
    wg.addColorStop(0, '#ffffff');
    wg.addColorStop(0.35, weaponTier.primaryColor);
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.32 + Math.sin(time * 6) * 0.08;
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(swordX, swordY, glowR, 0, Math.PI * 2);
    ctx.fill();

    // +7 이상 (Tier 3+): 검 주변에 실시간 스파크 번개 방전!
    if (wTier >= 3) {
      const arcCount = wTier >= 5 ? 3 : 2;
      for (let a = 0; a < arcCount; a++) {
        ctx.strokeStyle = a % 2 === 0 ? weaponTier.primaryColor : weaponTier.secondaryColor;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        let px = swordX + (Math.sin(time * 13 + a * 3) * 14);
        let py = swordY - heroH * 0.18;
        ctx.moveTo(px, py);
        for (let seg = 1; seg <= 4; seg++) {
          px += (Math.sin(time * 23 + seg * 7 + a) * 14);
          py += heroH * 0.09;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 8) 앞쪽 공전 비전 위습 & 갑옷 공전 수호 구슬
  drawOrbitingWisps3D(ctx, cx, footY - heroH * 0.48, heroH * 0.42, time, ringTier, 'front');

  if (aTier >= 2) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = Math.min(5, aTier + 1);
    for (let i = 0; i < count; i++) {
      const ang = -time * 2.1 + (i * Math.PI * 2) / count;
      const rx = cx + Math.cos(ang) * (heroH * 0.32);
      const ry = footY - heroH * 0.36 + Math.sin(ang) * (heroH * 0.09);
      ctx.fillStyle = armorTier.primaryColor;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 9) 시연 슬래시 / 강화 축하 빛기둥 / 파티클 / 텍스트 렌더링
  drawScreenVfx2D(ctx, 0, 0, opts.slashes, [], opts.bolts, opts.pillars, opts.particles, [], [], [], opts.texts);
}

function drawOrbitingWisps3D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  time: number,
  ringTier: VisualTierInfo,
  pass: 'back' | 'front'
): void {
  if (ringTier.tier < 3) return;
  const count = ringTier.tier >= 6 ? 4 : ringTier.tier >= 4 ? 3 : 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const a = time * 2.4 + (i * Math.PI * 2) / count;
    const depth = Math.sin(a);
    if (pass === 'back' && depth >= 0) continue;
    if (pass === 'front' && depth < 0) continue;

    const wx = cx + Math.cos(a) * rx;
    const wy = cy + depth * (rx * 0.26) + Math.sin(time * 4 + i) * 6;
    const r = (11 + ringTier.tier * 1.5) * (0.85 + (depth + 1) * 0.15);

    const g = ctx.createRadialGradient(wx, wy, 1, wx, wy, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, ringTier.primaryColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(wx, wy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// =========================================================
// 2. 탑뷰(Top-View) 월드 맵 & 몬스터 자동 추적 토벌 렌더링
// =========================================================
export interface TopViewEnemyRender {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  archetype: EnemyArchetype;
  role: 'normal' | 'midboss' | 'floorboss';
  facingLeft: boolean;
  hitFlash: number;
  telegraphProgress: number;
}

export function drawTopViewWorld(
  ctx: CanvasRenderingContext2D,
  opts: {
    viewW: number;
    viewH: number;
    worldW: number;
    worldH: number;
    camX: number;
    camY: number;
    time: number;
    theme: FloorTheme;
    hero: {
      x: number;
      y: number;
      facingLeft: boolean;
      isMoving: boolean;
      isDodging: boolean;
      overdrive: boolean;
      swingProgress: number;
      attackAngle: number;
    };
    weaponTier: VisualTierInfo;
    armorTier: VisualTierInfo;
    ringTier: VisualTierInfo;
    enemies: TopViewEnemyRender[];
    slashes: Slash2D[];
    waves: WaveProj2D[];
    bolts: Bolt2D[];
    pillars: Pillar2D[];
    particles: Particle2D[];
    afterImages: AfterImage2D[];
    loots: LootOrb2D[];
    wisps: WispShot2D[];
    texts: FloatingText2D[];
  }
): void {
  const {
    viewW,
    viewH,
    worldW,
    worldH,
    camX,
    camY,
    time,
    theme,
    hero,
    weaponTier,
    armorTier,
    ringTier,
    enemies
  } = opts;

  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(-camX, -camY);

  // 1) 탑뷰 던전 바닥 맵 렌더링 (Google Flow Top-Down Arena Map — 외벽과 중앙 마법진이 월드 경계와 1:1 일치!)
  const mapImg = theme.mapKey === 'boss' ? ASSETS.mapBoss ?? ASSETS.mapRuins : ASSETS.mapRuins;
  if (mapImg) {
    ctx.drawImage(mapImg, 0, 0, worldW, worldH);
  } else {
    // 폴백 석조 그리드 바닥
    ctx.fillStyle = '#182032';
    ctx.fillRect(0, 0, worldW, worldH);
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= worldW; x += 70) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, worldH);
      ctx.stroke();
    }
    for (let y = 0; y <= worldH; y += 70) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(worldW, y);
      ctx.stroke();
    }
  }

  // 층별 분위기 컬러 필터 & 외곽 성벽 경계선
  ctx.fillStyle = theme.floorTint;
  ctx.fillRect(0, 0, worldW, worldH);

  ctx.strokeStyle = theme.ambientColor;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, worldW - 48, worldH - 48);
  ctx.globalAlpha = 1;

  // 2) 보스/중간보스 360° 원형 강타 예고 장판 (바닥 레이어)
  for (const e of enemies) {
    if (e.telegraphProgress > 0) {
      const r = e.archetype.aoeRadius ?? 115;
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(244, 63, 94, ${0.28 + e.telegraphProgress * 0.42})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r * e.telegraphProgress, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 3) 영웅 발밑 회전 마법진 (바닥 레이어)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rTier = ringTier.tier;
  const heroCircleR = 34 + rTier * 7;
  if (ASSETS.vfxCircle && rTier >= 1) {
    ctx.save();
    ctx.translate(hero.x, hero.y + 8);
    ctx.rotate(time * 1.4);
    ctx.globalAlpha = Math.min(0.95, 0.48 + rTier * 0.08);
    ctx.drawImage(
      ASSETS.vfxCircle,
      -heroCircleR,
      -heroCircleR,
      heroCircleR * 2,
      heroCircleR * 2
    );
    ctx.restore();
  } else {
    ctx.strokeStyle = ringTier.primaryColor;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hero.x, hero.y + 8, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 4) Y-좌표 기준 깊이 정렬 (탑뷰 원근감 렌더링)
  type DrawEntry =
    | { kind: 'hero'; y: number }
    | { kind: 'enemy'; y: number; enemy: TopViewEnemyRender };

  const drawList: DrawEntry[] = [
    { kind: 'hero', y: hero.y },
    ...enemies.map((enemy) => ({ kind: 'enemy' as const, y: enemy.y, enemy }))
  ];
  drawList.sort((a, b) => a.y - b.y);

  for (const item of drawList) {
    if (item.kind === 'enemy') {
      drawTopViewEnemy(ctx, item.enemy, time);
    } else {
      drawTopViewHero(ctx, hero, weaponTier, armorTier, ringTier, time);
    }
  }

  // 5) 탑뷰 전투 이펙트 & 자석 전리품 렌더링
  drawScreenVfx2D(
    ctx,
    0,
    0,
    opts.slashes,
    opts.waves,
    opts.bolts,
    opts.pillars,
    opts.particles,
    opts.afterImages,
    opts.loots,
    opts.wisps,
    opts.texts
  );

  ctx.restore();

  // 6) 우측 상단 미니맵 레이더 (맵 전체에 퍼진 몬스터 위치와 내 자동이동 동선 표시!)
  drawMinimapRadar(ctx, {
    viewW,
    worldW,
    worldH,
    heroX: hero.x,
    heroY: hero.y,
    enemies,
    time
  });
}

function drawTopViewHero(
  ctx: CanvasRenderingContext2D,
  hero: {
    x: number;
    y: number;
    facingLeft: boolean;
    isMoving: boolean;
    isDodging: boolean;
    overdrive: boolean;
    swingProgress: number;
  },
  weaponTier: VisualTierInfo,
  armorTier: VisualTierInfo,
  ringTier: VisualTierInfo,
  time: number
): void {
  const { x, y, facingLeft, isMoving, isDodging, overdrive, swingProgress } = hero;
  const bob = isMoving ? Math.abs(Math.sin(time * 13)) * 4.5 : Math.sin(time * 4) * 1.8;
  const aTier = armorTier.tier;
  const wTier = weaponTier.tier;

  // 바닥 그림자
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 18, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 갑옷 오라 & 빛의 날개
  if (aTier >= 1 || overdrive) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const auraR = 32 + aTier * 5 + (overdrive ? 12 : 0);
    const ag = ctx.createRadialGradient(x, y - 10, 4, x, y - 10, auraR);
    ag.addColorStop(0, overdrive ? '#fef08a' : armorTier.primaryColor);
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.28 + aTier * 0.04;
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(x, y - 10, auraR, 0, Math.PI * 2);
    ctx.fill();

    if (aTier >= 4 && ASSETS.vfxWings) {
      const ww = 86 + (aTier - 4) * 16;
      const wh = ww * 0.7;
      ctx.globalAlpha = 0.72;
      ctx.drawImage(ASSETS.vfxWings, x - ww / 2, y - 16 - bob - wh / 2, ww, wh);
    }
    ctx.restore();
  }

  // 무기 Tier 6: 부유 환영 신검
  if (wTier >= 6) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cols = ['#38bdf8', '#f472b6', '#fde047'];
    for (let i = 0; i < 3; i++) {
      const ang = time * 3.2 + (i * Math.PI * 2) / 3;
      const sx = x + Math.cos(ang) * 34;
      const sy = y - 12 + Math.sin(ang) * 24;
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 영웅 스프라이트 본체 (Google Flow 탑뷰 영웅)
  ctx.save();
  if (isDodging) ctx.globalAlpha = 0.6;
  ctx.translate(x, y - bob);
  const scaleBump = swingProgress > 0 ? 1 + Math.sin(swingProgress * Math.PI) * 0.12 : 1;
  ctx.scale((facingLeft ? -1 : 1) * scaleBump, scaleBump);

  const sprite = ASSETS.heroTop ?? ASSETS.heroCamp;
  if (sprite) {
    const size = 76;
    if (wTier >= 2) {
      ctx.shadowColor = weaponTier.primaryColor;
      ctx.shadowBlur = 10 + wTier * 2;
    }
    ctx.drawImage(sprite, -size / 2, -size * 0.78, size, size);
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -14, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 반지 Tier 3+: 공전 위습
  if (ringTier.tier >= 3) {
    const cnt = ringTier.tier >= 6 ? 4 : ringTier.tier >= 4 ? 3 : 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < cnt; i++) {
      const a = time * 3.4 + (i * Math.PI * 2) / cnt;
      const wx = x + Math.cos(a) * 32;
      const wy = y - 10 + Math.sin(a) * 20;
      ctx.fillStyle = ringTier.primaryColor;
      ctx.beginPath();
      ctx.arc(wx, wy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(wx, wy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawTopViewEnemy(
  ctx: CanvasRenderingContext2D,
  e: TopViewEnemyRender,
  time: number
): void {
  const { x, y, archetype, role, facingLeft, hitFlash } = e;
  const s = archetype.scale;
  const bob = Math.abs(Math.sin(time * 6.5 + e.id)) * 3;

  // 바닥 그림자 & 보스 오라 고리
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 10 * s, 16 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (role === 'midboss' || role === 'floorboss') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = archetype.accentColor;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 8 * s, 26 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const sprite =
    archetype.spriteKey === 'floorboss'
      ? ASSETS.bossFloor
      : archetype.spriteKey === 'midboss'
        ? ASSETS.bossMid
        : archetype.spriteKey === 'skeleton'
          ? ASSETS.mobSkeleton
          : ASSETS.mobGoblin;

  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(facingLeft ? -1 : 1, 1);

  const baseSize = 68 * s;
  if (sprite) {
    if (hitFlash > 0) {
      ctx.filter = 'brightness(2.4)';
    }
    ctx.drawImage(sprite, -baseSize / 2, -baseSize * 0.78, baseSize, baseSize);
    ctx.filter = 'none';
  } else {
    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : archetype.tintColor;
    ctx.beginPath();
    ctx.arc(0, -14 * s, 15 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 몬스터 머리 위 체력바
  const barW = 34 * Math.min(1.6, s);
  const barY = y - baseSize * 0.82 - 6;
  ctx.fillStyle = 'rgba(9, 13, 24, 0.85)';
  ctx.fillRect(x - barW / 2, barY, barW, 5);
  const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
  ctx.fillStyle =
    role === 'floorboss'
      ? '#f43f5e'
      : role === 'midboss'
        ? '#fb923c'
        : '#ef4444';
  ctx.fillRect(x - barW / 2, barY, barW * ratio, 5);

  if (e.telegraphProgress > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${archetype.heavySkillName ?? '강타'}!`, x, barY - 6);
  }
}

function drawMinimapRadar(
  ctx: CanvasRenderingContext2D,
  opts: {
    viewW: number;
    worldW: number;
    worldH: number;
    heroX: number;
    heroY: number;
    enemies: TopViewEnemyRender[];
    time: number;
  }
): void {
  const size = 78;
  const mx = opts.viewW - size - 10;
  const my = 56;

  ctx.save();
  ctx.fillStyle = 'rgba(9, 13, 26, 0.82)';
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(mx, my, size, size, 9);
  ctx.fill();
  ctx.stroke();

  // 몬스터 점 표시
  for (const e of opts.enemies) {
    const px = mx + (e.x / opts.worldW) * size;
    const py = my + (e.y / opts.worldH) * size;
    const isBoss = e.role !== 'normal';
    ctx.fillStyle =
      e.role === 'floorboss'
        ? '#f43f5e'
        : e.role === 'midboss'
          ? '#fb923c'
          : '#ef4444';
    ctx.beginPath();
    ctx.arc(
      px,
      py,
      isBoss ? 4.2 + Math.sin(opts.time * 7) * 0.8 : 2.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // 내 캐릭터 위치 (청록·황금 마커)
  const hx = mx + (opts.heroX / opts.worldW) * size;
  const hy = my + (opts.heroY / opts.worldH) * size;
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(hx, hy, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawScreenVfx2D(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  slashes: Slash2D[],
  waves: WaveProj2D[],
  bolts: Bolt2D[],
  pillars: Pillar2D[],
  particles: Particle2D[],
  afterImages: AfterImage2D[],
  loots: LootOrb2D[],
  wisps: WispShot2D[],
  texts: FloatingText2D[]
): void {
  ctx.save();
  ctx.translate(ox, oy);

  // 회피/돌진 잔상
  for (const ai of afterImages) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (ai.life / ai.maxLife) * 0.5;
    ctx.fillStyle = ai.color;
    ctx.beginPath();
    ctx.arc(ai.x, ai.y - 12, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 자석 전리품 오브 (골드 코인 & 강화석 크리스탈)
  for (const lt of loots) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = lt.isStone ? '#38bdf8' : '#facc15';
    ctx.beginPath();
    ctx.arc(lt.x, lt.y, lt.isStone ? 5.5 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 하늘 빛기둥 & 천벌의 성검
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const pil of pillars) {
    const t = pil.life / pil.maxLife;
    ctx.globalAlpha = Math.min(1, t * 1.4);
    const g = ctx.createLinearGradient(
      pil.x - pil.width / 2,
      0,
      pil.x + pil.width / 2,
      0
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.25, pil.color);
    g.addColorStop(0.5, pil.coreColor);
    g.addColorStop(0.75, pil.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(pil.x - pil.width / 2, pil.y - 340, pil.width, 340);

    const ringR = (1 - t) * pil.width * 1.6 + 12;
    ctx.strokeStyle = pil.coreColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pil.x, pil.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    if (pil.isGiantSword) {
      const dropY = pil.y - t * 24;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(pil.x - 9, dropY - 88);
      ctx.lineTo(pil.x + 9, dropY - 88);
      ctx.lineTo(pil.x + 5, dropY - 12);
      ctx.lineTo(pil.x, dropY);
      ctx.lineTo(pil.x - 5, dropY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(pil.x - 20, dropY - 93, 40, 6);
    }
  }
  ctx.restore();

  // 360° 방향성 초승달 검기 투사체
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const wv of waves) {
    ctx.save();
    ctx.translate(wv.x, wv.y);
    ctx.rotate(wv.angle);
    ctx.globalAlpha = Math.min(1, (wv.life / wv.maxLife) * 1.5);
    ctx.strokeStyle = wv.color;
    ctx.lineWidth = 7 + wv.tier * 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-8, 0, wv.radius, -0.85, 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(-6, 0, wv.radius, -0.7, 0.7);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 360° 참격 궤적
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const sl of slashes) {
    const ratio = sl.life / sl.maxLife;
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.rotate(sl.angle);
    ctx.globalAlpha = ratio;
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = sl.thickness * ratio;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius, -sl.spread / 2, sl.spread / 2);
    ctx.stroke();

    ctx.strokeStyle = sl.coreColor;
    ctx.lineWidth = Math.max(2, sl.thickness * 0.35 * ratio);
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius * 0.95, -sl.spread * 0.42, sl.spread * 0.42);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 연쇄 번개
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of bolts) {
    if (b.points.length < 2) continue;
    ctx.globalAlpha = b.life / b.maxLife;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.width + 2;
    ctx.beginPath();
    b.points.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, b.width * 0.45);
    ctx.stroke();
  }
  ctx.restore();

  // 비전 위습 유도탄
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const wp of wisps) {
    ctx.fillStyle = wp.color;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 파티클 스파크
  for (const pt of particles) {
    ctx.save();
    if (pt.glow) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, (pt.life / pt.maxLife) * pt.alpha);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 플로팅 데미지 & 회피 텍스트
  for (const ft of texts) {
    const ratio = ft.life / ft.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * 1.6);
    ctx.font = `800 ${Math.round(13 * ft.scale)}px "Pretendard", "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(9, 13, 24, 0.92)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();
}
