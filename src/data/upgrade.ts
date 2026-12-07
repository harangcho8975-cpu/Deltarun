// 강화 규칙. 장비: 같은 장비 1개 + 코인으로 한 단계 (최대 7강). 캐릭터: 같은 캐릭터를 단계마다 조금씩 더 많이 써서 (최대 10레벨).
import type { Modifiers } from '../sim/modifiers';
import type { Rarity } from './characters';

export const EQUIP_MAX_LEVEL = 7;
export const CHAR_MAX_LEVEL = 10;

/** 장비 강화 비용 (코인): 등급 기본값 × 지금 레벨 */
const EQUIP_COST: Record<Rarity, number> = { common: 40, rare: 90, epic: 180, legendary: 350 };
export function equipUpgradeCost(rarity: Rarity, level: number): number {
  return EQUIP_COST[rarity] * level;
}

/** 장비 효과 배율: 1강 ×1.0 → 7강 ×2.5 */
export function equipScale(level: number): number {
  return 1 + 0.25 * (Math.max(1, Math.min(EQUIP_MAX_LEVEL, level)) - 1);
}

/** 레벨에 맞춰 장비 효과를 키운다. 정수 효과는 반올림, 체력 감소 배율은 줄어드는 폭을 키운다 */
export function scaleEffect(e: Partial<Modifiers>, level: number): Partial<Modifiers> {
  const k = equipScale(level);
  const out: Partial<Modifiers> = {};
  for (const [key, v] of Object.entries(e) as [keyof Modifiers, number][]) {
    if (key === 'hpDrainMul') out.hpDrainMul = Math.max(0.3, 1 - (1 - v) * k);
    else if (key === 'passiveMagnetRadius') out.passiveMagnetRadius = Math.round(v * (1 + (k - 1) * 0.5));
    else out[key] = Math.round(v * k);
  }
  return out;
}

/** 캐릭터를 lv → lv+1 로 올리는 데 필요한 같은 캐릭터 수: 1, 2, 3 … 9 (1→10 모두 45개) */
export function charUpgradeNeed(level: number): number {
  return level;
}

/** 캐릭터 레벨 보너스: 레벨마다 최대 체력 +3, 젤리 점수 +2% */
export function charBonus(level: number): Partial<Modifiers> {
  const l = Math.max(1, Math.min(CHAR_MAX_LEVEL, level)) - 1;
  return l ? { maxHpBonus: 3 * l, jellyScorePct: 2 * l } : {};
}
