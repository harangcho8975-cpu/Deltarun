import Phaser from 'phaser';
import { ECONOMY } from '../config/economy';
import { RARITY } from '../data/characters';
import { describeEffect, equipment, equipmentById, type Equipment } from '../data/equipment';
import { saveStore } from '../save/store';
import { button, COLORS, panel, rarityPill, text, topBar } from '../ui/style';
import { EQUIP_MAX_LEVEL, equipUpgradeCost, scaleEffect } from '../data/upgrade';
import type { PickContext } from './CharacterListScene';

const W = 1280;
const H = 720;
const SLOT_W = 380;
const SLOT_H = 130;
const SLOT_Y = 205;
const CARD_W = 232;
const CARD_H = 116;
const CARD_GAP = 12;
const COLS = 5;
const GRID_TOP = 316;

/**
 * 장비 화면: 위쪽에 장착 슬롯 3개, 아래쪽에 모든 장비(가진 것은 밝게, 못 가진 것은 어둡게).
 * 준비 화면에서 열면('pick') 가진 장비를 눌러 장착·해제하고, 슬롯을 눌러 해제한다. 슬롯이 가득 차면 장착되지 않는다.
 * 로비에서 열면('view') 구경만 한다.
 */
export class EquipmentScene extends Phaser.Scene {
  private ctx: PickContext = { mode: 'view' };
  private infoId?: string;

  constructor() {
    super('Equipment');
  }

  init(data?: Partial<PickContext> & { toast?: string; info?: string }): void {
    this.ctx = { mode: data?.mode ?? 'view', stageId: data?.stageId };
    this.infoId = data?.info;
  }

  private back(): void {
    if (this.ctx.mode === 'pick') this.scene.start('Ready', { stageId: this.ctx.stageId });
    else this.scene.start('Lobby');
  }

  create(data?: { toast?: string }): void {
    this.add.tileSprite(0, 0, W, H, 'bg_far').setOrigin(0);
    this.add.rectangle(0, 0, W, H, COLORS.panel, 0.82).setOrigin(0);

    const eq = saveStore.data.equipment;
    const owned = equipment.filter((e) => eq.owned[e.id]).length;

    // 머리줄
    const pick = this.ctx.mode === 'pick';
    topBar(this, pick ? '장비 고르기' : '장비', () => this.back(), saveStore.data.coins);
    button(this, 1150, 292, 200, 48, '장비 뽑기', () => this.scene.start('Gacha'), COLORS.purple, 20);

    // 장착 슬롯
    text(this, 40, 108, `장착 중  ${eq.equipped.length} / ${ECONOMY.equipSlots}`, 22, '#ffffff', true);

    for (let i = 0; i < ECONOMY.equipSlots; i++) {
      const id = eq.equipped[i];
      this.slot(40 + SLOT_W / 2 + i * (SLOT_W + 30), SLOT_Y, id ? equipmentById(id) : undefined);
    }

    // 보유 장비
    text(this, 40, 292, `장비 목록  ${owned} / ${equipment.length}`, 22, '#ffffff', true).setOrigin(0, 0.5);
    equipment.forEach((e, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = 36 + CARD_W / 2 + col * (CARD_W + CARD_GAP);
      const y = GRID_TOP + CARD_H / 2 + row * (CARD_H + CARD_GAP);
      this.card(x, y, e);
    });

    if (data?.toast) {
      const t = text(this, 1030, 292, data.toast, 20, '#ffb3b3', true).setOrigin(1, 0.5);
      this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 500 });
    }

    if (this.infoId) this.openInfo(this.infoId);

    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => {
      if (ev.code === 'Escape' || ev.code === 'Backspace') this.back();
      if (ev.code === 'KeyG') this.scene.start('Gacha');
    });
  }

  private slot(x: number, y: number, e?: Equipment): void {
    const g = this.add.graphics();
    const r = e ? RARITY[e.rarity] : undefined;
    g.fillStyle(e ? 0xffffff : 0x2a2f45, e ? 0.96 : 0.85).fillRoundedRect(x - SLOT_W / 2, y - SLOT_H / 2, SLOT_W, SLOT_H, 16);
    g.lineStyle(4, r ? r.color : 0x4a5068, 1).strokeRoundedRect(x - SLOT_W / 2, y - SLOT_H / 2, SLOT_W, SLOT_H, 16);
    if (!e) {
      text(this, x, y - 10, '빈 슬롯', 26, '#8a90a8', true).setOrigin(0.5);

      return;
    }
    const lv = saveStore.equipLevel(e.id);
    text(this, x - SLOT_W / 2 + 18, y - SLOT_H / 2 + 14, e.name, 26, '#1a1a2e', true);
    text(this, x + SLOT_W / 2 - 16, y - SLOT_H / 2 + 16, `+${lv}`, 22, '#d98a00', true).setOrigin(1, 0);
    text(this, x - SLOT_W / 2 + 18, y - SLOT_H / 2 + 50, RARITY[e.rarity].label, 16, RARITY[e.rarity].css, true);
    text(this, x - SLOT_W / 2 + 18, y - SLOT_H / 2 + 74, describeEffect(scaleEffect(e.effect, lv)).join('\n'), 17, '#33384d').setWordWrapWidth(SLOT_W - 36, true);
    this.add.zone(x, y, SLOT_W, SLOT_H).setInteractive({ useHandCursor: true }).on('pointerup', () => this.openInfo(e.id));
  }

  private card(x: number, y: number, e: Equipment): void {
    const eq = saveStore.data.equipment;
    const count = eq.owned[e.id] ?? 0;
    const have = count > 0;
    const on = eq.equipped.includes(e.id);
    const r = RARITY[e.rarity];

    const g = this.add.graphics();
    g.fillStyle(have ? 0xffffff : 0x333851, have ? 0.95 : 0.7).fillRoundedRect(x - CARD_W / 2, y - CARD_H / 2, CARD_W, CARD_H, 12);
    g.lineStyle(on ? 6 : 3, on ? COLORS.accent : have ? r.color : 0x4a5068, 1).strokeRoundedRect(x - CARD_W / 2, y - CARD_H / 2, CARD_W, CARD_H, 12);

    const left = x - CARD_W / 2 + 12;
    if (!have) {
      text(this, left, y - CARD_H / 2 + 12, '???', 22, '#8a90a8', true);
      text(this, left, y - CARD_H / 2 + 42, r.label, 14, r.css, true).setAlpha(0.6);
      return;
    }
    text(this, left, y - CARD_H / 2 + 10, e.name, 20, '#1a1a2e', true);
    text(this, left, y - CARD_H / 2 + 36, r.label, 13, r.css, true);
    const lv = saveStore.equipLevel(e.id);
    text(this, left, y - CARD_H / 2 + 56, describeEffect(scaleEffect(e.effect, lv)).join('\n'), 14, '#33384d').setWordWrapWidth(CARD_W - 24, true);
    text(this, x + CARD_W / 2 - 10, y - CARD_H / 2 + 10, `+${lv}`, 17, '#d98a00', true).setOrigin(1, 0);
    if (count > 1) text(this, x + CARD_W / 2 - 10, y - CARD_H / 2 + 32, `재료 ${count - 1}`, 13, '#4a5068', true).setOrigin(1, 0);
    if (on) {
      const tag = this.add.graphics();
      tag.fillStyle(COLORS.accent, 1).fillRoundedRect(x + CARD_W / 2 - 66, y + CARD_H / 2 - 32, 56, 22, 11);
      text(this, x + CARD_W / 2 - 38, y + CARD_H / 2 - 21, '장착', 13, '#1a1a2e', true).setOrigin(0.5);
    }
    this.add.zone(x, y, CARD_W, CARD_H).setInteractive({ useHandCursor: true }).on('pointerup', () => this.openInfo(e.id));
  }

  /** 장비 정보: 레벨, 지금 효과 → 다음 효과, 강화(같은 장비 1개 + 코인), 장착(준비 화면에서 왔을 때) */
  private openInfo(id: string): void {
    const e = equipmentById(id);
    if (!e) return;
    const eq = saveStore.data.equipment;
    const count = eq.owned[id] ?? 0;
    const lv = saveStore.equipLevel(id);
    const r = RARITY[e.rarity];
    const max = lv >= EQUIP_MAX_LEVEL;
    const cost = equipUpgradeCost(e.rarity, lv);
    const items: Phaser.GameObjects.GameObject[] = [this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive()];
    items.push(panel(this, 300, 130, 680, 480, '장비 정보', r.color));
    items.push(
      text(this, 340, 180, e.name, 40, '#4a3520', true),
      rarityPill(this, 380, 244, r.label, r.color, 16),
      text(this, 940, 186, `+${lv}`, 44, '#d98a00', true).setOrigin(1, 0).setStroke('#8a5a00', 3),
      text(this, 940, 238, `/ ${EQUIP_MAX_LEVEL}`, 18, '#a08a68', true).setOrigin(1, 0),
    );
    const now = describeEffect(scaleEffect(e.effect, lv)).join('\n');
    items.push(text(this, 340, 290, '현재', 18, '#a08a68', true), text(this, 340, 316, now, 22, '#4a3520', true).setLineSpacing(4));
    if (!max) {
      const next = describeEffect(scaleEffect(e.effect, lv + 1)).join('\n');
      items.push(text(this, 660, 290, `+${lv + 1}`, 18, '#1e9c52', true), text(this, 660, 316, next, 22, '#1e9c52', true).setLineSpacing(4));
    }
    items.push(
      text(this, 340, 430, max ? '최대 강화' : `강화 재료  ${Math.max(0, count - 1)} / 1      코인  ${cost.toLocaleString()}`, 20, max ? '#1e9c52' : '#7a6048', true),
    );
    const up = button(this, this.ctx.mode === 'pick' ? 520 : 640, 530, 260, 76, max ? '최대' : '강화', () => {
      const res = saveStore.upgradeEquip(id);
      const toast = res === 'no_copy' ? '같은 장비가 하나 더 필요해요' : res === 'coins' ? '코인이 부족해요' : undefined;
      this.scene.restart({ ...this.ctx, info: id, toast });
    }, COLORS.green, 30);
    up.setEnabled(!max && count >= 2 && saveStore.data.coins >= cost);
    items.push(up);
    if (this.ctx.mode === 'pick') {
      const on = eq.equipped.includes(id);
      items.push(button(this, 790, 530, 240, 76, on ? '해제' : '장착', () => this.toggle(id), on ? 0xdfe6f5 : COLORS.yellow, 28));
    }
    items.push(button(this, 940, 160, 64, 56, '✕', () => this.scene.restart({ ...this.ctx }), 0xdfe6f5, 24));
    this.add.container(0, 0, items).setDepth(50);
  }

  private toggle(id: string): void {
    if (this.ctx.mode !== 'pick') return;
    const result = saveStore.toggleEquip(id);
    this.scene.restart({ ...this.ctx, toast: result === 'full' ? `슬롯이 가득 찼어요 (최대 ${ECONOMY.equipSlots}개)` : undefined });
  }
}
