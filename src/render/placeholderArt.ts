// 그림 파일이 없을 때 쓰는 임시 그림. 글자 없이 도형으로 그 물건처럼 보이게 그린다.
// 실제 그림을 manifest.json의 path에 넣으면 이 그림은 쓰이지 않는다.

type Ctx = CanvasRenderingContext2D;

const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
};

const shadeHex = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

/** 동글동글한 러너: 몸통, 배, 눈, 볼. pose: run 프레임 번호, jump, slide, hit */
function runner(c: Ctx, w: number, h: number, color: string, pose: 'run' | 'jump' | 'slide' | 'hit', f: number) {
  const dark = shadeHex(color, 0.65);
  const cx = w / 2;
  if (pose === 'slide') {
    // 납작하게 엎드린 자세
    c.fillStyle = dark;
    rr(c, w * 0.08, h * 0.3, w * 0.84, h * 0.66, h * 0.3);
    c.fill();
    c.fillStyle = color;
    rr(c, w * 0.08, h * 0.24, w * 0.84, h * 0.66, h * 0.3);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(w * 0.74, h * 0.46, h * 0.1, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2a1a10';
    c.beginPath();
    c.arc(w * 0.76, h * 0.47, h * 0.05, 0, Math.PI * 2);
    c.fill();
    return;
  }
  const bob = pose === 'run' ? [0, -3, -5, -3, 0, -2][f % 6] : pose === 'jump' ? -4 : 0;
  const top = h * 0.12 + bob;
  const bw = w * 0.56;
  const bh = h * 0.72;
  // 다리 (달리기 프레임마다 앞뒤로)
  c.fillStyle = dark;
  const swing = pose === 'run' ? [-1, -0.5, 0.4, 1, 0.5, -0.4][f % 6] : pose === 'jump' ? 0.6 : 0;
  rr(c, cx - bw * 0.3 + swing * 10, top + bh - 8, bw * 0.22, h * 0.16, 6);
  c.fill();
  rr(c, cx + bw * 0.08 - swing * 10, top + bh - 8, bw * 0.22, h * 0.16, 6);
  c.fill();
  // 몸통
  c.fillStyle = dark;
  rr(c, cx - bw / 2, top + 4, bw, bh, bw * 0.45);
  c.fill();
  c.fillStyle = pose === 'hit' ? '#ff6b6b' : color;
  rr(c, cx - bw / 2, top, bw, bh, bw * 0.45);
  c.fill();
  // 배
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.beginPath();
  c.ellipse(cx, top + bh * 0.66, bw * 0.3, bh * 0.22, 0, 0, Math.PI * 2);
  c.fill();
  // 팔
  c.strokeStyle = dark;
  c.lineWidth = Math.max(4, w * 0.06);
  c.lineCap = 'round';
  c.beginPath();
  const armY = top + bh * 0.48;
  if (pose === 'jump') {
    c.moveTo(cx - bw * 0.45, armY);
    c.lineTo(cx - bw * 0.7, armY - bh * 0.3);
    c.moveTo(cx + bw * 0.45, armY);
    c.lineTo(cx + bw * 0.7, armY - bh * 0.3);
  } else {
    c.moveTo(cx - bw * 0.45, armY);
    c.lineTo(cx - bw * 0.62, armY + swing * 12);
    c.moveTo(cx + bw * 0.45, armY);
    c.lineTo(cx + bw * 0.62, armY - swing * 12);
  }
  c.stroke();
  // 얼굴 (오른쪽을 본다)
  const ey = top + bh * 0.3;
  if (pose === 'hit') {
    c.strokeStyle = '#2a1a10';
    c.lineWidth = Math.max(2, w * 0.03);
    for (const ex of [cx + bw * 0.02, cx + bw * 0.26]) {
      c.beginPath();
      c.moveTo(ex - 5, ey - 5);
      c.lineTo(ex + 5, ey + 5);
      c.moveTo(ex + 5, ey - 5);
      c.lineTo(ex - 5, ey + 5);
      c.stroke();
    }
  } else {
    for (const ex of [cx + bw * 0.02, cx + bw * 0.26]) {
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(ex, ey, w * 0.05, h * 0.06, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2a1a10';
      c.beginPath();
      c.arc(ex + w * 0.015, ey + 1, w * 0.028, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.fillStyle = 'rgba(255,120,120,0.55)';
  c.beginPath();
  c.ellipse(cx + bw * 0.34, ey + h * 0.08, w * 0.04, h * 0.025, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#2a1a10';
  c.lineWidth = Math.max(2, w * 0.02);
  c.beginPath();
  c.arc(cx + bw * 0.16, ey + h * 0.07, w * 0.04, 0.1 * Math.PI, 0.9 * Math.PI);
  c.stroke();
}

function star(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
}

function badge(c: Ctx, w: number, h: number, color: string) {
  c.fillStyle = shadeHex(color, 0.6);
  c.beginPath();
  c.arc(w / 2, h / 2 + 3, w * 0.44, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#fff';
  c.lineWidth = 3;
  c.stroke();
}

/** key에 맞는 그림을 한 프레임 그린다. 그릴 줄 모르는 key면 false */
export function paintPlaceholder(c: Ctx, key: string, w: number, h: number, color: string, frame: number): boolean {
  const base = color.slice(0, 7);
  if (!key.startsWith('ui_') && (key.startsWith('player_') || /_(run|jump|slide|hit)$/.test(key))) {
    const pose = key.endsWith('_jump') ? 'jump' : key.endsWith('_slide') ? 'slide' : key.endsWith('_hit') ? 'hit' : 'run';
    runner(c, w, h, base, pose, frame);
    return true;
  }
  if (key.startsWith('char_')) {
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.beginPath();
    c.ellipse(w / 2, h - 14, w * 0.3, 12, 0, 0, Math.PI * 2);
    c.fill();
    runner(c, w, h - 6, base, 'run', 0);
    return true;
  }
  switch (key) {
    case 'obstacle_low': {
      // 나무 상자
      c.fillStyle = '#7a4a22';
      rr(c, 2, 6, w - 4, h - 6, 6);
      c.fill();
      c.fillStyle = '#a8692f';
      rr(c, 2, 2, w - 4, h - 8, 6);
      c.fill();
      c.strokeStyle = '#6b3f1c';
      c.lineWidth = 4;
      c.strokeRect(8, 8, w - 16, h - 20);
      c.beginPath();
      c.moveTo(8, 8);
      c.lineTo(w - 8, h - 12);
      c.stroke();
      return true;
    }
    case 'obstacle_high': {
      // 줄무늬 기둥 + 가시 꼭대기
      c.fillStyle = '#c0392b';
      rr(c, 8, 18, w - 16, h - 18, 8);
      c.fill();
      c.fillStyle = '#fff';
      for (let y = 30; y < h; y += 28) c.fillRect(8, y, w - 16, 10);
      c.fillStyle = '#7f8c8d';
      c.beginPath();
      c.moveTo(6, 20);
      c.lineTo(w / 2, 0);
      c.lineTo(w - 6, 20);
      c.closePath();
      c.fill();
      return true;
    }
    case 'obstacle_air': {
      // 위에서 내려온 사슬 + 가시 철퇴
      c.strokeStyle = '#59616b';
      c.lineWidth = 6;
      for (let y = 0; y < h - 90; y += 18) {
        c.beginPath();
        c.ellipse(w / 2, y + 9, 6, 9, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = '#3d444c';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.beginPath();
        c.moveTo(w / 2 + Math.cos(a) * 30, h - 46 + Math.sin(a) * 30);
        c.lineTo(w / 2 + Math.cos(a + 0.25) * 46, h - 46 + Math.sin(a + 0.25) * 46);
        c.lineTo(w / 2 + Math.cos(a + 0.5) * 30, h - 46 + Math.sin(a + 0.5) * 30);
        c.fill();
      }
      c.fillStyle = '#59616b';
      c.beginPath();
      c.arc(w / 2, h - 46, 34, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.beginPath();
      c.arc(w / 2 - 10, h - 58, 10, 0, Math.PI * 2);
      c.fill();
      return true;
    }
    case 'jelly_normal': {
      c.fillStyle = shadeHex(base, 0.7);
      c.beginPath();
      c.ellipse(w / 2, h / 2 + 2, w * 0.4, h * 0.34, -0.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = base;
      c.beginPath();
      c.ellipse(w / 2, h / 2, w * 0.4, h * 0.34, -0.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.beginPath();
      c.ellipse(w * 0.4, h * 0.38, w * 0.1, h * 0.06, -0.5, 0, Math.PI * 2);
      c.fill();
      return true;
    }
    case 'jelly_big': {
      // 곰젤리
      c.fillStyle = base;
      for (const ex of [w * 0.28, w * 0.72]) {
        c.beginPath();
        c.arc(ex, h * 0.22, w * 0.13, 0, Math.PI * 2);
        c.fill();
      }
      c.beginPath();
      c.arc(w / 2, h * 0.45, w * 0.3, 0, Math.PI * 2);
      c.fill();
      rr(c, w * 0.22, h * 0.55, w * 0.56, h * 0.4, w * 0.18);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.beginPath();
      c.ellipse(w * 0.4, h * 0.35, w * 0.08, h * 0.05, -0.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#5a1030';
      c.beginPath();
      c.arc(w * 0.42, h * 0.44, 2.5, 0, Math.PI * 2);
      c.arc(w * 0.58, h * 0.44, 2.5, 0, Math.PI * 2);
      c.fill();
      return true;
    }
    case 'jelly_card': {
      c.fillStyle = '#e8eefc';
      rr(c, 3, 3, w - 6, h - 6, 5);
      c.fill();
      c.strokeStyle = base;
      c.lineWidth = 3;
      rr(c, 3, 3, w - 6, h - 6, 5);
      c.stroke();
      c.fillStyle = base;
      c.beginPath();
      c.moveTo(w / 2, h * 0.28);
      c.lineTo(w * 0.72, h / 2);
      c.lineTo(w / 2, h * 0.72);
      c.lineTo(w * 0.28, h / 2);
      c.closePath();
      c.fill();
      return true;
    }
    case 'jelly_rune': {
      // 날개 달린 문양
      c.fillStyle = shadeHex(base, 0.6);
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(w / 2 + s * 10, h * 0.42);
        c.lineTo(w / 2 + s * w * 0.48, h * 0.22);
        c.lineTo(w / 2 + s * w * 0.4, h * 0.48);
        c.lineTo(w / 2 + s * w * 0.46, h * 0.62);
        c.lineTo(w / 2 + s * 12, h * 0.6);
        c.closePath();
        c.fill();
      }
      c.fillStyle = base;
      c.beginPath();
      c.arc(w / 2, h * 0.5, w * 0.24, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(w / 2, h * 0.32);
      c.lineTo(w * 0.62, h * 0.6);
      c.lineTo(w * 0.38, h * 0.6);
      c.closePath();
      c.fill();
      c.fillStyle = base;
      c.beginPath();
      c.moveTo(w / 2, h * 0.44);
      c.lineTo(w * 0.555, h * 0.56);
      c.lineTo(w * 0.445, h * 0.56);
      c.closePath();
      c.fill();
      c.fillStyle = shadeHex(base, 0.6);
      c.beginPath();
      c.moveTo(w * 0.44, h * 0.74);
      c.lineTo(w * 0.56, h * 0.74);
      c.lineTo(w / 2, h * 0.92);
      c.closePath();
      c.fill();
      return true;
    }
    case 'coin': {
      c.fillStyle = '#c98a00';
      c.beginPath();
      c.arc(w / 2, h / 2 + 1.5, w * 0.44, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#fff3b0';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(w / 2, h / 2, w * 0.27, 0, Math.PI * 2);
      c.stroke();
      return true;
    }
    case 'item_heal': {
      badge(c, w, h, base);
      c.fillStyle = '#fff';
      c.fillRect(w * 0.42, h * 0.24, w * 0.16, h * 0.52);
      c.fillRect(w * 0.24, h * 0.42, w * 0.52, h * 0.16);
      return true;
    }
    case 'item_magnet': {
      badge(c, w, h, base);
      c.strokeStyle = '#e74c3c';
      c.lineWidth = w * 0.14;
      c.beginPath();
      c.arc(w / 2, h * 0.46, w * 0.18, Math.PI, 0, true);
      c.stroke();
      c.fillStyle = '#fff';
      c.fillRect(w * 0.25, h * 0.38, w * 0.14, h * 0.1);
      c.fillRect(w * 0.61, h * 0.38, w * 0.14, h * 0.1);
      return true;
    }
    case 'item_giant': {
      badge(c, w, h, base);
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(w / 2, h * 0.2);
      c.lineTo(w * 0.74, h * 0.48);
      c.lineTo(w * 0.58, h * 0.48);
      c.lineTo(w * 0.58, h * 0.78);
      c.lineTo(w * 0.42, h * 0.78);
      c.lineTo(w * 0.42, h * 0.48);
      c.lineTo(w * 0.26, h * 0.48);
      c.closePath();
      c.fill();
      return true;
    }
    case 'item_boost': {
      badge(c, w, h, base);
      c.fillStyle = '#fff36b';
      c.beginPath();
      c.moveTo(w * 0.56, h * 0.16);
      c.lineTo(w * 0.3, h * 0.54);
      c.lineTo(w * 0.48, h * 0.54);
      c.lineTo(w * 0.4, h * 0.86);
      c.lineTo(w * 0.72, h * 0.42);
      c.lineTo(w * 0.53, h * 0.42);
      c.closePath();
      c.fill();
      return true;
    }
    case 'ground_tile': {
      c.fillStyle = '#9b6533';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#87562a';
      for (const [x, y, r] of [[12, 30, 4], [40, 44, 3], [52, 22, 2.5], [24, 54, 2.5]]) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#5cb85c';
      c.fillRect(0, 0, w, 12);
      c.fillStyle = '#4aa04a';
      for (let x = 0; x < w; x += 16) {
        c.beginPath();
        c.moveTo(x, 12);
        c.lineTo(x + 8, 18);
        c.lineTo(x + 16, 12);
        c.fill();
      }
      return true;
    }
    case 'bg_far': {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#6ec6f0');
      g.addColorStop(1, '#d6f1ff');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.9)';
      for (const [x, y, s] of [[160, 120, 1], [520, 70, 0.8], [820, 150, 1.2], [1110, 90, 0.9]]) {
        for (const [dx, dy, rx, ry] of [[0, 0, 60, 22], [-34, 6, 34, 16], [36, 8, 30, 14]]) {
          c.beginPath();
          c.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      return true;
    }
    case 'bg_mid': {
      // 둥근 언덕 (가로로 이어지게 양 끝 높이를 맞춘다)
      c.fillStyle = '#7cc47f';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.62 - Math.sin((x / w) * Math.PI * 2) * 40 - Math.sin((x / w) * Math.PI * 6) * 14);
      c.lineTo(w, h);
      c.fill();
      c.fillStyle = '#6ab36e';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.74 - Math.sin((x / w) * Math.PI * 4 + 1) * 24);
      c.lineTo(w, h);
      c.fill();
      return true;
    }
    case 'bg_near': {
      // 앞쪽 덤불
      c.fillStyle = '#3f8f55';
      for (let x = 40; x < w; x += 210) {
        c.beginPath();
        c.arc(x, h * 0.86, 34, 0, Math.PI * 2);
        c.arc(x + 32, h * 0.88, 26, 0, Math.PI * 2);
        c.arc(x - 28, h * 0.9, 22, 0, Math.PI * 2);
        c.fill();
      }
      return true;
    }
    case 'ui_btn_jump':
    case 'ui_btn_slide': {
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath();
      c.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = 5;
      c.stroke();
      return true;
    }
    case 'ui_hp_bar': {
      c.fillStyle = 'rgba(26,26,46,0.55)';
      rr(c, 0, 0, w, h, h / 2);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = 3;
      rr(c, 1.5, 1.5, w - 3, h - 3, h / 2);
      c.stroke();
      return true;
    }
    case 'fx_chaos_box':
    case 'fx_jevil_box': {
      c.fillStyle = shadeHex(base, 0.6);
      rr(c, 0, 6, w, h - 6, Math.min(w, h) * 0.12);
      c.fill();
      c.fillStyle = base;
      rr(c, 0, 0, w, h - 8, Math.min(w, h) * 0.12);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.25)';
      for (let x = -h; x < w; x += Math.max(24, w / 8)) {
        c.beginPath();
        c.moveTo(x, h - 8);
        c.lineTo(x + h * 0.4, 0);
        c.lineTo(x + h * 0.4 + 12, 0);
        c.lineTo(x + 12, h - 8);
        c.fill();
      }
      c.strokeStyle = '#ffd23f';
      c.lineWidth = Math.max(3, w * 0.02);
      rr(c, 3, 3, w - 6, h - 14, Math.min(w, h) * 0.1);
      c.stroke();
      return true;
    }
    case 'fx_jevil_shard': {
      c.fillStyle = base;
      star(c, w / 2, h / 2, w * 0.48);
      c.fill();
      return true;
    }
    case 'fx_jevil_scythe':
    case 'fx_jevil_bigscythe': {
      // 초승달 낫날 + 자루
      c.fillStyle = '#7a5230';
      c.fillRect(w * 0.08, h * 0.3, w * 0.06, h * 0.68);
      c.fillStyle = '#d9dee8';
      c.beginPath();
      c.arc(w * 0.5, h * 0.42, w * 0.42, Math.PI * 1.02, Math.PI * 1.98);
      c.arc(w * 0.5, h * 0.52, w * 0.36, Math.PI * 1.95, Math.PI * 1.05, true);
      c.closePath();
      c.fill();
      c.strokeStyle = '#8a90a8';
      c.lineWidth = 3;
      c.stroke();
      return true;
    }
  }
  return false;
}
