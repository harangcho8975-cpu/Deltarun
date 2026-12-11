import Phaser from 'phaser';
import { paintPlaceholder } from './placeholderArt';

export interface ManifestEntry {
  key: string;
  type: 'image' | 'spritesheet' | 'audio';
  /** null이거나 로드에 실패하면 플레이스홀더를 만든다 */
  path: string | null;
  width?: number;
  height?: number;
  frames?: number;
  frameRate?: number;
  /** 애니메이션 반복 (-1 = 계속, 0 = 한 번 재생 후 마지막 프레임 유지). 기본 -1 */
  repeat?: number;
  /** '#rrggbb' 또는 '#rrggbbaa' */
  placeholderColor?: string;
  /** 배경용: 아래에서부터 채울 비율 (0~1) */
  placeholderFill?: number;
}

export const MANIFEST_KEY = 'manifest';

/** 배포마다 바뀌는 번호 (vite.config.ts). 파일 주소 뒤에 붙여 예전 그림이 캐시에서 나오지 않게 한다 */
export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
export const bust = (url: string) => `${url}?v=${BUILD_ID}`;
export const ANIM_PREFIX = 'anim_';

/** 매니페스트 항목을 로더에 넣는다. 경로가 없는 항목은 건너뛴다. */
export function queueAssets(scene: Phaser.Scene, manifest: ManifestEntry[]): void {
  for (const e of manifest) {
    if (!e.path) continue;
    const url = bust(`assets/${e.path}`);
    if (e.type === 'audio') scene.load.audio(e.key, url);
    else if (e.type === 'spritesheet') scene.load.spritesheet(e.key, url, { frameWidth: e.width!, frameHeight: e.height! });
    else scene.load.image(e.key, url);
  }
}

/** 그림 파일이 없을 때 임시 그림을 만든다 (placeholderArt.ts). 프레임이 여럿이면 가로로 나란히 그리고 번호 프레임을 등록한다. */
export function makePlaceholder(scene: Phaser.Scene, e: ManifestEntry): void {
  const frames = e.frames ?? 1;
  const w = e.width ?? 64;
  const h = e.height ?? 64;
  if (scene.textures.exists(e.key)) scene.textures.remove(e.key);
  const tex = scene.textures.createCanvas(e.key, w * frames, h);
  if (!tex) return;
  const ctx = tex.getContext();
  const color = e.placeholderColor ?? '#cccccc';
  for (let i = 0; i < frames; i++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * w, 0, w, h);
    ctx.clip();
    ctx.translate(i * w, 0);
    if (!paintPlaceholder(ctx, e.key, w, h, color, i)) {
      // 모르는 키: 색만 칠한 둥근 사각형
      const fill = e.placeholderFill ?? 1;
      const top = Math.round(h * (1 - fill));
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(2, top + 2, w - 4, h - top - 4, Math.min(12, w / 4));
      ctx.fill();
    }
    ctx.restore();
    tex.add(i, 0, i * w, 0, w, h);
  }
  tex.refresh();
}

/** 프레임이 여럿인 항목은 애니메이션 anim_<key>로 등록 */
export function registerAnimations(scene: Phaser.Scene, manifest: ManifestEntry[]): void {
  for (const e of manifest) {
    if (e.type === 'audio') continue;
    const key = ANIM_PREFIX + e.key;
    if (scene.anims.exists(key)) scene.anims.remove(key);
    const frames = e.frames ?? 1;
    scene.anims.create({
      key,
      frames: Array.from({ length: frames }, (_, i) => ({ key: e.key, frame: frames > 1 ? i : undefined })),
      frameRate: e.frameRate ?? 8,
      repeat: e.repeat ?? -1,
    });
  }
}
