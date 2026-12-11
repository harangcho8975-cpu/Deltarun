import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const activeScenes = (page: Page) =>
  page.evaluate(() => window.__deltaRun!.game.scene.getScenes(true).map((s) => s.scene.key));

test('이미지 파일 없이 로비 → 스테이지 1 → 점프, 콘솔 에러 0건', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  await page.keyboard.press('Enter'); // 플레이 → 스테이지 카드
  await page.keyboard.press('1'); // 스테이지 1 → 준비 화면
  await expect.poll(() => activeScenes(page)).toContain('Ready');
  await page.screenshot({ path: 'test-results/ready.png' });
  await page.keyboard.press('Enter'); // 게임 시작
  await expect.poll(() => activeScenes(page)).toContain('Game');
  await expect.poll(() => page.evaluate(() => window.__deltaRun!.tick)).toBeGreaterThan(30);
  await page.keyboard.press('Space');
  await expect
    .poll(() => page.evaluate(() => (window.__deltaRun!.game.scene.getScene('Game') as unknown as { sim: { player: { state: string } } }).sim.player.state))
    .toMatch(/jump|fall/);
  await page.screenshot({ path: 'test-results/smoke-game.png' });
  expect(errors).toEqual([]);
});

test('스테이지를 끝까지 달리면 결과 화면이 뜬다', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?debug=1&stage=stage_test&x=5500');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('Result');
  expect(errors).toEqual([]);
});

// 휴대폰·PC가 같은 화면을 보는지: 캔버스 내부 해상도는 항상 1280×720이고,
// 화면에는 16:9 비율 그대로 맞춰 들어가며, 같은 틱의 렌더 결과가 같다.
const VIEWPORTS = [
  { name: 'iPhone 가로', width: 844, height: 390 },
  { name: 'Android 가로', width: 915, height: 412 },
  { name: '1920×1080', width: 1920, height: 1080 },
  { name: '2560×1080', width: 2560, height: 1080 },
];

test('네 가지 화면 크기에서 같은 장면', async ({ browser }) => {
  const shots: number[][] = [];
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await page.goto('/?stage=ep1&freezeAt=90');
    await expect.poll(() => page.evaluate(() => window.__deltaRun!.frozen), { timeout: 30_000 }).toBe(true);
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const c = document.querySelector('#game canvas') as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      // 렌더 결과를 64×36으로 줄여 비교 (화면 표시 크기와 무관한 내부 버퍼)
      const small = document.createElement('canvas');
      small.width = 64;
      small.height = 36;
      const ctx = small.getContext('2d')!;
      ctx.drawImage(c, 0, 0, 64, 36);
      return { w: c.width, h: c.height, rw: r.width, rh: r.height, px: Array.from(ctx.getImageData(0, 0, 64, 36).data) };
    });
    expect(info.w, vp.name).toBe(1280);
    expect(info.h, vp.name).toBe(720);
    expect(info.rw / info.rh, vp.name).toBeCloseTo(16 / 9, 1);
    // 한 변은 화면에 꽉 차고(레터박스는 다른 변에만), 넘치지 않는다
    expect(info.rw <= vp.width + 1 && info.rh <= vp.height + 1, vp.name).toBe(true);
    expect(Math.abs(info.rw - vp.width) < 2 || Math.abs(info.rh - vp.height) < 2, vp.name).toBe(true);
    await page.screenshot({ path: `test-results/scale-${vp.width}x${vp.height}.png` });
    shots.push(info.px);
    await page.close();
  }
  const diff = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  for (let i = 1; i < shots.length; i++) expect(diff(shots[0], shots[i]), VIEWPORTS[i].name).toBeLessThan(2);
});

test('로비: 플레이를 누르면 맵 카드("시작", 스테이지 10개) → 누르면 준비 화면', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  const lobby = () =>
    page.evaluate(() => {
      const s = window.__deltaRun!.game.scene.getScene('Lobby') as unknown as {
        hero: { x: number; texture: { key: string } };
        homeUI: { visible: boolean };
        stageUI: { visible: boolean };
        strip: { list: { x: number; y: number; getData?: (k: string) => string }[] };
      };
      const cards = s.strip.list.filter((c) => c.getData?.('id')).map((c) => ({ x: c.x, y: c.y, id: c.getData!('id') }));
      return { heroX: s.hero.x, heroKey: s.hero.texture.key, home: s.homeUI.visible, stages: s.stageUI.visible, cards };
    });

  let st = await lobby();
  expect(st.heroX).toBe(640);
  expect(st.heroKey).toBe('char_orange');
  expect(st.home).toBe(true);
  expect(st.stages).toBe(false);

  await page.mouse.click(1090, 640); // 플레이
  await expect.poll(async () => (await lobby()).stages).toBe(true);
  st = await lobby();
  expect(st.home).toBe(false);
  expect(st.cards.map((c) => c.id)).toEqual(['ep1']);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/lobby-stages.png' });
  await page.mouse.click(st.cards[0].x, st.cards[0].y);
  await expect.poll(() => activeScenes(page)).toContain('Ready');
  expect(errors).toEqual([]);
});

test('맵 안에서 일정 거리를 가면 다음 스테이지: STAGE 배너가 뜨고 구간 이름이 바뀐다', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  // 2번째 스테이지 구간 바로 앞에서 시작 (구간 위치는 맵 데이터에서 읽는다)
  const ep1 = JSON.parse(readFileSync(join(import.meta.dirname, '../src/data/stages/ep1.json'), 'utf8')) as { sections: { x: number }[] };
  await page.goto(`/?debug=1&stage=ep1&x=${ep1.sections[1].x - 400}&god=1`);
  await expect.poll(() => activeScenes(page)).toContain('Game');
  const label = () =>
    page.evaluate(() => (window.__deltaRun!.game.scene.getScene('UI') as unknown as { sectionLabel: { text: string } }).sectionLabel.text);
  await expect.poll(label, { timeout: 20_000 }).toContain('STAGE 1');
  await expect.poll(label, { timeout: 60_000, intervals: [100] }).toContain('STAGE 2');
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/stage-banner.png' });
  expect(errors).toEqual([]);
});

test('스테이지 선택 → 준비 화면에서 캐릭터 변경 → 목록 → 정보 → [이 캐릭터로] → 준비 화면, 로비 캐릭터도 바뀐다', async ({ page }) => {
  const errors = collectErrors(page);
  // 블루베리를 이미 뽑은 상태로 시작
  await page.addInitScript(() => localStorage.setItem('deltarun.save', JSON.stringify({ version: 1, ownedCharacters: ['orange', 'frisk', 'blueberry'] })));
  await page.goto('/');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  await page.screenshot({ path: 'test-results/lobby.png' });

  // 로비에서 캐릭터를 누르면 구경만 (선택 버튼 없음)
  await page.mouse.click(640, 480);
  await expect.poll(() => activeScenes(page)).toContain('Characters');
  expect(await page.evaluate(() => (window.__deltaRun!.game.scene.getScene('Characters') as unknown as { ctx: { mode: string } }).ctx.mode)).toBe('view');
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');

  // 플레이 → 스테이지 1 → 준비 화면 → 캐릭터 변경
  await page.keyboard.press('Enter');
  await page.keyboard.press('1');
  await expect.poll(() => activeScenes(page)).toContain('Ready');
  await page.keyboard.press('KeyC');
  await expect.poll(() => activeScenes(page)).toContain('Characters');
  const cards = await page.evaluate(() => {
    const s = window.__deltaRun!.game.scene.getScene('Characters') as unknown as { grid: { list: { x: number; y: number; getData(k: string): string }[] } };
    return s.grid.list.map((c) => ({ x: c.x, y: c.y, id: c.getData('id') }));
  });
  expect(cards.map((c) => c.id)).toEqual(['orange', 'blueberry', 'mint', 'frisk', 'chaosking', 'jevil']);
  expect(new Set(cards.slice(0, 5).map((c) => c.y)).size).toBe(1); // 한 줄에 5장씩 왼쪽부터
  expect(cards[0].x).toBeLessThan(cards[1].x);

  await page.mouse.click(cards[1].x, cards[1].y); // 블루베리
  await expect.poll(() => activeScenes(page)).toContain('CharacterInfo');
  expect(await page.evaluate(() => (window.__deltaRun!.game.scene.getScene('CharacterInfo') as unknown as { id: string }).id)).toBe('blueberry');
  await page.screenshot({ path: 'test-results/character-info.png' });

  await page.mouse.click(1090, 670); // 이 캐릭터로
  await expect.poll(() => activeScenes(page)).toContain('Ready');
  await page.keyboard.press('Escape'); // 준비 화면 → 스테이지 카드
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  await page.keyboard.press('Escape'); // 스테이지 카드 닫기
  expect(
    await page.evaluate(() => (window.__deltaRun!.game.scene.getScene('Lobby') as unknown as { hero: { texture: { key: string } } }).hero.texture.key),
  ).toBe('char_blueberry');
  expect(errors).toEqual([]);
});

test('휴대폰: 첫 터치로 전체화면, 뒤로가기 한 번이면 페이지를 떠나지 않고 전체화면만 풀린다', async ({ browser }) => {
  // 휴대폰처럼 터치 입력 + 거친 포인터로 접속한다
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  const page = await ctx.newPage();
  const errors = collectErrors(page);
  await page.goto('/');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  const isFs = () => page.evaluate(() => !!document.fullscreenElement);
  expect(await isFs()).toBe(false);

  await page.tap('#game canvas', { position: { x: 20, y: 20 } }); // 첫 터치
  await expect.poll(isFs).toBe(true);
  // 전체화면 뒤에도 게임 화면이 작아지지 않는다 (높이의 90% 이상을 채움)
  await expect
    .poll(() => page.evaluate(() => document.querySelector('#game canvas')!.getBoundingClientRect().height / window.innerHeight))
    .toBeGreaterThan(0.9);

  await page.goBack();
  await expect.poll(isFs).toBe(false);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');

  // 풀린 뒤 다시 터치하면 전체화면이 다시 된다
  await page.tap('#game canvas', { position: { x: 20, y: 20 } });
  await expect.poll(isFs).toBe(true);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('프리스크는 능력이 없고, 카오스 킹은 4초마다 소능력·3번째에 대능력(박스)이 나간다', async ({ page }) => {
  test.setTimeout(180_000); // 실시간으로 수십 초 달리는 테스트
  const errors = collectErrors(page);
  const info = () =>
    page.evaluate(() => {
      const g = window.__deltaRun!.game.scene.getScene('Game') as unknown as {
        sim: { tick: number; skill: { count: number; ultimateTicks: number; boxCoins: number } | null };
        world: { chaosBox: { visible: boolean } };
      };
      return { tick: g.sim.tick, skill: g.sim.skill, box: g.world.chaosBox.visible };
    });

  // 프리스크: 스킬 없음
  await page.goto('/?char=frisk&stage=stage_flat&god=1&freezeAt=300');
  await expect.poll(() => page.evaluate(() => window.__deltaRun!.frozen), { timeout: 30_000 }).toBe(true);
  const frisk = await info();
  expect(frisk.skill).toBeNull();
  expect(frisk.box).toBe(false);

  // 카오스 킹: 300틱 = 소능력 1번 발동 (240틱)
  await page.goto('/?char=chaosking&stage=stage_flat&god=1&freezeAt=300');
  await expect.poll(() => page.evaluate(() => window.__deltaRun!.frozen), { timeout: 30_000 }).toBe(true);
  const early = await info();
  expect(early.skill!.count).toBe(1);
  expect(early.skill!.ultimateTicks).toBe(0);
  expect(early.box).toBe(false);

  // 780틱 = 3번째 발동(720)이 대능력이라 지금 박스가 나와 있다
  await page.goto('/?char=chaosking&stage=stage_flat&god=1&freezeAt=780');
  await expect.poll(() => page.evaluate(() => window.__deltaRun!.frozen), { timeout: 60_000 }).toBe(true);
  const mid = await info();
  expect(mid.skill!.count).toBe(3);
  expect(mid.skill!.ultimateTicks).toBeGreaterThan(0);
  expect(mid.box).toBe(true);
  await page.screenshot({ path: 'test-results/chaos-king-ultimate.png' });
  expect(errors).toEqual([]);
});

test('카오스 킹 대능력이 끝나면 쌓인 코인이 모두 떨어져 바닥에서 튕기고, 직접 주워야 지급된다', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  const st = () =>
    page.evaluate(() => {
      const g = window.__deltaRun!.game.scene.getScene('Game') as unknown as {
        sim: { tick: number; coins: number; skill: { ultimateTicks: number }; drops: { bounces: number; settled: boolean; y: number }[] };
        world: { dropSprites: Map<number, unknown>; chaosBox: { displayWidth: number; displayHeight: number } };
      };
      return {
        tick: g.sim.tick,
        coins: g.sim.coins,
        ultimate: g.sim.skill.ultimateTicks,
        drops: g.sim.drops.map((d) => ({ b: d.bounces, s: d.settled, y: d.y })),
        sprites: g.world.dropSprites.size,
        box: { w: g.world.chaosBox.displayWidth, h: g.world.chaosBox.displayHeight },
      };
    });

  await page.goto('/?char=chaosking&stage=stage_flat&god=1');
  await page.waitForFunction(() => !!(window.__deltaRun?.game.scene.getScene('Game') as unknown as { sim?: unknown })?.sim, null, { timeout: 60_000 });
  // 대능력은 1080틱(약 18초)에 끝난다. 끝난 직후를 잡는다.
  await expect.poll(async () => (await st()).tick, { timeout: 150_000, intervals: [100] }).toBeGreaterThan(1082);
  const start = await st();
  expect(start.ultimate).toBe(0);
  expect(start.drops.length).toBeGreaterThanOrEqual(10); // 쌓인 코인 전부가 코인 객체로 떨어진다
  expect(start.coins).toBe(0); // 아직 줍지 않았으니 지급되지 않았다
  expect(start.box.w).toBeGreaterThan(start.box.h * 1.5); // 가로로 긴 상자
  await expect.poll(async () => (await st()).sprites, { timeout: 5000 }).toBeGreaterThan(0); // 화면에 코인이 보인다
  await page.screenshot({ path: 'test-results/chaos-coin-shower.png' });

  // 바닥에서 한 번 이상 튕기고(바닥 높이 586), 잠깐 뒤 자력이 붙어 플레이어 쪽으로 끌려온다
  await expect.poll(async () => (await st()).drops.some((d) => d.b >= 1), { timeout: 15_000, intervals: [50] }).toBe(true);
  // 끌려와 닿으면 코인이 지급된다
  await expect.poll(async () => (await st()).coins, { timeout: 30_000, intervals: [100] }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('카오스 킹: 대능력이 끝난 직후 3초 무적 동안 캐릭터가 깜빡이고, 빨간 피격 그림이 아니다', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  const sample = () =>
    page.evaluate(() => {
      const g = window.__deltaRun!.game.scene.getScene('Game') as unknown as {
        sim: { tick: number; player: { invulnTicks: number }; skill: { ultimateTicks: number } };
        world: { player: { visible: boolean }; playerAnim: string };
      };
      return { tick: g.sim.tick, inv: g.sim.player.invulnTicks, vis: g.world.player.visible, ult: g.sim.skill.ultimateTicks, anim: g.world.playerAnim };
    });

  await page.goto('/?char=chaosking&stage=stage_flat&god=1');
  await page.waitForFunction(() => !!(window.__deltaRun?.game.scene.getScene('Game') as unknown as { sim?: unknown })?.sim, null, { timeout: 60_000 });
  // 대능력이 끝나는 1080틱 바로 뒤부터 무적(180틱 = 3초) 동안 캐릭터가 보였다 안 보였다 하는지 센다
  await expect.poll(async () => (await sample()).tick, { timeout: 150_000, intervals: [50] }).toBeGreaterThan(1080);
  const first = await sample();
  expect(first.ult).toBe(0);
  expect(first.inv).toBeGreaterThan(120); // 3초(180틱) 중 방금 시작해서 아직 많이 남아 있다
  const seen: boolean[] = [];
  const anims = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const s = await sample();
    if (s.inv > 0) {
      seen.push(s.vis);
      anims.add(s.anim);
    }
    await page.waitForTimeout(16);
  }
  let toggles = 0;
  for (let i = 1; i < seen.length; i++) if (seen[i] !== seen[i - 1]) toggles++;
  expect(seen.includes(true) && seen.includes(false)).toBe(true); // 보였다 안 보였다 한다
  expect(toggles).toBeGreaterThanOrEqual(5); // 여러 번 깜빡인다
  expect([...anims].some((a) => a.includes('_hit'))).toBe(false); // 무적이 길어도 빨간 피격 그림으로 바뀌지 않는다
  expect(errors).toEqual([]);
});

const sceneEval = <T>(page: Page, fn: string): Promise<T> =>
  page.evaluate((f) => new Function('g', `return (${f})`)(window.__deltaRun!.game), fn) as Promise<T>;

test('뽑기: 코인으로 뽑으면 장비를 얻고, 장비 화면에서 최대 3개까지만 장착된다', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?debug=1&coins=2000');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  await page.keyboard.press('KeyG');
  await expect.poll(() => activeScenes(page)).toContain('Gacha');
  await page.keyboard.press('Digit0'); // 10회 뽑기
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/gacha.png' });
  await page.keyboard.press('Digit0');
  await page.waitForTimeout(900); // 상자가 흔들리는 동안은 다시 뽑지 않는다
  await page.keyboard.press('Digit0');
  await page.waitForTimeout(900);
  const owned = await sceneEval<number>(page, `Object.keys(JSON.parse(localStorage.getItem('deltarun.save')).equipment.owned).length`);
  expect(owned).toBeGreaterThanOrEqual(3);

  await page.keyboard.press('Escape'); // 결과 창 닫기
  await page.keyboard.press('Escape'); // 로비로
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  const ids = await sceneEval<string[]>(page, `Object.keys(JSON.parse(localStorage.getItem('deltarun.save')).equipment.owned)`);
  expect(ids.length).toBeGreaterThanOrEqual(4);
  const { toggle } = { toggle: async (id: string) => page.evaluate((i) => (window as any).__deltaRun.game.scene.getScene('Equipment').toggle(i), id) };
  const equippedNow = () => sceneEval<string[]>(page, `JSON.parse(localStorage.getItem('deltarun.save')).equipment.equipped`);

  // 로비에서 연 장비 화면은 구경만: 눌러도 장착되지 않는다
  await page.keyboard.press('KeyE');
  await expect.poll(() => activeScenes(page)).toContain('Equipment');
  await toggle(ids[0]);
  await page.waitForTimeout(150);
  expect(await equippedNow()).toHaveLength(0);
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');

  // 스테이지 선택 → 준비 화면 → 장비 고르기: 4개를 눌러도 3개까지만
  await page.keyboard.press('Enter');
  await page.keyboard.press('1');
  await expect.poll(() => activeScenes(page)).toContain('Ready');
  await page.keyboard.press('KeyE');
  await expect.poll(() => activeScenes(page)).toContain('Equipment');
  for (const id of ids.slice(0, 4)) {
    await toggle(id);
    await page.waitForTimeout(150);
  }
  expect(await equippedNow()).toHaveLength(3);
  await page.screenshot({ path: 'test-results/equipment.png' });
  await page.keyboard.press('Escape'); // 준비 화면으로 돌아온다
  await expect.poll(() => activeScenes(page)).toContain('Ready');
  await page.screenshot({ path: 'test-results/ready-equipped.png' });
  expect(errors).toEqual([]);
});

test('이벤트: 왼쪽에 이벤트 제목이 세로로, 누르면 오른쪽에 그 화면. 출석 보상은 하루 한 번, 픽업 뽑기로 캐릭터를 얻는다', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?debug=1&coins=1000');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  await page.keyboard.press('KeyV');
  await expect.poll(() => activeScenes(page)).toContain('Event');
  const tab = () => page.evaluate(() => (window.__deltaRun!.game.scene.getScene('Event') as unknown as { tab: string }).tab);
  expect(await tab()).toBe('attendance'); // 처음엔 맨 위 이벤트
  await page.screenshot({ path: 'test-results/event.png' });

  await page.mouse.click(835, 620); // 받기
  await page.waitForTimeout(300);
  const coins = () => page.evaluate(() => JSON.parse(localStorage.getItem('deltarun.save')!).coins as number);
  const after = await coins();
  await page.mouse.click(835, 620); // 두 번째는 받아지지 않는다
  await page.waitForTimeout(300);
  expect(await coins()).toBe(after);

  // 세 번째 이벤트(신규 캐릭터)
  await page.mouse.click(210, 120 + 2 * 110 + 48);
  await expect.poll(tab).toBe('jevil');
  await page.screenshot({ path: 'test-results/event-jevil.png' });

  // 두 번째 이벤트(픽업) → 뽑으러 가기
  await page.mouse.click(210, 120 + 110 + 48);
  await expect.poll(tab).toBe('pickup');
  await page.screenshot({ path: 'test-results/event-pickup.png' });
  await page.mouse.click(955, 620);
  await expect.poll(() => activeScenes(page)).toContain('Gacha');
  await page.keyboard.press('Digit0');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/char-gacha.png' });
  const owned = await page.evaluate(() => JSON.parse(localStorage.getItem('deltarun.save')!).ownedCharacters.length as number);
  expect(owned).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test('제빌: 공중 슬라이드로 상자, 대능력 상자 폭격 → 돌진 → 비행 → 심판의 낫', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  type J = { phase: number; stacks: number; boxes: unknown[]; shards: unknown[] };
  const st = () =>
    page.evaluate(() => {
      const g = window.__deltaRun!.game.scene.getScene('Game') as unknown as { sim: { tick: number; player: { state: string; y: number }; jevil: J } };
      const j = g.sim.jevil;
      return { tick: g.sim.tick, state: g.sim.player.state, y: g.sim.player.y, phase: j.phase, stacks: j.stacks, boxes: j.boxes.length, shards: j.shards.length };
    });
  // 1초 뒤 대능력
  await page.goto('/?char=jevil&stage=stage_flat&god=1&ult=1');
  await page.waitForFunction(() => !!(window.__deltaRun?.game.scene.getScene('Game') as unknown as { sim?: unknown })?.sim, null, { timeout: 60_000 });
  await expect.poll(async () => (await st()).tick, { timeout: 30_000 }).toBeGreaterThan(10);
  expect((await st()).stacks).toBe(2);
  // 소능력: 점프 후 공중에서 슬라이드
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(100);
  await page.keyboard.up('ArrowDown');
  await expect.poll(async () => (await st()).stacks, { timeout: 5000 }).toBe(1);
  await expect.poll(async () => (await st()).shards, { timeout: 5000, intervals: [30] }).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/jevil-minor.png' });

  await expect.poll(async () => (await st()).phase, { timeout: 30_000, intervals: [50] }).toBe(1);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/jevil-boxes.png' });
  await expect.poll(async () => (await st()).phase, { timeout: 30_000, intervals: [50] }).toBe(3);
  expect((await st()).state).toBe('fly');
  // 누르고 있으면 올라간다
  const y0 = (await st()).y;
  await page.keyboard.down('Space');
  await expect.poll(async () => (await st()).y, { timeout: 10_000, intervals: [30] }).toBeLessThan(y0 - 40);
  await page.keyboard.up('Space');
  await page.screenshot({ path: 'test-results/jevil-flight.png' });
  await expect.poll(async () => (await st()).phase, { timeout: 30_000, intervals: [50] }).toBe(4);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: 'test-results/jevil-judgement.png' });
  await expect.poll(async () => (await st()).phase, { timeout: 30_000, intervals: [50] }).toBe(0);
  expect((await st()).stacks).toBe(2); // 1 + 2, 최대 2개
  expect(errors).toEqual([]);
});

test('계정 화면: 로비 → 계정, 자동화 브라우저에서는 클라우드가 꺼져 있고 에러가 없다', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  await page.mouse.click(66, 310); // 왼쪽 메뉴의 계정
  await expect.poll(() => activeScenes(page)).toContain('Account');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/account.png' });
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Lobby');
  expect(errors).toEqual([]);
});
