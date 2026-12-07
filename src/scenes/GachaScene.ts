import Phaser from 'phaser';
import { ECONOMY } from '../config/economy';
import { characterById, characters, RARITY, type Rarity } from '../data/characters';
import { describeEffect, equipment, equipmentById } from '../data/equipment';
import { type Banner, pullCharacters, ratesFor } from '../gacha/characterGacha';
import { pull, type PullOutcome, type PullResult } from '../gacha/gacha';
import { saveStore } from '../save/store';
import { button, COLORS, drawIcon, hex, panel, shade, text, topBar, type Button } from '../ui/style';
import { fitImage } from './CharacterListScene';

const W = 1280;
const H = 720;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export type GachaMode = 'equipment' | 'character';

interface CardView {
  name: string;
  rarity: Rarity;
  line: string;
  portrait?: string;
}

function view(mode: GachaMode, id: string): CardView {
  if (mode === 'character') {
    const c = characterById(id);
    return { name: c.name, rarity: c.rarity, line: c.abilities.map((a) => a.name).join(' · ') || '능력 없음', portrait: `char_${c.id}` };
  }
  const e = equipmentById(id)!;
  return { name: e.name, rarity: e.rarity, line: describeEffect(e.effect)[0] ?? '' };
}

const ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];

/**
 * 뽑기: 왼쪽은 배너(보물 상자), 오른쪽은 1회·10회 버튼. 뽑으면 상자가 흔들리다 열리고, 카드가 한 장씩 뒤집힌다.
 * 처음 얻으면 NEW, 이미 있으면 강화 재료 +1.
 */
export class GachaScene extends Phaser.Scene {
  private mode: GachaMode = 'equipment';
  private banner: Banner = 'normal';
  private coinText!: Phaser.GameObjects.Text;
  private btn1!: Button;
  private btn10!: Button;
  private box!: Phaser.GameObjects.Container;
  private overlay: Phaser.GameObjects.Container | null = null;
  private busy = false;

  constructor() {
    super('Gacha');
  }

  init(data?: { mode?: GachaMode; banner?: Banner }): void {
    this.mode = data?.mode ?? 'equipment';
    this.banner = this.mode === 'character' ? (data?.banner ?? 'normal') : 'normal';
    this.overlay = null;
    this.busy = false;
  }

  private get costs() {
    return this.mode === 'character'
      ? { one: ECONOMY.charPullCost, ten: ECONOMY.charPull10Cost }
      : { one: ECONOMY.pullCost, ten: ECONOMY.pull10Cost };
  }

  private get bannerColor(): number {
    if (this.mode === 'equipment') return 0x3d9bff;
    return this.banner === 'pickup' ? 0xff6fa5 : 0x9b6bff;
  }

  create(): void {
    const ch = this.mode === 'character';
    this.add.rectangle(0, 0, W, H, 0x1d1838, 1).setOrigin(0);
    const sp = this.add.graphics();
    for (let i = 0; i < 40; i++) sp.fillStyle(0xffffff, 0.05 + (i % 4) * 0.04).fillCircle((i * 197) % W, 110 + ((i * 131) % 600), 1.5 + (i % 3));
    this.coinText = topBar(this, '', () => this.scene.start('Lobby'), saveStore.data.coins).coinLabel!;

    this.tab(520, '장비', !ch, () => this.scene.start('Gacha', { mode: 'equipment' }));
    this.tab(760, '캐릭터', ch, () => this.scene.start('Gacha', { mode: 'character' }));

    this.buildBanner();
    this.buildSide();
    this.refresh();

    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => {
      if (ev.code === 'Escape' || ev.code === 'Backspace') {
        if (this.overlay) this.closeOverlay();
        else this.scene.start('Lobby');
      }
      if (ev.code === 'Digit1') this.doPull(1);
      if (ev.code === 'Digit0') this.doPull(10);
      if (ev.code === 'Tab') {
        ev.preventDefault();
        this.scene.start('Gacha', { mode: ch ? 'equipment' : 'character' });
      }
    });
  }

  private tab(x: number, label: string, on: boolean, go: () => void): void {
    const b = button(this, x, 46, 220, 60, label, go, on ? COLORS.yellow : 0x4a4570, 26);
    if (on) b.disableInteractive();
  }

  // ───────── 왼쪽 배너 ─────────

  private buildBanner(): void {
    const color = this.bannerColor;
    const x = 40;
    const y = 116;
    const w = 700;
    const h = 500;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 6, y + 10, w, h, 28);
    g.fillStyle(shade(color, 0.55), 1).fillRoundedRect(x, y, w, h, 28);
    g.fillStyle(color, 1).fillRoundedRect(x, y, w, h * 0.62, { tl: 28, tr: 28, bl: 0, br: 0 });
    // 빛줄기 (배너 안쪽만)
    const rays = this.add.graphics();
    rays.fillStyle(0xffffff, 0.08);
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.3;
      rays.fillTriangle(x + w / 2, y + 300, x + w / 2 + Math.cos(a - 0.07) * 420, y + 300 + Math.sin(a - 0.07) * 420, x + w / 2 + Math.cos(a + 0.07) * 420, y + 300 + Math.sin(a + 0.07) * 420);
    }
    const mask = this.make.graphics({}, false).fillRoundedRect(x, y, w, h, 28).createGeometryMask();
    rays.setMask(mask);
    g.lineStyle(5, 0xffffff, 0.9).strokeRoundedRect(x, y, w, h, 28);

    const title = this.mode === 'equipment' ? '장비 뽑기' : this.banner === 'pickup' ? '카오스 킹 픽업' : '캐릭터 뽑기';
    text(this, x + 36, y + 30, title, 44, '#ffffff', true).setStroke(hex(shade(color, 0.4)), 8);
    const sub = this.mode === 'equipment' ? '달리기를 돕는 장비' : this.banner === 'pickup' ? `레전드 ${pct(ratesFor('pickup').legendary)} · 레전드는 모두 카오스 킹` : '새 친구와 함께 달리기';
    text(this, x + 38, y + 92, sub, 20, '#ffffff', true).setStroke(hex(shade(color, 0.4)), 4);

    this.box = this.add.container(x + w / 2, y + 320);
    if (this.banner === 'pickup') this.box.add(fitImage(this.add.image(0, 70, 'char_chaosking').setOrigin(0.5, 1), 220, 270));
    else this.box.add(this.drawChest());
    this.tweens.add({ targets: this.box, y: this.box.y - 8, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const total = this.mode === 'equipment' ? equipment.length : characters.length;
    const have = this.mode === 'equipment' ? equipment.filter((e) => saveStore.data.equipment.owned[e.id]).length : saveStore.data.ownedCharacters.length;
    text(this, x + 36, y + h - 54, `모은 ${this.mode === 'equipment' ? '장비' : '캐릭터'}  ${have} / ${total}`, 22, '#ffffff', true);
    button(this, x + w - 90, y + h - 40, 130, 50, '확률', () => this.showRates(), 0xffffff, 20);
  }

  private drawChest(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillEllipse(0, 102, 300, 40);
    g.fillStyle(0x8a4b1c, 1).fillRoundedRect(-130, -6, 260, 110, 18);
    g.fillStyle(0xb8682a, 1).fillRoundedRect(-130, -12, 260, 104, 18);
    g.fillStyle(0x8a4b1c, 1).fillRoundedRect(-140, -86, 280, 86, { tl: 60, tr: 60, bl: 10, br: 10 });
    g.fillStyle(0xc97a35, 1).fillRoundedRect(-140, -92, 280, 82, { tl: 60, tr: 60, bl: 10, br: 10 });
    g.fillStyle(0xffd23f, 1).fillRect(-140, -16, 280, 14).fillRect(-22, -92, 44, 196);
    g.fillStyle(0xfff3b0, 1).fillRoundedRect(-26, -26, 52, 46, 10);
    g.fillStyle(0x8a4b1c, 1).fillCircle(0, -6, 7);
    return g;
  }

  // ───────── 오른쪽 버튼 ─────────

  private buildSide(): void {
    const x = 1010;
    panel(this, 780, 116, 460, 500);
    text(this, x, 160, '1회', 24, '#7a6048', true).setOrigin(0.5);
    this.btn1 = this.pullButton(x, 236, 1);
    text(this, x, 336, '10회', 24, '#7a6048', true).setOrigin(0.5);
    this.btn10 = this.pullButton(x, 412, 10);
    const rib = this.add.graphics();
    rib.fillStyle(COLORS.pink, 1).fillRoundedRect(x - 140, 474, 280, 38, 19);
    text(this, x, 493, '레어 이상 1개 보장', 18, '#ffffff', true).setOrigin(0.5).setStroke('#a8305f', 4);
    text(this, x, 566, '중복은 강화 재료', 17, '#a08a68').setOrigin(0.5);
  }

  private pullButton(x: number, y: number, count: 1 | 10): Button {
    const cost = count === 1 ? this.costs.one : this.costs.ten;
    const b = button(this, x, y, 360, 96, '', () => this.doPull(count), count === 1 ? COLORS.yellow : COLORS.pink, 32);
    const g = this.add.graphics();
    g.fillStyle(0xc98a00, 1).fillCircle(-60, -2, 18);
    g.fillStyle(0xffd23f, 1).fillCircle(-60, -4, 18);
    g.lineStyle(3, 0xfff3b0, 1).strokeCircle(-60, -4, 11);
    const label = b.list[1] as Phaser.GameObjects.Text;
    label.setText(cost.toLocaleString()).setX(14);
    b.add(g);
    return b;
  }

  private refresh(): void {
    const c = saveStore.data.coins;
    this.coinText.setText(c.toLocaleString());
    this.btn1.setEnabled(c >= this.costs.one);
    this.btn10.setEnabled(c >= this.costs.ten);
  }

  // ───────── 뽑기 연출 ─────────

  private doPull(count: 1 | 10): void {
    if (this.busy) return;
    if (this.overlay) this.closeOverlay();
    const out: PullOutcome = this.mode === 'character' ? pullCharacters(saveStore, count, this.banner) : pull(saveStore, count);
    if (!out.ok) {
      this.toast('코인이 부족해요');
      return;
    }
    this.refresh();
    this.busy = true;
    this.tweens.add({
      targets: this.box,
      angle: { from: -6, to: 6 },
      duration: 70,
      yoyo: true,
      repeat: 4,
      onComplete: () => {
        this.box.setAngle(0);
        const best = Math.max(...out.results.map((r) => ORDER.indexOf(r.rarity)));
        const flash = this.add.rectangle(0, 0, W, H, best >= 2 ? RARITY[ORDER[best]].color : 0xffffff, 0.9).setOrigin(0).setDepth(80);
        this.tweens.add({ targets: flash, alpha: 0, duration: 450, onComplete: () => flash.destroy() });
        this.showResults(out.results);
        this.busy = false;
      },
    });
  }

  private showResults(list: PullResult[]): void {
    const items: Phaser.GameObjects.GameObject[] = [this.add.rectangle(0, 0, W, H, 0x0b0820, 0.85).setOrigin(0).setInteractive()];
    const big = list.length === 1;
    const w = big ? 300 : 200;
    const h = big ? 400 : 236;
    const cols = big ? 1 : 5;
    const gap = 22;
    const startX = (W - (cols * w + (cols - 1) * gap)) / 2 + w / 2;
    const startY = big ? 320 : 196;
    list.forEach((res, i) => {
      const x = startX + (i % cols) * (w + gap);
      const y = startY + Math.floor(i / cols) * (h + gap);
      const back = this.cardBack(x, y, w, h);
      const front = this.cardFront(x, y, w, h, res, big).setVisible(false);
      front.scaleX = 0;
      items.push(back, front);
      back.setScale(0.6).setAlpha(0);
      this.tweens.add({ targets: back, scale: 1, alpha: 1, delay: i * 50, duration: 200, ease: 'Back.easeOut' });
      this.tweens.add({
        targets: back,
        scaleX: 0,
        delay: 450 + i * 120,
        duration: 140,
        onComplete: () => {
          front.setVisible(true);
          this.tweens.add({ targets: front, scaleX: 1, duration: 160, ease: 'Back.easeOut' });
          if (ORDER.indexOf(res.rarity) >= 2) this.burst(x, y, RARITY[res.rarity].color);
        },
      });
    });
    const again = list.length === 1 ? 1 : 10;
    items.push(
      button(this, W / 2 - 170, H - 52, 300, 72, '확인', () => this.closeOverlay(), 0xdfe6f5, 28),
      button(this, W / 2 + 170, H - 52, 300, 72, `${again}회 더`, () => this.doPull(again as 1 | 10), COLORS.yellow, 28).setEnabled(
        saveStore.data.coins >= (again === 1 ? this.costs.one : this.costs.ten),
      ),
    );
    this.overlay = this.add.container(0, 0, items).setDepth(60);
  }

  private closeOverlay(): void {
    this.overlay?.destroy(true);
    this.overlay = null;
  }

  private cardBack(x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const c = this.bannerColor;
    g.fillStyle(shade(c, 0.5), 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.fillStyle(c, 1).fillRoundedRect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 12);
    g.lineStyle(4, 0xffffff, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
    drawIcon(g, this.mode === 'equipment' ? 'equip' : 'character', 0, 0, Math.min(w, h) * 0.5);
    return this.add.container(x, y, [g]);
  }

  private cardFront(x: number, y: number, w: number, h: number, res: PullResult, big: boolean): Phaser.GameObjects.Container {
    const v = view(this.mode, res.id);
    const r = RARITY[v.rarity];
    const g = this.add.graphics();
    g.fillStyle(shade(r.color, 0.55), 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 18);
    g.fillStyle(COLORS.cream, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.fillStyle(r.color, 1).fillRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, h * 0.52, 12);
    g.lineStyle(big ? 6 : 4, r.color, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
    const items: Phaser.GameObjects.GameObject[] = [g];
    const artBottom = -h / 2 + 8 + h * 0.52;
    if (v.portrait) {
      items.push(fitImage(this.add.image(0, artBottom - 4, v.portrait).setOrigin(0.5, 1), w * 0.7, h * 0.46));
    } else {
      const icon = this.add.graphics();
      drawIcon(icon, 'equip', 0, artBottom - h * 0.25, h * 0.34);
      items.push(icon);
    }
    items.push(
      text(this, -w / 2 + 16, -h / 2 + 14, r.label, big ? 20 : 15, '#ffffff', true).setStroke(hex(shade(r.color, 0.45)), 4),
      text(this, 0, artBottom + (big ? 34 : 24), v.name, big ? 30 : 19, '#4a3520', true).setOrigin(0.5),
      text(this, 0, artBottom + (big ? 76 : 50), v.line, big ? 18 : 13, '#7a6048').setOrigin(0.5).setAlign('center').setWordWrapWidth(w - 20, true),
    );
    const tagY = h / 2 - (big ? 34 : 24);
    const tw = big ? 150 : 110;
    const tag = this.add.graphics();
    tag.fillStyle(res.isNew ? 0x2ecc71 : 0x8a90a8, 1).fillRoundedRect(-tw / 2, tagY - (big ? 17 : 13), tw, big ? 34 : 26, 13);
    items.push(tag, text(this, 0, tagY, res.isNew ? 'NEW' : '재료 +1', big ? 20 : 15, '#ffffff', true).setOrigin(0.5));
    return this.add.container(x, y, items);
  }

  /** 에픽·레전드가 나오면 빛 조각이 사방으로 */
  private burst(x: number, y: number, color: number): void {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const p = this.add.circle(x, y, 6, i % 2 ? color : 0xffffff).setDepth(70);
      this.tweens.add({ targets: p, x: x + Math.cos(a) * 170, y: y + Math.sin(a) * 170, alpha: 0, scale: 0.3, duration: 650, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
    }
  }

  private showRates(): void {
    if (this.overlay) return;
    const r = this.mode === 'character' ? ratesFor(this.banner) : ECONOMY.rates;
    const items: Phaser.GameObjects.GameObject[] = [this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive()];
    items.push(panel(this, 400, 170, 480, 380, '확률'));
    ORDER.forEach((k, i) => {
      items.push(
        text(this, 470, 240 + i * 60, RARITY[k].label, 26, RARITY[k].css, true),
        text(this, 810, 240 + i * 60, pct(r[k]), 26, '#4a3520', true).setOrigin(1, 0),
      );
    });
    items.push(button(this, 640, 510, 200, 60, '닫기', () => this.closeOverlay(), COLORS.yellow, 24));
    this.overlay = this.add.container(0, 0, items).setDepth(60);
  }

  private toast(msg: string): void {
    const t = text(this, 640, 660, msg, 24, '#ffb3b3', true).setOrigin(0.5).setStroke('#1a1a2e', 5).setDepth(90);
    this.tweens.add({ targets: t, alpha: 0, delay: 1200, duration: 400, onComplete: () => t.destroy() });
  }
}
