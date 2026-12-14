export interface GameAssets {
  campBg: HTMLImageElement | null;
  heroCamp: HTMLCanvasElement | null;
  mapRuins: HTMLImageElement | null;
  mapBoss: HTMLImageElement | null;
  vfxCircle: HTMLImageElement | null;
  vfxWings: HTMLImageElement | null;
  heroTop: HTMLCanvasElement | null;
  mobGoblin: HTMLCanvasElement | null;
  mobSkeleton: HTMLCanvasElement | null;
  bossMid: HTMLCanvasElement | null;
  bossFloor: HTMLCanvasElement | null;
}

export const ASSETS: GameAssets = {
  campBg: null,
  heroCamp: null,
  mapRuins: null,
  mapBoss: null,
  vfxCircle: null,
  vfxWings: null,
  heroTop: null,
  mobGoblin: null,
  mobSkeleton: null,
  bossMid: null,
  bossFloor: null
};

function loadRawImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 외곽 코너 BFS 플러드필 + 닫힌 내부 배경 구멍(팔·검·망토·다리 사이 등) 정밀 투명화 + 하단 여백 자동 트림:
 * 캐릭터 내부의 흰 갑옷/은발/눈 흰자위는 100% 보존하면서 바깥 배경과 닫힌 흰색 배경 영역만 깔끔하게 제거하고,
 * 스프라이트 최하단이 실제 부츠 바닥에 정확히 일치하도록 정렬합니다.
 */
export function extractForegroundSprite(
  img: HTMLImageElement,
  tolerance = 52
): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  const visited = new Uint8Array(total);

  // 1) 네 모서리의 평균 배경색 샘플링
  const corners = [0, w - 1, (h - 1) * w, total - 1];
  let bgR = 0,
    bgG = 0,
    bgB = 0;
  for (const idx of corners) {
    bgR += data[idx * 4];
    bgG += data[idx * 4 + 1];
    bgB += data[idx * 4 + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfBorderBg = (px: number, py: number) => {
    const idx = py * w + px;
    if (visited[idx]) return;
    const o = idx * 4;
    const dist = Math.hypot(
      data[o] - bgR,
      data[o + 1] - bgG,
      data[o + 2] - bgB
    );
    if (dist <= tolerance * 1.35) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBorderBg(x, 0);
    pushIfBorderBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBorderBg(0, y);
    pushIfBorderBg(w - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = (curr / w) | 0;
    const o = curr * 4;
    const dist = Math.hypot(
      data[o] - bgR,
      data[o + 1] - bgG,
      data[o + 2] - bgB
    );

    if (dist <= tolerance) {
      data[o + 3] = 0;
    } else {
      const feather = Math.min(
        1,
        (dist - tolerance) / (tolerance * 0.45)
      );
      data[o + 3] = Math.floor(255 * feather);
      continue;
    }

    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < w - 1 ? curr + 1 : -1,
      cy > 0 ? curr - w : -1,
      cy < h - 1 ? curr + w : -1
    ];
    for (const n of neighbors) {
      if (n >= 0 && !visited[n]) {
        const no = n * 4;
        if (
          Math.hypot(data[no] - bgR, data[no + 1] - bgG, data[no + 2] - bgB) <=
          tolerance * 1.45
        ) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }
  }

  // 2) 닫힌 내부 배경 구멍(팔·검·망토·허리·다리·머리카락 사이 등) 정밀 검출 및 제거
  //    - 검은 윤곽선의 1~2px 안티앨리어싱 회색 경계를 넘어 3px 바깥 실제 픽셀을 샘플링하여
  //      어두운 라인아트/유채색 파츠로 둘러싸인 순백 배경 구멍은 100% 투명화하고,
  //      흰 갑옷·은백발·눈 흰자위/치아는 안전하게 보존합니다.
  const bgBrightness = (bgR + bgG + bgB) / 3;
  if (bgBrightness >= 235) {
    // 먼저 캐릭터 전체 대략적인 상하 범위를 구해 얼굴(눈/입) 보호 영역 계산
    let approxTopY = 0;
    for (let y = 0; y < h; y++) {
      let rowOpaque = false;
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 128) {
          rowOpaque = true;
          break;
        }
      }
      if (rowOpaque) {
        approxTopY = y;
        break;
      }
    }

    const holeVisited = new Uint8Array(total);
    const compBuf = new Int32Array(total);
    const minHoleArea = Math.max(16, Math.round(total * 0.00008));

    const isHolePixel = (idx: number): boolean => {
      const o = idx * 4;
      if (data[o + 3] === 0) return false;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 26) return false;
      return Math.hypot(r - bgR, g - bgG, b - bgB) <= tolerance;
    };

    const dirs: [number, number][] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1]
    ];

    for (let startIdx = 0; startIdx < total; startIdx++) {
      if (holeVisited[startIdx]) continue;
      const so = startIdx * 4;
      if (data[so + 3] === 0) continue;
      // 시드는 순수 배경 흰색(>=251)에서만 시작
      if (data[so] < 251 || data[so + 1] < 251 || data[so + 2] < 251) continue;
      if (
        Math.max(data[so], data[so + 1], data[so + 2]) -
          Math.min(data[so], data[so + 1], data[so + 2]) >
        5
      ) {
        continue;
      }

      let cHead = 0;
      let cTail = 0;
      holeVisited[startIdx] = 1;
      compBuf[cTail++] = startIdx;

      let pureCoreCount = 0;
      let sumY = 0;
      let sumX = 0;
      let rayTotal = 0;
      let rayWhiteCloth = 0;

      while (cHead < cTail) {
        const curr = compBuf[cHead++];
        const cx = curr % w;
        const cy = (curr / w) | 0;
        const co = curr * 4;
        sumX += cx;
        sumY += cy;

        if (
          data[co] >= 248 &&
          data[co + 1] >= 248 &&
          data[co + 2] >= 248 &&
          Math.max(data[co], data[co + 1], data[co + 2]) -
            Math.min(data[co], data[co + 1], data[co + 2]) <=
            6
        ) {
          pureCoreCount++;
        }

        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const n = ny * w + nx;
          if (isHolePixel(n)) {
            if (!holeVisited[n]) {
              holeVisited[n] = 1;
              compBuf[cTail++] = n;
            }
          } else {
            // 안티앨리어싱 1~2px 회색 테두리를 건너뛰고 3px 바깥 실제 재질/윤곽선 픽셀 확인
            const tx = Math.max(0, Math.min(w - 1, cx + dx * 3));
            const ty = Math.max(0, Math.min(h - 1, cy + dy * 3));
            const to = (ty * w + tx) * 4;
            rayTotal++;
            if (data[to + 3] > 64) {
              const tr = data[to];
              const tg = data[to + 1];
              const tb = data[to + 2];
              const tMin = Math.min(tr, tg, tb);
              const tSat = Math.max(tr, tg, tb) - tMin;
              // 3px 바깥도 여전히 밝은 무채색(흰 갑옷·흰 블라우스·은백발 면 내부)인 경우
              if (tMin >= 188 && tSat <= 28) {
                rayWhiteCloth++;
              }
            }
          }
        }
      }

      const area = cTail;
      if (area < minHoleArea) continue;

      const avgX = sumX / area;
      const avgY = sumY / area;
      // 얼굴 영역 내의 작은 눈 흰자위·치아 보호
      const isFaceEyeOrTeeth =
        area < Math.max(95, total * 0.00048) &&
        avgY < approxTopY + h * 0.17 &&
        Math.abs(avgX - w * 0.5) < w * 0.13;
      if (isFaceEyeOrTeeth) continue;

      const pureRatio = pureCoreCount / area;
      const whiteClothRatio = rayTotal > 0 ? rayWhiteCloth / rayTotal : 1;

      if (pureRatio >= 0.24 && whiteClothRatio <= 0.34) {
        for (let i = 0; i < area; i++) {
          const idx = compBuf[i];
          data[idx * 4 + 3] = 0;
        }
        // 외곽선과 맞닿은 1~2px 안티앨리어싱 프린지 소프트 페더링 (흰 테두리 잔상 제거)
        for (let i = 0; i < area; i++) {
          const idx = compBuf[i];
          const cx = idx % w;
          const cy = (idx / w) | 0;
          for (let oy = -2; oy <= 2; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
              if (ox === 0 && oy === 0) continue;
              const nx = cx + ox;
              const ny = cy + oy;
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
              const no = (ny * w + nx) * 4;
              if (data[no + 3] === 0) continue;
              const dist = Math.hypot(
                data[no] - bgR,
                data[no + 1] - bgG,
                data[no + 2] - bgB
              );
              if (dist <= tolerance * 1.45) {
                const feather = Math.max(
                  0,
                  Math.min(1, (dist - tolerance) / (tolerance * 0.45))
                );
                data[no + 3] = Math.min(data[no + 3], Math.floor(255 * feather));
              }
            }
          }
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // 3) 상·하단 투명 여백 자동 트림 (가로 중심축 w/2 대칭은 유지하여 기본↔레전더리 1:1 정렬 보존,
  //    최하단을 실제 부츠 바닥 픽셀에 딱 맞춰 공중 부양 현상을 원천 제거)
  let minY = h;
  let maxY = -1;
  let maxHalfX = 0;
  const centerX = w * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 24) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const dx = Math.abs(x - centerX);
        if (dx > maxHalfX) maxHalfX = dx;
      }
    }
  }

  if (maxY <= minY) {
    return canvas;
  }

  const cropTop = Math.max(0, minY - 2);
  const cropBottom = Math.min(h - 1, maxY); // 하단은 부츠 끝 픽셀에 정확히 밀착
  const halfW = Math.min(Math.ceil(w * 0.5), Math.ceil(maxHalfX + 4));
  const cropLeft = Math.max(0, Math.floor(centerX - halfW));
  const cropRight = Math.min(w - 1, Math.ceil(centerX + halfW));

  const trimmedW = Math.max(1, cropRight - cropLeft + 1);
  const trimmedH = Math.max(1, cropBottom - cropTop + 1);

  const trimmed = document.createElement('canvas');
  trimmed.width = trimmedW;
  trimmed.height = trimmedH;
  const tCtx = trimmed.getContext('2d')!;
  tCtx.drawImage(
    canvas,
    cropLeft,
    cropTop,
    trimmedW,
    trimmedH,
    0,
    0,
    trimmedW,
    trimmedH
  );
  return trimmed;
}

export async function preloadAllAssets(): Promise<void> {
  const [
    campBg,
    heroCampRaw,
    mapRuins,
    mapBoss,
    vfxCircle,
    vfxWings,
    heroTopRaw,
    mobGoblinRaw,
    mobSkeletonRaw,
    bossMidRaw,
    bossFloorRaw
  ] = await Promise.all([
    loadRawImage('./assets/camp_bg.png'),
    loadRawImage('./assets/hero_camp.png'),
    loadRawImage('./assets/map_ruins.png'),
    loadRawImage('./assets/map_boss.png'),
    loadRawImage('./assets/vfx_circle.png'),
    loadRawImage('./assets/vfx_wings.png'),
    loadRawImage('./assets/hero_top.png'),
    loadRawImage('./assets/mob_goblin.png'),
    loadRawImage('./assets/mob_skeleton.png'),
    loadRawImage('./assets/boss_mid.png'),
    loadRawImage('./assets/boss_floor.png')
  ]);

  ASSETS.campBg = campBg;
  ASSETS.mapRuins = mapRuins;
  ASSETS.mapBoss = mapBoss;
  ASSETS.vfxCircle = vfxCircle;
  ASSETS.vfxWings = vfxWings;

  if (heroCampRaw) ASSETS.heroCamp = extractForegroundSprite(heroCampRaw, 55);
  if (heroTopRaw) ASSETS.heroTop = extractForegroundSprite(heroTopRaw, 55);
  if (mobGoblinRaw) ASSETS.mobGoblin = extractForegroundSprite(mobGoblinRaw, 55);
  if (mobSkeletonRaw) ASSETS.mobSkeleton = extractForegroundSprite(mobSkeletonRaw, 55);
  if (bossMidRaw) ASSETS.bossMid = extractForegroundSprite(bossMidRaw, 55);
  if (bossFloorRaw) ASSETS.bossFloor = extractForegroundSprite(bossFloorRaw, 55);
}
