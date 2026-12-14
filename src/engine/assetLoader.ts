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
 * 외곽 코너에서 시작하는 BFS 플러드필 배경 제거(Alpha Matting):
 * 캐릭터 내부의 흰색/밝은 하이라이트는 100% 보존하면서 바깥 흰색 배경만 깔끔하게 투명화합니다.
 */
function extractForegroundSprite(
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

  // 네 모서리의 평균 배경색 샘플링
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

    // 경계선 소프트 페더링
    if (dist <= tolerance) {
      data[o + 3] = 0;
    } else {
      const feather = Math.min(
        1,
        (dist - tolerance) / (tolerance * 0.45)
      );
      data[o + 3] = Math.floor(255 * feather);
      continue; // 경계 안쪽 윤곽선에서 확산 정지
    }

    if (cx > 0 && !visited[curr - 1]) {
      const n = curr - 1;
      const no = n * 4;
      if (
        Math.hypot(data[no] - bgR, data[no + 1] - bgG, data[no + 2] - bgB) <=
        tolerance * 1.45
      ) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cx < w - 1 && !visited[curr + 1]) {
      const n = curr + 1;
      const no = n * 4;
      if (
        Math.hypot(data[no] - bgR, data[no + 1] - bgG, data[no + 2] - bgB) <=
        tolerance * 1.45
      ) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cy > 0 && !visited[curr - w]) {
      const n = curr - w;
      const no = n * 4;
      if (
        Math.hypot(data[no] - bgR, data[no + 1] - bgG, data[no + 2] - bgB) <=
        tolerance * 1.45
      ) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cy < h - 1 && !visited[curr + w]) {
      const n = curr + w;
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

  ctx.putImageData(imgData, 0, 0);
  return canvas;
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
