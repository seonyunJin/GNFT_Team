// 도트 스프라이트: 흔들의자에 앉아 뜨개질하는 할머니(타이틀), 걷는 할머니(게임), 흔들의자
// 할머니 가디건과 실은 고른 색으로, 흔들의자는 갈색으로 칠함
(function () {
  const Sp = BS.Sprites = {};
  const cache = {};

  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function tone(hex, f) {
    const [r, g, b] = hexToRgb(hex);
    const c = v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
    return '#' + [c(r), c(g), c(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  Sp.tone = tone;

  const PAL = {
    hair: '#f6f3ec', hairS: '#d4cdc0', skin: '#f6cfae', skinS: '#e2aa86', ink: '#3b2a20', cheek: '#f29a96',
    shirt: '#fff8ec', skirt: '#d9a548', skirtS: '#b8852f', sock1: '#5f9a8c', sock2: '#f0cf72', shoe: '#7a4f30',
    needle: '#eadbb4', chair: '#8b5a2b', chairD: '#62391a', chairL: '#b07a44', basket: '#d49452', basketD: '#9e642f',
    rug: '#f1d29f', rugD: '#e2bb7f',
  };

  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function P(g, col, x, y, w = 1, h = 1) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  function disc(g, col, cx, cy, r) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) P(g, col, cx + x, cy + y);
  }
  function line(g, col, x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) P(g, col, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n));
  }
  function ball(g, col, cx, cy, r) {
    disc(g, tone(col, 0.72), cx, cy, r);
    disc(g, col, cx - 0.5, cy - 0.5, r - 1);
    line(g, tone(col, 1.35), cx - r + 1, cy - 1, cx + r - 2, cy + 1);
    P(g, tone(col, 1.5), cx - 1, cy - r + 1);
  }

  // ---------- 흔들의자 할머니 (타이틀 화면) 72x60 ----------
  Sp.titleScene = function (color, f, noRug) {
    const key = 'title' + color + f + (noRug ? 'n' : '');
    if (cache[key]) return cache[key];
    const [c, g] = mk(72, 60);
    const O = color, OD = tone(color, 0.7), OL = tone(color, 1.3);
    // 러그 (타이틀 들판 위에 둘 때는 생략하고 풀밭 그림자를 씀)
    if (!noRug) for (let y = -5; y <= 5; y++) for (let x = -30; x <= 30; x++) if ((x * x) / 900 + (y * y) / 25 <= 1) P(g, (Math.abs(y) === 4 || Math.abs(x) > 26) ? PAL.rugD : PAL.rug, 30 + x, 52 + y);
    const yo = f; // 흔들흔들
    // 의자 등받이 (할머니 뒤)
    P(g, PAL.chairD, 12, 5 + yo, 28, 3);
    P(g, PAL.chairL, 13, 5 + yo, 26, 1);
    P(g, PAL.chairD, 13, 8 + yo, 3, 37); P(g, PAL.chairD, 36, 8 + yo, 3, 37);
    P(g, PAL.chair, 16, 9 + yo, 20, 25);
    for (const sx of [19, 24, 29, 33]) P(g, PAL.chairL, sx, 10 + yo, 2, 23);
    P(g, PAL.chair, 13, 34 + yo, 26, 3); P(g, PAL.chairL, 13, 34 + yo, 26, 1);
    P(g, PAL.chairD, 14, 37 + yo, 2, 9); P(g, PAL.chairD, 36, 37 + yo, 2, 9);
    // 할머니
    disc(g, PAL.hair, 26, 6 + yo, 3); P(g, PAL.hairS, 25, 8 + yo, 3, 1);
    P(g, PAL.hair, 20, 9 + yo, 12, 4); P(g, PAL.hair, 21, 8 + yo, 10, 1);
    P(g, PAL.skin, 21, 12 + yo, 10, 9); P(g, PAL.skinS, 22, 20 + yo, 8, 1);
    P(g, PAL.hair, 20, 11 + yo, 2, 5); P(g, PAL.hair, 30, 11 + yo, 2, 5); P(g, PAL.hairS, 20, 16 + yo, 1, 1); P(g, PAL.hairS, 31, 16 + yo, 1, 1);
    for (const gx of [22, 27]) { // 동그란 안경 + 감은 눈
      P(g, PAL.ink, gx, 14 + yo, 3, 1); P(g, PAL.ink, gx, 17 + yo, 3, 1); P(g, PAL.ink, gx - 1, 15 + yo, 1, 2); P(g, PAL.ink, gx + 3, 15 + yo, 1, 2);
      P(g, '#e4f2fb', gx, 15 + yo, 3, 2); P(g, PAL.ink, gx, 16 + yo, 3, 1); P(g, '#ffffff', gx, 15 + yo);
    }
    P(g, PAL.ink, 25, 15 + yo, 2, 1);
    P(g, PAL.cheek, 22, 18 + yo); P(g, PAL.cheek, 29, 18 + yo); P(g, PAL.ink, 25, 19 + yo, 2, 1);
    // 가디건 (선택 색)
    P(g, O, 19, 21 + yo, 14, 13); P(g, OD, 19, 21 + yo, 1, 13); P(g, OD, 32, 21 + yo, 1, 13);
    P(g, PAL.shirt, 24, 21 + yo, 4, 8); P(g, OD, 23, 21 + yo, 1, 10); P(g, OD, 28, 21 + yo, 1, 10);
    P(g, OL, 21, 23 + yo, 1, 1); P(g, OL, 30, 23 + yo, 1, 1);
    P(g, O, 16, 23 + yo, 3, 7); P(g, O, 33, 23 + yo, 3, 7); P(g, OD, 16, 29 + yo, 3, 1); P(g, OD, 33, 29 + yo, 3, 1);
    P(g, PAL.skin, 19, 30 + yo, 3, 2); P(g, PAL.skin, 30, 30 + yo, 3, 2);
    // 치마 + 다리
    P(g, PAL.skirt, 18, 33 + yo, 16, 8); P(g, PAL.skirtS, 18, 40 + yo, 16, 1); P(g, PAL.skirtS, 25, 34 + yo, 1, 6);
    for (let i = 0; i < 4; i++) { const col = i % 2 ? PAL.sock2 : PAL.sock1; P(g, col, 20, 41 + i + yo, 3, 1); P(g, col, 29, 41 + i + yo, 3, 1); }
    P(g, PAL.shoe, 19, 45 + yo, 5, 2); P(g, PAL.shoe, 28, 45 + yo, 5, 2);
    // 뜨던 편물 (선택 색)
    P(g, OL, 21, 31 + yo, 10, 8);
    for (let y = 32; y < 39; y += 2) for (let x = 22; x < 31; x += 3) { P(g, O, x, y + yo); P(g, O, x + 1, y + 1 + yo); P(g, O, x + 2, y + yo); }
    P(g, OD, 21, 38 + yo, 10, 1);
    // 바늘 (사각사각)
    line(g, PAL.needle, 17, 26 + yo + f, 23, 32 + yo); line(g, PAL.needle, 35, 26 + yo - f, 29, 32 + yo);
    // 팔걸이 (할머니 앞)
    P(g, PAL.chairL, 11, 28 + yo, 7, 2); P(g, PAL.chairL, 34, 28 + yo, 7, 2);
    P(g, PAL.chairD, 12, 30 + yo, 2, 5); P(g, PAL.chairD, 38, 30 + yo, 2, 5);
    // 흔들 다리
    for (let x = 7; x <= 45; x++) {
      const y = 47 - Math.round(3 * ((x - 26) / 19) ** 2) + yo;
      P(g, PAL.chairD, x, y, 1, 2);
    }
    // 실바구니
    P(g, PAL.basketD, 47, 41, 17, 2);
    for (let y = 43; y <= 51; y++) for (let x = 48 + ((y - 43) >> 2); x <= 62 - ((y - 43) >> 2); x++) P(g, (x + y) % 3 === 0 ? PAL.basketD : PAL.basket, x, y);
    ball(g, tone(O, 0.85), 51, 39, 3); ball(g, OL, 57, 38, 3); ball(g, O, 54, 36, 3);
    // 굴러간 실뭉치 + 실
    ball(g, OD, 43, 53, 2);
    line(g, OD, 42, 51, 36, 45); line(g, OD, 36, 45, 31, 39 + yo);
    cache[key] = c;
    return c;
  };

  // ---------- 걷는 할머니 (게임) 20x26 ----------
  Sp.walker = function (color, f, knitting) {
    const key = 'walk' + color + f + (knitting ? 'k' : '');
    if (cache[key]) return cache[key];
    const [c, g] = mk(20, 26);
    const O = color, OD = tone(color, 0.68), OL = tone(color, 1.3);
    disc(g, PAL.hair, 10, 3, 2); P(g, PAL.hairS, 9, 5, 3, 1);
    P(g, PAL.hair, 5, 5, 10, 3); P(g, PAL.hair, 6, 4, 8, 1);
    P(g, PAL.skin, 6, 7, 8, 6); P(g, PAL.skinS, 7, 12, 6, 1);
    P(g, PAL.hair, 5, 7, 1, 4); P(g, PAL.hair, 14, 7, 1, 4);
    P(g, PAL.ink, 7, 9, 2, 1); P(g, PAL.ink, 11, 9, 2, 1); P(g, '#9a8070', 9, 9, 2, 1);
    P(g, PAL.cheek, 7, 11); P(g, PAL.cheek, 12, 11);
    P(g, O, 5, 13, 10, 6); P(g, OD, 5, 13, 1, 6); P(g, OD, 14, 13, 1, 6);
    P(g, PAL.shirt, 9, 13, 2, 4);
    if (knitting) {
      P(g, O, 3, 14, 2, 3); P(g, O, 15, 14, 2, 3);
      P(g, PAL.skin, 6, 16, 2, 2); P(g, PAL.skin, 12, 16, 2, 2);
      P(g, OL, 7, 17, 6, 3); P(g, O, 8, 18); P(g, O, 10, 18); P(g, O, 12, 18);
      line(g, PAL.needle, 4 + f, 13, 8, 17); line(g, PAL.needle, 16 - f, 13, 12, 17);
    } else {
      P(g, O, 3, 14, 2, 4); P(g, O, 15, 14, 2, 4);
      P(g, PAL.skin, 3, 18, 2, 1); P(g, PAL.skin, 15, 18, 2, 1);
    }
    P(g, PAL.skirt, 5, 19, 10, 3); P(g, PAL.skirtS, 5, 21, 10, 1);
    const lx = f ? 7 : 6, rx = f ? 11 : 12;
    P(g, PAL.sock1, lx, 22, 2, 1); P(g, PAL.sock2, lx, 23, 2, 1); P(g, PAL.sock1, rx, 22, 2, 1); P(g, PAL.sock2, rx, 23, 2, 1);
    P(g, PAL.shoe, lx - 1, 24, 3, 2); P(g, PAL.shoe, rx, 24, 3, 2);
    cache[key] = c;
    return c;
  };

  // ---------- 흔들의자 (맵) 16x16 ----------
  Sp.chair = function () {
    if (cache.chair) return cache.chair;
    const [c, g] = mk(16, 16);
    P(g, PAL.chairD, 3, 0, 2, 11); P(g, PAL.chair, 4, 1, 1, 8);
    P(g, PAL.chairL, 4, 2, 1, 1); P(g, PAL.chair, 5, 2, 1, 7);
    P(g, PAL.chairD, 3, 8, 10, 2); P(g, PAL.chairL, 4, 8, 8, 1);
    P(g, PAL.chairD, 11, 5, 1, 4); P(g, PAL.chairL, 6, 5, 6, 1);
    P(g, PAL.chairD, 4, 10, 1, 3); P(g, PAL.chairD, 11, 10, 1, 3);
    for (let x = 0; x <= 15; x++) P(g, PAL.chairD, x, 13 - Math.round(2 * ((x - 7.5) / 7.5) ** 2), 1, 1);
    cache.chair = c;
    return c;
  };

  // ---------- 실바구니 (맵 장식 가구) 16x16 ----------
  Sp.basket = function (color) {
    const key = 'basket' + color;
    if (cache[key]) return cache[key];
    const [c, g] = mk(16, 16);
    P(g, PAL.basketD, 1, 7, 14, 2);
    for (let y = 9; y <= 15; y++) for (let x = 2 + ((y - 9) >> 2); x <= 13 - ((y - 9) >> 2); x++) P(g, (x + y) % 3 === 0 ? PAL.basketD : PAL.basket, x, y);
    ball(g, color, 5, 5, 3); ball(g, tone(color, 1.3), 10, 5, 3); ball(g, tone(color, 0.8), 8, 3, 2);
    cache[key] = c;
    return c;
  };
})();
