import { HeroClassId, HeroSkinIndex } from '../types';

const ALL_CLASSES: HeroClassId[] = [
  'guardian',
  'ranger',
  'priest',
  'sorcerer',
  'assassin'
];

const SKIN_INDICES: HeroSkinIndex[] = [1, 2, 3, 4, 5];

const avatarCache = new Map<string, HTMLImageElement>();

function avatarKey(classId: HeroClassId, skinIndex: HeroSkinIndex): string {
  return `${classId}_${skinIndex}`;
}

export function buildClassAvatarPath(
  classId: HeroClassId,
  skinIndex: HeroSkinIndex
): string {
  const num = String(skinIndex).padStart(2, '0');
  return `./assets/squad/classes/${classId}/avatar_${num}.png`;
}

function loadOptionalImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 16) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function preloadAllAssets(): Promise<void> {
  const tasks: Promise<void>[] = [];

  for (const cls of ALL_CLASSES) {
    for (const idx of SKIN_INDICES) {
      const path = buildClassAvatarPath(cls, idx);
      tasks.push(
        loadOptionalImage(path).then((img) => {
          if (img) {
            avatarCache.set(avatarKey(cls, idx), img);
          }
        })
      );
    }
  }

  await Promise.all(tasks);
}

export function getClassAvatarImage(
  classId: HeroClassId,
  skinIndex: HeroSkinIndex
): HTMLImageElement | null {
  return avatarCache.get(avatarKey(classId, skinIndex)) ?? null;
}

export function getLoadedSkinsForClass(classId: HeroClassId): HeroSkinIndex[] {
  return SKIN_INDICES.filter((idx) => avatarCache.has(avatarKey(classId, idx)));
}
