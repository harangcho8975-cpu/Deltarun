import { describe, expect, it } from 'vitest';
import { modsFor } from '../src/data/equipment';
import { CHAR_MAX_LEVEL, charBonus, EQUIP_MAX_LEVEL, equipUpgradeCost, scaleEffect } from '../src/data/upgrade';
import { SaveStore, type KeyValueStorage } from '../src/save/SaveStore';

const mem = (): KeyValueStorage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe('장비 강화', () => {
  it('같은 장비 1개와 코인으로 한 단계, 최대 7강', () => {
    const s = new SaveStore(mem());
    s.addCoins(100_000);
    for (let i = 0; i < 10; i++) s.addEquipment('armor');
    expect(s.equipLevel('armor')).toBe(1);
    const before = s.data.coins;
    expect(s.upgradeEquip('armor')).toBe('ok');
    expect(s.equipLevel('armor')).toBe(2);
    expect(s.data.equipment.owned.armor).toBe(9); // 1개 소모
    expect(s.data.coins).toBe(before - equipUpgradeCost('epic', 1));
    for (let i = 0; i < 10; i++) s.upgradeEquip('armor');
    expect(s.equipLevel('armor')).toBe(EQUIP_MAX_LEVEL);
    expect(s.upgradeEquip('armor')).toBe('max');
  });
  it('재료(같은 장비 하나 더)나 코인이 없으면 강화되지 않는다', () => {
    const s = new SaveStore(mem());
    s.addEquipment('sneakers');
    expect(s.upgradeEquip('sneakers')).toBe('no_copy');
    s.addEquipment('sneakers');
    s.spendCoins(s.data.coins);
    expect(s.upgradeEquip('sneakers')).toBe('coins');
    expect(s.equipLevel('sneakers')).toBe(1);
  });
  it('강화할수록 효과가 커진다 (7강은 2.5배)', () => {
    expect(scaleEffect({ maxHpBonus: 20 }, 7)).toEqual({ maxHpBonus: 50 });
    expect(scaleEffect({ hpDrainMul: 0.8 }, 7).hpDrainMul).toBeCloseTo(0.5);
    expect(modsFor(['armor'], { armor: 3 }).maxHpBonus).toBe(30);
  });
  it('강화 레벨은 저장된다', () => {
    const st = mem();
    const s = new SaveStore(st);
    s.addCoins(10_000);
    s.addEquipment('pouch');
    s.addEquipment('pouch');
    s.upgradeEquip('pouch');
    expect(new SaveStore(st).equipLevel('pouch')).toBe(2);
  });
});

describe('캐릭터 강화', () => {
  it('중복으로 얻은 캐릭터를 레벨만큼 써서 강화, 최대 10 (모두 45개)', () => {
    const s = new SaveStore(mem());
    for (let i = 0; i < 50; i++) s.addCharacter('orange');
    expect(s.charCopies('orange')).toBe(50);
    expect(s.upgradeCharacter('orange')).toBe('ok'); // 1개
    expect(s.charCopies('orange')).toBe(49);
    expect(s.upgradeCharacter('orange')).toBe('ok'); // 2개
    expect(s.charCopies('orange')).toBe(47);
    while (s.upgradeCharacter('orange') === 'ok');
    expect(s.charLevel('orange')).toBe(CHAR_MAX_LEVEL);
    expect(s.charCopies('orange')).toBe(5);
    expect(s.upgradeCharacter('orange')).toBe('max');
  });
  it('재료가 모자라거나 없는 캐릭터는 강화되지 않는다', () => {
    const s = new SaveStore(mem());
    expect(s.upgradeCharacter('orange')).toBe('no_copy');
    expect(s.upgradeCharacter('jevil')).toBe('not_owned');
  });
  it('레벨마다 체력 +3, 젤리 점수 +2%', () => {
    expect(charBonus(1)).toEqual({});
    expect(charBonus(10)).toEqual({ maxHpBonus: 27, jellyScorePct: 18 });
  });
});
