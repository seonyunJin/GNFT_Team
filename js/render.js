// 캔버스 렌더링: 따뜻한 탑뷰 (잔디 바닥 · 도톰한 크림색 벽 · 도트 할머니), 머리 위 닉네임 + 체력바, HUD
(function () {
  const T = BS.TILE, KN = BS.KNIT, R = BS.RULES, TH = BS.WALL_TH, WH = 16;
  const Rd = BS.Render = {};
  let cv, ctx, W = 0, H = 0, DPR = 1;
  let floorLayer = null, staticKey = '', wallRects = [], furnList = [];
  const disp = {};
  let floats = [], parts = [], toasts = [];
  let banner = null;           // "고양이 등장합니다." 전체 화면 표시
  let catD = null;             // 고양이 화면 위치 (부드럽게 따라감)
  let cam = { x: 0, y: 0, z: 1 };
  const FONT = '"Jua", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  const C = { ink: '#5a3a22', inkL: '#8a6446', panel: 'rgba(255,247,232,0.95)', edge: '#8a5a34', accent: '#ff8a3d', red: '#e8574a', green: '#5fbf4a', yarn: '#f0b43c' };

  Rd.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    const fit = () => {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = W * DPR; cv.height = H * DPR;
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
    };
    window.addEventListener('resize', fit); fit();
  };
  Rd.reset = function () { staticKey = ''; floats = []; parts = []; toasts = []; banner = null; catD = null; for (const k in disp) delete disp[k]; };
  Rd.screenOf = function (id) {
    const d = disp[id];
    if (!d) return null;
    return { x: (d.x - cam.x) * cam.z, y: (d.y - cam.y) * cam.z };
  };
  Rd.toWorld = function (sx, sy) { return { x: sx / cam.z + cam.x, y: sy / cam.z + cam.y }; };

  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(s, x, y, size, color, align = 'left', stroke = null, weight = '') {
    ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (stroke) { ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function panel(x, y, w, h, r = 12) {
    ctx.fillStyle = 'rgba(90,58,34,0.25)'; rr(x + 2, y + 4, w, h, r); ctx.fill();
    ctx.fillStyle = C.panel; rr(x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = C.edge; ctx.lineWidth = 2.5; ctx.stroke();
  }
  const hash = BS.hash;

  // ---------- 효과 ----------
  Rd.addFx = function (list, me) {
    for (const f of list) {
      if (f.k === 'dmg') floats.push({ x: f.x, y: f.y - 46, s: '-' + f.n, c: '#e8574a', t: 0 });
      else if (f.k === 'heal') floats.push({ x: f.x, y: f.y - 46, s: '+' + f.n, c: '#3fae4a', t: 0 });
      else if (f.k === 'pick' && f.pid === me) floats.push({ x: f.x, y: f.y - 14, s: `+${f.n} 실`, c: '#d98a1c', t: 0 });
      else if (f.k === 'toast' && f.pid === me) toasts.push({ s: f.msg, t: 0 });
      else if (f.k === 'knitDone' && f.pid === me) toasts.push({ s: `뜨개 ${f.inc ? '미완성' : '완성'} · 뜨개 게이지 +${f.gain}`, t: 0 });
      else if (f.k === 'place' && f.pid === me) toasts.push({ s: '뜨개 게이지를 다 썼어요', t: 0 });
      else if (f.k === 'fight') toasts.push({ s: '준비 끝! 이제 던질 수 있어요', t: 0, big: true });
      else if (f.k === 'shieldOn' && f.pid === me) toasts.push({ s: '목도리 보호막! 피해를 한 번 막아줘요', t: 0 });
      else if (f.k === 'shieldBreak') {
        floats.push({ x: f.x, y: f.y - 46, s: '막음!', c: '#7d8896', t: 0 });
        if (f.pid === me) toasts.push({ s: '목도리 보호막이 피해를 막았어요', t: 0 });
        for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, s = 50 + Math.random() * 120; parts.push({ x: f.x, y: f.y - 4, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, t: 0, life: 0.5 + Math.random() * 0.3, c: i % 2 ? '#ffffff' : '#dfe5ee' }); }
      }
      else if (f.k === 'catAppear') banner = { s: '고양이 등장합니다.', t: 0 };
      else if (f.k === 'churuSpawn') toasts.push({ s: '맵 어딘가에 츄르가 나타났어요!', t: 0 });
      else if (f.k === 'pickChuru' && f.pid === me) toasts.push({ s: '츄르 획득! 고양이 가까이에서 E로 간택받으세요', t: 0, big: true });
      else if (f.k === 'tamed') toasts.push({ s: f.pid === me ? '고양이가 내 고양이가 됐어요!' : `${f.name}이(가) 고양이에게 간택됐어요`, t: 0, big: true });
      else if (f.k === 'zone') toasts.push({ s: '바깥 바닥의 실이 풀렸어요!', t: 0 });
      if (f.k === 'hit' || f.k === 'ko' || f.k === 'poof') {
        const n = f.k === 'ko' ? 28 : 10;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 170;
          parts.push({ x: f.x, y: f.y - 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0, life: 0.5 + Math.random() * 0.4, c: ['#ff8a3d', '#ffd23f', '#ff5fa2', '#fff7e6'][i % 4] });
        }
      }
    }
    if (toasts.length > 4) toasts.splice(0, toasts.length - 4);
  };

  // ---------- 작업물 아이콘 ----------
  function drawItem(type, x, y, s, color, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.lineWidth = Math.max(1.5, s * 0.1); ctx.strokeStyle = C.ink;
    if (type === 0) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(0, s * 0.18, s * 0.32, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -s * 0.22, s * 0.24, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.fillRect(-s * 0.1, -s * 0.26, s * 0.06, s * 0.06); ctx.fillRect(s * 0.05, -s * 0.26, s * 0.06, s * 0.06);
    } else if (type === 1) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.12); ctx.quadraticCurveTo(0, -s * 0.38, s * 0.45, -s * 0.12); ctx.lineTo(s * 0.45, s * 0.12);
      ctx.quadraticCurveTo(0, -s * 0.12, -s * 0.45, s * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(s * 0.25, s * 0.05, s * 0.14, s * 0.36); ctx.strokeRect(s * 0.25, s * 0.05, s * 0.14, s * 0.36);
    } else if (type === 2) {
      ctx.fillStyle = color; rr(-s * 0.42, -s * 0.36, s * 0.84, s * 0.72, s * 0.1); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) ctx.fillRect(-s * 0.42 + i * s * 0.42, -s * 0.36 + j * s * 0.36, s * 0.42, s * 0.36);
    } else {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.22, Math.PI, 0); ctx.stroke();
      rr(-s * 0.4, -s * 0.12, s * 0.8, s * 0.56, s * 0.12); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  Rd.drawItem = drawItem;

  // 츄르 (짜 먹는 스틱 간식) — 원점 중심, 가로로 김
  function drawChuru(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.lineWidth = 2; ctx.strokeStyle = C.ink;
    ctx.fillStyle = '#ffffff'; rr(-13, -5, 26, 10, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b84de0'; ctx.fillRect(-12, -4, 9, 8);          // 보라 포장 띠
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect(2, -4, 6, 8);            // 주황 띠
    ctx.fillStyle = '#e8d8f2'; ctx.beginPath(); ctx.moveTo(13, -5); ctx.lineTo(17, -3); ctx.lineTo(17, 3); ctx.lineTo(13, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 목도리 보호막: 허리를 한 바퀴 감은 하얀 뜨개 목도리 + 매듭 + 술 달린 두 자락 (캐릭터 좌표계, 발 = 0)
  function drawScarf(t, moving) {
    const wy = -14;                      // 허리 높이
    const glow = 0.35 + Math.sin(t * 4) * 0.15;
    ctx.save();
    // 은은한 보호막 빛
    ctx.fillStyle = `rgba(255,255,255,${glow})`;
    ctx.beginPath(); ctx.ellipse(0, wy + 1, 19, 7, 0, 0, 7); ctx.fill();
    // 뒤쪽 띠 (몸 뒤로 돌아가는 부분 — 살짝 어둡게)
    ctx.fillStyle = '#e4e8ef'; ctx.strokeStyle = '#8f9aa8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, wy - 1, 13.5, 3.5, 0, Math.PI, 0); ctx.lineTo(13.5, wy + 2); ctx.ellipse(0, wy + 2, 13.5, 3.5, 0, 0, Math.PI, true); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 앞쪽 띠 (도톰하게, 아래로 둥글게)
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#7d8896'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-13.5, wy - 2); ctx.quadraticCurveTo(0, wy + 3, 13.5, wy - 2);
    ctx.lineTo(13.5, wy + 4); ctx.quadraticCurveTo(0, wy + 9.5, -13.5, wy + 4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 뜨개 결 (V자 코 무늬 두 줄)
    ctx.strokeStyle = '#c9d0da'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -11; i <= 9; i += 4) {
      const bend = (1 - (i / 13.5) ** 2) * 2.5;
      ctx.moveTo(i, wy - 1 + bend); ctx.lineTo(i + 2, wy + 1.5 + bend); ctx.lineTo(i + 4, wy - 1 + bend);
      ctx.moveTo(i, wy + 2 + bend); ctx.lineTo(i + 2, wy + 4.5 + bend); ctx.lineTo(i + 4, wy + 2 + bend);
    }
    ctx.stroke();
    // 늘어진 두 자락 (걸을 때 더 펄럭임) + 끝의 술
    const f = Math.sin(t * (moving ? 12 : 3)) * (moving ? 3 : 1.2);
    const tails = [[0, 1], [5, -1]];
    for (const [off, dir] of tails) {
      const x0 = 8 + off * 0.4, y0 = wy + 3, x1 = 13 + off + f * dir, y1 = wy + 15 + off * 0.3;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#7d8896'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0 - 2.5, y0); ctx.quadraticCurveTo(x0 + 4 + f, (y0 + y1) / 2, x1 - 2.5, y1);
      ctx.lineTo(x1 + 2.5, y1); ctx.quadraticCurveTo(x0 + 8 + f, (y0 + y1) / 2, x0 + 2.5, y0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#c9d0da'; ctx.lineWidth = 1;   // 자락 위 가로 뜨개 줄
      ctx.beginPath();
      for (let s = 0.3; s < 0.95; s += 0.3) { const yy = y0 + (y1 - y0) * s, xx = x0 + (x1 - x0) * s + f * 0.5 * s; ctx.moveTo(xx - 1.5, yy); ctx.lineTo(xx + 3, yy); }
      ctx.stroke();
      ctx.strokeStyle = '#9aa5b3'; ctx.lineWidth = 1.2;  // 술
      ctx.beginPath();
      for (let q = -2; q <= 2; q += 1.3) { ctx.moveTo(x1 + q, y1); ctx.lineTo(x1 + q + f * 0.3, y1 + 3.5); }
      ctx.stroke();
    }
    // 매듭
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#7d8896'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(9.5, wy + 2.5, 3.6, 3.2, 0.3, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#c9d0da'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(7.5, wy + 2); ctx.lineTo(11.5, wy + 3); ctx.stroke();
    ctx.restore();
  }

  // 고양이: d = 화면용 위치, c = 상태(owner, flip, moving)
  function drawCat(S, c, d, now) {
    const x = d.x, y = d.y, owner = S.players[c.owner];
    ctx.fillStyle = 'rgba(70,50,20,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 9, 13, 4, 0, 0, 7); ctx.fill();
    const step = c.moving ? Math.floor(now * 9) % 2 : 0, bob = c.moving ? -Math.abs(Math.sin(now * 12)) * 1.5 : 0;
    ctx.save(); ctx.translate(x, y + bob); if (c.flip) ctx.scale(-1, 1);
    ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.lineJoin = 'round';
    const body = '#f29a3a', dark = '#c96f1c', light = '#ffe2bd';
    // 꼬리
    const sway = Math.sin(now * (c.moving ? 10 : 3)) * 4;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(-20, -4, -18 + sway * 0.4, -16 + sway); ctx.stroke();
    ctx.strokeStyle = body; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(-20, -4, -18 + sway * 0.4, -16 + sway); ctx.stroke();
    ctx.lineCap = 'butt'; ctx.lineWidth = 2; ctx.strokeStyle = C.ink;
    // 다리
    ctx.fillStyle = dark;
    const lg = step ? [[-8, 2], [5, 0]] : [[-6, 0], [7, 2]];
    for (const [lx, o] of lg) { ctx.fillRect(lx, 4 + o * 0.5, 4, 5); ctx.strokeRect(lx, 4 + o * 0.5, 4, 5); }
    // 몸통
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(-1, 0, 12, 7, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(-5, -1); ctx.moveTo(-1, -7); ctx.lineTo(0, -2); ctx.stroke();
    ctx.strokeStyle = C.ink;
    // 머리
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(6, -20); ctx.lineTo(10, -14); ctx.lineTo(15, -14); ctx.lineTo(19, -20); ctx.lineTo(20, -9);
    ctx.quadraticCurveTo(21, -1, 12, -1); ctx.quadraticCurveTo(3, -1, 4, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(13, -5, 4.5, 3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = C.ink; ctx.fillRect(8, -10, 2, 3); ctx.fillRect(15, -10, 2, 3);
    ctx.fillStyle = '#ff7a8a'; ctx.fillRect(12, -6, 2, 1.5);
    // 내 고양이면 주인 색 목걸이
    if (owner) {
      ctx.strokeStyle = owner.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(5, -2); ctx.quadraticCurveTo(12, 2, 19, -2); ctx.stroke();
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(12, 1, 2, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    if (owner) text(`${owner.name}의 고양이`, x, y - 30, 12, owner.color, 'center', C.ink, 'bold');
    else text('길고양이', x, y - 30, 12, '#ffffff', 'center', C.ink, 'bold');
  }

  // ---------- 정적 준비 ----------
  function buildStatic(S) {
    const c = document.createElement('canvas');
    c.width = S.cols * T; c.height = S.rows * T;
    const g = c.getContext('2d');
    for (let y = 0; y < S.rows; y++) for (let x = 0; x < S.cols; x++) {
      const px = x * T, py = y * T;
      g.fillStyle = (x + y) % 2 ? '#bfe08a' : '#b6da80'; g.fillRect(px, py, T, T);
      const h = hash(x, y);
      if (h < 0.35) { g.fillStyle = '#a3cc6c'; g.fillRect(px + 6 + h * 40 % 18, py + 8 + h * 70 % 16, 2, 4); g.fillRect(px + 9 + h * 40 % 18, py + 9 + h * 70 % 16, 2, 3); }
      else if (h > 0.94) { g.fillStyle = h > 0.97 ? '#fff4c2' : '#ffb3a7'; g.fillRect(px + 12, py + 14, 3, 3); g.fillStyle = '#f0c040'; g.fillRect(px + 13, py + 15, 1, 1); }
    }
    floorLayer = c;
    // 벽: 이어진 칸막이를 긴 블록으로 합침
    wallRects = [];
    const Wd = S.cols * T, Ht = S.rows * T;
    for (let x = 0; x < S.cols; x++) {
      let start = -1;
      for (let y = 0; y <= S.rows; y++) {
        const on = y < S.rows && S.vw[y * S.cols + x];
        if (on && start < 0) start = y;
        if (!on && start >= 0) { wallRects.push({ x: (x + 1) * T - TH / 2, y: start * T - TH / 2, w: TH, h: (y - start) * T + TH }); start = -1; }
      }
    }
    for (let y = 0; y < S.rows; y++) {
      let start = -1;
      for (let x = 0; x <= S.cols; x++) {
        const on = x < S.cols && S.hw[y * S.cols + x];
        if (on && start < 0) start = x;
        if (!on && start >= 0) { wallRects.push({ x: start * T - TH / 2, y: (y + 1) * T - TH / 2, w: (x - start) * T + TH, h: TH }); start = -1; }
      }
    }
    wallRects.push({ x: -TH, y: -TH, w: Wd + TH * 2, h: TH }, { x: -TH, y: Ht, w: Wd + TH * 2, h: TH }, { x: -TH, y: -TH, w: TH, h: Ht + TH * 2 }, { x: Wd, y: -TH, w: TH, h: Ht + TH * 2 });
    furnList = [];
    const basketCols = BS.COLORS.map(c2 => c2.hex);
    for (let y = 0; y < S.rows; y++) for (let x = 0; x < S.cols; x++) {
      const t = S.tiles[y * S.cols + x];
      if (t === BS.T_FURN) furnList.push({ x, y, kind: BS.isBasket(x, y) ? 'basket' : 'crate', col: basketCols[Math.floor(hash(x, y + 3) * basketCols.length)] });
      else if (t === BS.T_CHAIR) furnList.push({ x, y, kind: 'chair' });
    }
  }

  function drawWall(r) {
    const x = r.x, y = r.y, w = r.w, h = r.h;
    ctx.fillStyle = 'rgba(70,50,20,0.18)'; ctx.fillRect(x + 3, y + 2, w, h + 4);
    ctx.fillStyle = '#e3bb84'; ctx.fillRect(x, y + h - WH, w, WH);
    ctx.fillStyle = '#d2a56c'; ctx.fillRect(x, y + h - 4, w, 4);
    ctx.fillStyle = '#fff3dc'; ctx.fillRect(x, y - WH, w, h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 1, y - WH + 1, w - 2, 2);
    ctx.strokeStyle = C.edge; ctx.lineWidth = 2; ctx.strokeRect(x, y - WH, w, h + WH);
    ctx.beginPath(); ctx.moveTo(x, y + h - WH); ctx.lineTo(x + w, y + h - WH); ctx.stroke();
  }
  function drawFurn(f, now) {
    const px = f.x * T, py = f.y * T;
    ctx.imageSmoothingEnabled = false;
    if (f.kind === 'chair') {
      const rock = Math.sin(now * 2 + f.x) * 1.5;
      ctx.fillStyle = 'rgba(70,50,20,0.2)'; ctx.beginPath(); ctx.ellipse(px + 16, py + 28, 14, 4, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(px + 16, py + 28); ctx.rotate(rock * 0.03);
      ctx.drawImage(BS.Sprites.chair(), -16, -30, 32, 32);
      ctx.restore();
    } else if (f.kind === 'basket') {
      ctx.fillStyle = 'rgba(70,50,20,0.2)'; ctx.beginPath(); ctx.ellipse(px + 16, py + 28, 13, 4, 0, 0, 7); ctx.fill();
      ctx.drawImage(BS.Sprites.basket(f.col), px, py - 4, 32, 32);
    } else {
      ctx.fillStyle = 'rgba(70,50,20,0.2)'; ctx.fillRect(px + 4, py + 6, T - 4, T - 2);
      ctx.fillStyle = '#b97b45'; ctx.fillRect(px + 2, py + T - 12, T - 4, 12);
      ctx.fillStyle = '#e8b173'; ctx.fillRect(px + 2, py - 8, T - 4, T - 4);
      ctx.strokeStyle = C.edge; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py - 8, T - 4, T + 8);
      ctx.beginPath(); ctx.moveTo(px + 2, py + T - 12); ctx.lineTo(px + T - 2, py + T - 12);
      ctx.moveTo(px + 6, py - 4); ctx.lineTo(px + T - 6, py + T - 16); ctx.moveTo(px + T - 6, py - 4); ctx.lineTo(px + 6, py + T - 16); ctx.stroke();
    }
  }

  // ---------- 메인 ----------
  Rd.draw = function (S, v, dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // 게임 배경: 하늘색 그라데이션 (타이틀과 같은 하늘)
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#5aa9e6'); sky.addColorStop(0.55, '#9fd1f2'); sky.addColorStop(1, '#e4f4fc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    if (!S) return;
    const key = S.seed + ':' + S.cols;
    if (staticKey !== key) { buildStatic(S); staticKey = key; }
    for (const p of S.players) {
      const d = disp[p.id] || (disp[p.id] = { x: p.x, y: p.y });
      if (Math.hypot(p.x - d.x, p.y - d.y) > 120) { d.x = p.x; d.y = p.y; }
      const k = Math.min(1, dt * 16); d.x += (p.x - d.x) * k; d.y += (p.y - d.y) * k;
    }
    const me = S.players[v.me];
    const viewP = S.players[v.view] || me;
    const z = Math.max(0.8, Math.min(1.45, Math.min(W / 1000, H / 700)));
    const worldW = S.cols * T, worldH = S.rows * T, vw = W / z, vh = (H - 110) / z;
    let cx = viewP ? disp[viewP.id].x - vw / 2 : (worldW - vw) / 2, cy = viewP ? disp[viewP.id].y - vh / 2 : (worldH - vh) / 2;
    cx = worldW + 80 < vw ? (worldW - vw) / 2 : Math.max(-40, Math.min(worldW - vw + 40, cx));
    cy = worldH + 80 < vh ? (worldH - vh) / 2 : Math.max(-60, Math.min(worldH - vh + 40, cy));
    cam = { x: cx, y: cy, z };
    const now = performance.now() / 1000;

    ctx.save(); ctx.scale(z, z); ctx.translate(-cx, -cy);
    ctx.drawImage(floorLayer, 0, 0);

    // 바닥 뜨개 (영토)
    const x0 = Math.max(0, Math.floor(cx / T)), y0 = Math.max(0, Math.floor(cy / T));
    const x1 = Math.min(S.cols - 1, Math.ceil((cx + vw) / T)), y1 = Math.min(S.rows - 1, Math.ceil((cy + vh) / T) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * S.cols + x, o = S.owner[k], px = x * T, py = y * T;
      if (BS.Sim.isVoid(S, x, y)) {
        ctx.fillStyle = '#7a5a40'; ctx.fillRect(px, py, T, T);
        ctx.strokeStyle = 'rgba(255,220,180,0.4)'; ctx.setLineDash([4, 4]); ctx.strokeRect(px + 3, py + 3, T - 6, T - 6); ctx.setLineDash([]);
        continue;
      }
      if (o < 0) continue;
      const col = S.ownerColors[o] || '#888';
      ctx.fillStyle = hexA(col, 0.62); ctx.fillRect(px, py, T, T);
      ctx.strokeStyle = hexA(BS.Sprites.tone(col, 1.45), 0.85); ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < 2; i++) {
        const sx = px + 5 + i * 12;
        ctx.moveTo(sx, py + 6); ctx.lineTo(sx + 5, py + 14); ctx.lineTo(sx + 10, py + 6);
        ctx.moveTo(sx, py + 18); ctx.lineTo(sx + 5, py + 26); ctx.lineTo(sx + 10, py + 18);
      }
      ctx.stroke();
    }

    // 깔기 미리보기 + 조준 방향
    if (me && me.alive) {
      const d = disp[me.id];
      if (me.gauge >= 1 && (v.layHeld || me.laying)) {
        const cand = BS.Sim.layCandidates(S, Object.assign({}, me, { x: d.x, y: d.y, ang: v.aimAng != null ? v.aimAng : me.ang }));
        ctx.strokeStyle = me.color; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
        for (const k of cand) ctx.strokeRect((k % S.cols) * T + 3, ((k / S.cols) | 0) * T + 3, T - 6, T - 6);
        ctx.setLineDash([]);
      }
      if (v.aimAng != null) {
        const a = v.aimAng;
        ctx.fillStyle = hexA('#5a3a22', 0.35);
        ctx.save(); ctx.translate(d.x + Math.cos(a) * 30, d.y + 4 + Math.sin(a) * 22); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }

    // 줍는 것
    for (const pk of S.picks) {
      if (pk.x < cx - 40 || pk.x > cx + vw + 40 || pk.y < cy - 40 || pk.y > cy + vh + 60) continue;
      const bob = Math.sin(now * 3 + pk.id) * 2;
      ctx.fillStyle = 'rgba(70,50,20,0.2)'; ctx.beginPath(); ctx.ellipse(pk.x, pk.y + 8, 8, 3, 0, 0, 7); ctx.fill();
      if (pk.kind === 'yarn') {
        const r = pk.big ? 10 : 7;
        ctx.fillStyle = '#f0b43c'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pk.x, pk.y + bob, r, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#c97a1c'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(pk.x - 2, pk.y + bob, r * 0.6, -1, 1.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(pk.x + 3, pk.y + bob, r * 0.5, 2, 4.2); ctx.stroke();
        if (pk.big) text(String(pk.amt), pk.x, pk.y - 16 + bob, 12, '#fff', 'center', C.ink);
      } else if (pk.kind === 'churu') {
        ctx.save(); ctx.translate(pk.x, pk.y + bob); ctx.rotate(-0.5);
        drawChuru(0, 0, 1);
        ctx.restore();
      }
    }

    // 벽 · 가구 · 캐릭터를 아래쪽 기준으로 정렬해서 그림 (입체감)
    const items = [];
    for (const r of wallRects) if (r.x < cx + vw + 20 && r.x + r.w > cx - 20 && r.y < cy + vh + 40 && r.y + r.h > cy - 40) items.push({ y: r.y + r.h, f: () => drawWall(r) });
    for (const f of furnList) if (f.x * T > cx - 40 && f.x * T < cx + vw + 40 && f.y * T > cy - 40 && f.y * T < cy + vh + 40) items.push({ y: f.y * T + T - 2, f: () => drawFurn(f, now) });
    for (const p of S.players) if (p.alive) items.push({ y: disp[p.id].y + 10, f: () => drawPlayer(S, p, disp[p.id], me, now) });
    if (S.cat) {
      if (!catD || Math.hypot(S.cat.x - catD.x, S.cat.y - catD.y) > 120) catD = { x: S.cat.x, y: S.cat.y };
      const kc = Math.min(1, dt * 16); catD.x += (S.cat.x - catD.x) * kc; catD.y += (S.cat.y - catD.y) * kc;
      items.push({ y: catD.y + 8, f: () => drawCat(S, S.cat, catD, now) });
    } else catD = null;
    items.sort((a, b) => a.y - b.y).forEach(it => it.f());

    // 간택: 츄르를 들고 고양이가 내 주위 3×3칸 안에 들어오면 캐릭터 위에 표시
    if (me && BS.Sim.canTame(S, me)) {
      const d = disp[me.id], pulse = 1 + Math.sin(now * 8) * 0.06;
      ctx.save(); ctx.translate(d.x, d.y - 80); ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(90,58,34,0.3)'; rr(-52, -15, 104, 34, 17); ctx.fill();
      ctx.fillStyle = '#fff3c4'; rr(-54, -19, 108, 34, 17); ctx.fill();
      ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = C.accent; rr(-46, -12, 22, 20, 5); ctx.fill();
      text('E', -35, -1, 15, '#fff', 'center', null, 'bold');
      text('간택', 10, -1, 20, C.ink, 'center', null, 'bold');
      ctx.restore();
    }

    // 타깃 표시
    if (me && me.alive && S.players[me.target] && S.players[me.target].alive && S.phase === 'fight') {
      const d = disp[me.target];
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(d.x, d.y + 8, 20 + Math.sin(now * 6) * 1.5, 9, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
    // 날아가는 작업물
    for (const pr of S.proj) {
      const owner = S.players[pr.owner];
      ctx.fillStyle = 'rgba(70,50,20,0.2)'; ctx.beginPath(); ctx.ellipse(pr.x, pr.y + 20, 8, 3, 0, 0, 7); ctx.fill();
      drawItem(pr.type, pr.x, pr.y, 21, owner ? owner.color : '#fff', now * 10);
    }
    parts = parts.filter(q => (q.t += dt) < q.life);
    for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt; q.vx *= 0.94; ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.c; ctx.fillRect(q.x - 2, q.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    floats = floats.filter(f => (f.t += dt) < 1);
    for (const f of floats) { ctx.globalAlpha = 1 - f.t; text(f.s, f.x, f.y - f.t * 30, 17, f.c, 'center', '#fff7e6', 'bold'); }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 화면 밖 상대 방향
    if (me && me.alive && S.phase === 'fight') {
      for (const o of S.players) {
        if (!o.alive || o.id === me.id) continue;
        const d = disp[o.id], sx = (d.x - cx) * z, sy = (d.y - cy) * z;
        if (sx > 0 && sx < W && sy > 0 && sy < H - 110) continue;
        const ccx = W / 2, ccy = (H - 110) / 2, a = Math.atan2(sy - ccy, sx - ccx);
        const ex = Math.max(26, Math.min(W - 26, ccx + Math.cos(a) * W)), ey = Math.max(60, Math.min(H - 130, ccy + Math.sin(a) * H));
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
        ctx.fillStyle = o.color; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -10); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    drawHud(S, v, me, viewP, dt, now);
  };

  function drawPlayer(S, p, d, me, now) {
    const x = d.x, y = d.y;
    ctx.fillStyle = 'rgba(70,50,20,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 10, 14, 5, 0, 0, 7); ctx.fill();
    if (S.mode === 'team') { ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y + 10, 16, 6, 0, 0, 7); ctx.stroke(); }
    if (p.invT > 0 && Math.floor(now * 20) % 2) ctx.globalAlpha = 0.45;
    const frame = p.moving ? Math.floor(now * 7 + p.id) % 2 : 0;
    const knitting = !!(p.knit && p.knit.started);
    const spr = BS.Sprites.walker(p.color, knitting ? Math.floor(now * 8) % 2 : frame, knitting);
    const shake = p.shakeT > 0 ? Math.sin(now * 80) * 2 : 0;
    const bob = p.moving ? -Math.abs(Math.sin(now * 10)) * 2 : 0;
    ctx.imageSmoothingEnabled = false;
    ctx.save(); ctx.translate(x + shake, y + 12 + bob);
    if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(spr, -17, -44, 34, 44);
    if (p.shield) drawScarf(now + p.id, p.moving);
    ctx.restore();
    if (p.stunT > 0) for (let i = 0; i < 3; i++) { const a = now * 6 + i * 2.1; text('★', x + Math.cos(a) * 15, y - 36 + Math.sin(a) * 4, 11, '#ffd23f', 'center', C.ink); }
    if (p.slowT > 0) text('감김', x, y + 24, 11, '#4f7fd0', 'center', '#fff');
    ctx.globalAlpha = 1;
    const isMe = me && p.id === me.id;
    text(p.name + (isMe ? ' (나)' : '') + (p.connected ? '' : ' …'), x, y - 50, 13, isMe ? '#fff3c4' : '#ffffff', 'center', C.ink, 'bold');
    ctx.fillStyle = C.ink; rr(x - 25, y - 42, 50, 9, 4); ctx.fill();
    const hp = Math.max(0, p.hp) / R.hp;
    ctx.fillStyle = hp > 0.5 ? C.green : hp > 0.25 ? C.yarn : C.red;
    rr(x - 23, y - 40, 46 * hp, 5, 2.5); ctx.fill();
  }

  // ---------- HUD ----------
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  function bar(x, y, w, h, f, col) {
    ctx.fillStyle = 'rgba(90,58,34,0.15)'; rr(x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = col; rr(x, y, Math.max(0, Math.min(1, f)) * w, h, h / 2); ctx.fill();
  }

  function drawHud(S, v, me, viewP, dt, now) {
    // 가운데 위: 매치 정보 + 타이머 (기존의 2배 크기)
    const aliveN = S.players.filter(p => p.alive).length;
    let st = `생존 ${aliveN}/${S.players.length}`;
    if (S.phase === 'fight' && S.mode !== 'br') st += `  ·  ${fmt(S.timeLeft)}`;
    if (S.mode === 'br' && S.phase === 'fight') st += `  ·  풀림까지 ${Math.ceil(R.zoneEvery - S.zoneT)}초`;
    ctx.font = `30px ${FONT}`;
    const stW = ctx.measureText(st).width;
    ctx.font = `24px ${FONT}`;
    const sw = Math.max(stW, ctx.measureText(BS.MODES[S.mode]).width) + 56;
    const infoH = 104, infoY = 10;
    panel(W / 2 - sw / 2, infoY, sw, infoH, 20);
    text(BS.MODES[S.mode], W / 2, infoY + 32, 24, C.inkL, 'center');
    const urgent = S.phase === 'fight' && S.mode !== 'br' && S.timeLeft <= 30;
    text(st, W / 2, infoY + 70, 30, urgent ? C.red : C.ink, 'center');

    // 오른쪽 위: 미니맵 → 그 아래 점수판
    const mapBottom = drawMinimap(S, me);
    drawBoard(S, me, mapBottom + 10);

    // 킬피드 (매치 정보 아래)
    const feedY = infoY + infoH + 22;
    S.feed.filter(f => S.t - f.t < 6).slice(-3).forEach((f, i) => {
      const y = feedY + i * 26;
      ctx.font = `14px ${FONT}`;
      const s = `${f.k}  ▶  ${f.v}`, w = ctx.measureText(s).width;
      ctx.fillStyle = 'rgba(255,247,232,0.92)'; rr(W / 2 - w / 2 - 12, y - 11, w + 24, 22, 11); ctx.fill();
      ctx.strokeStyle = C.edge; ctx.lineWidth = 1.5; ctx.stroke();
      let x = W / 2 - w / 2;
      text(f.k, x, y, 14, f.kc, 'left', '#fff7e6'); x += ctx.measureText(f.k + '  ').width;
      text('▶', x, y, 14, C.inkL); x += ctx.measureText('▶  ').width;
      text(f.v, x, y, 14, f.vc, 'left', '#fff7e6');
    });
    if (S.phase === 'prep') {
      text(`준비 시간 ${Math.ceil(S.prepLeft)}`, W / 2, feedY + 36, 34, '#ffd23f', 'center', C.ink, 'bold');
      text('아직 던질 수 없어요 — WASD로 뜨고, 왼쪽 클릭을 누른 채 걸어서 땅을 넓히세요', W / 2, feedY + 68, 16, '#fff', 'center', C.ink);
    }

    if (!me || !me.alive) {
      if (S.phase !== 'end') {
        panel(W / 2 - 210, H - 96, 420, 64);
        text(me ? 'KO! 판이 끝날 때까지 관전 중' : '관전 중 (다음 판부터 참가)', W / 2, H - 74, 17, C.red, 'center');
        text(`보는 중: ${viewP ? viewP.name : '-'}  ·  A D (← →) 시점 바꾸기`, W / 2, H - 50, 14, C.ink, 'center');
      }
    } else drawBottom(S, me, now, v);

    toasts = toasts.filter(t => (t.t += dt) < 2.8);
    toasts.forEach((t, i) => {
      const y = H - 150 - (toasts.length - 1 - i) * 32;
      ctx.globalAlpha = Math.min(1, (2.8 - t.t) * 2);
      ctx.font = `${t.big ? 19 : 15}px ${FONT}`;
      const w = ctx.measureText(t.s).width;
      panel(W / 2 - w / 2 - 16, y - 15, w + 32, 30, 15);
      text(t.s, W / 2, y, t.big ? 19 : 15, t.big ? C.accent : C.ink, 'center');
    });
    ctx.globalAlpha = 1;

    // 고양이 등장 — 화면 전체
    if (banner) {
      const life = BS.CAT.bannerSec;
      banner.t += dt;
      if (banner.t >= life) banner = null;
      else {
        const a = Math.min(1, banner.t * 4, (life - banner.t) * 2);
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(60,36,20,0.55)'; ctx.fillRect(0, 0, W, H);
        const sc = 1 + Math.max(0, 0.25 - banner.t) * 1.6, size = Math.min(96, W / 9);
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc);
        ctx.font = `bold ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.strokeStyle = C.ink; ctx.strokeText(banner.s, 0, 0);
        ctx.fillStyle = '#ffd23f'; ctx.fillText(banner.s, 0, 0);
        text('🐾 츄르를 들고 다가가 E로 간택받으세요', 0, size * 0.85, Math.max(16, size * 0.24), '#fff', 'center', C.ink);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------- 미니맵 (바닥 타일 1칸 = 색 칸 1개, 땅 주인 색이 바로 반영) ----------
  const HUD_W = 230;
  let mini = null; // { key, cell, base, own, ownCtx, img, walls }
  function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function buildMini(S, key) {
    const cell = Math.max(3, Math.min(6, Math.floor((HUD_W - 20) / S.cols)));
    const cols = S.cols, rows = S.rows;
    // 바닥 (1px = 1칸)
    const base = document.createElement('canvas'); base.width = cols; base.height = rows;
    const bg = base.getContext('2d');
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const t = S.tiles[y * cols + x];
      bg.fillStyle = t === BS.T_FURN ? '#b98a5a' : t === BS.T_CHAIR ? '#a8d276' : ((x + y) % 2 ? '#bfe08a' : '#b6da80');
      bg.fillRect(x, y, 1, 1);
    }
    // 땅 주인 레이어 (매 프레임 갱신)
    const own = document.createElement('canvas'); own.width = cols; own.height = rows;
    const ownCtx = own.getContext('2d');
    const img = ownCtx.createImageData(cols, rows);
    // 벽 (확대된 크기에서 선으로)
    const walls = document.createElement('canvas'); walls.width = cols * cell; walls.height = rows * cell;
    const wg = walls.getContext('2d');
    wg.fillStyle = '#8a5a34';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x;
      if (S.vw[k]) wg.fillRect((x + 1) * cell - 1, y * cell - 1, 2, cell + 2);
      if (S.hw[k]) wg.fillRect(x * cell - 1, (y + 1) * cell - 1, cell + 2, 2);
    }
    mini = { key, cell, base, own, ownCtx, img, walls, cols: S.ownerColors.map(rgbOf) };
  }
  function drawMinimap(S, me) {
    const key = S.seed + ':' + S.cols + ':' + S.ownerColors.join();
    if (!mini || mini.key !== key) buildMini(S, key);
    const m = mini, cell = m.cell, mw = S.cols * cell, mh = S.rows * cell;
    const pw = HUD_W, ph = mh + 20, px = W - pw - 12, py = 10;
    panel(px, py, pw, ph);
    const ox = px + Math.round((pw - mw) / 2), oy = py + 10;

    // 땅 주인 색 갱신
    const d = m.img.data;
    for (let y = 0; y < S.rows; y++) for (let x = 0; x < S.cols; x++) {
      const k = y * S.cols + x, i = k * 4;
      if (BS.Sim.isVoid(S, x, y)) { d[i] = 122; d[i + 1] = 90; d[i + 2] = 64; d[i + 3] = 255; continue; }
      const o = S.owner[k];
      if (o >= 0 && m.cols[o]) { const c = m.cols[o]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 235; }
      else d[i + 3] = 0;
    }
    m.ownCtx.putImageData(m.img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(m.base, ox, oy, mw, mh);
    ctx.drawImage(m.own, ox, oy, mw, mh);
    ctx.drawImage(m.walls, ox, oy, mw, mh);
    ctx.strokeStyle = C.edge; ctx.lineWidth = 2; ctx.strokeRect(ox - 1, oy - 1, mw + 2, mh + 2);

    // 지금 보이는 화면 범위
    const s = cell / T;
    const vx = Math.max(0, cam.x * s), vy = Math.max(0, cam.y * s);
    const vx2 = Math.min(mw, (cam.x + W / cam.z) * s), vy2 = Math.min(mh, (cam.y + (H - 110) / cam.z) * s);
    if (vx2 > vx && vy2 > vy) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.strokeRect(ox + vx, oy + vy, vx2 - vx, vy2 - vy); }

    // 캐릭터 위치
    for (const p of S.players) {
      if (!p.alive) continue;
      const dp = disp[p.id] || p, isMe = me && p.id === me.id;
      const cx = ox + dp.x * s, cy = oy + dp.y * s;
      ctx.fillStyle = p.color; ctx.strokeStyle = isMe ? '#fff' : C.ink; ctx.lineWidth = isMe ? 2.5 : 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, isMe ? 4.5 : 3.5, 0, 7); ctx.fill(); ctx.stroke();
    }
    // 고양이 위치 (주인이 있으면 주인 색 테두리)
    if (S.cat) {
      const cd = catD || S.cat, owner = S.players[S.cat.owner];
      const cx = ox + cd.x * s, cy = oy + cd.y * s;
      ctx.fillStyle = '#f29a3a'; ctx.strokeStyle = owner ? owner.color : C.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - 5, cy - 6); ctx.lineTo(cx - 2, cy - 2); ctx.lineTo(cx + 2, cy - 2); ctx.lineTo(cx + 5, cy - 6); ctx.lineTo(cx + 5, cy + 4); ctx.lineTo(cx - 5, cy + 4); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    return py + ph;
  }

  // 항상 떠 있는 점수판 (오른쪽, 미니맵 아래)
  function drawBoard(S, me, y) {
    const rows = S.players.slice().sort((a, b) => (b.alive - a.alive) * (S.mode === 'br' ? 1 : 0) || BS.Sim.score(S, b) - BS.Sim.score(S, a));
    const w = HUD_W, h = 40 + rows.length * 22, x = W - w - 12;
    panel(x, y, w, h);
    text('점수판', x + 14, y + 18, 14, C.accent, 'left', null, 'bold');
    text('킬', x + 150, y + 18, 11, C.inkL, 'center'); text('땅', x + 184, y + 18, 11, C.inkL, 'center'); text('점수', x + 212, y + 18, 11, C.inkL, 'center');
    rows.forEach((p, i) => {
      const yy = y + 38 + i * 22;
      if (me && p.id === me.id) { ctx.fillStyle = 'rgba(255,138,61,0.16)'; rr(x + 6, yy - 10, w - 12, 20, 6); ctx.fill(); }
      ctx.globalAlpha = p.alive ? 1 : 0.45;
      text(String(i + 1), x + 16, yy, 12, C.inkL, 'center');
      ctx.fillStyle = p.color; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + 32, yy, 5, 0, 7); ctx.fill(); ctx.stroke();
      const nm = p.name.length > 7 ? p.name.slice(0, 6) + '…' : p.name;
      text(nm + (p.alive ? '' : ' ✕'), x + 42, yy, 13, C.ink);
      text(String(p.kills), x + 150, yy, 13, C.ink, 'center');
      text(String(p.alive ? (S.tileCount[BS.Sim.keyOf(S, p)] || 0) : p.finalTiles), x + 184, yy, 13, C.ink, 'center');
      text(String(BS.Sim.score(S, p)), x + 212, yy, 13, C.accent, 'center');
      ctx.globalAlpha = 1;
    });
  }

  function drawBottom(S, me, now, v) {
    const y0 = H - 104, sideW = Math.min(280, W * 0.28);
    // 왼쪽: HP · 실 · 구르기
    panel(12, y0, sideW, 92);
    const lx = 26;
    text(`HP ${Math.ceil(Math.max(0, me.hp))} / ${R.hp}`, lx, y0 + 18, 14, C.ink);
    bar(lx, y0 + 28, sideW - 28, 10, me.hp / R.hp, C.green);
    text(`실 ${me.yarn} / ${R.yarnMax}`, lx, y0 + 50, 14, C.ink);
    bar(lx, y0 + 60, sideW - 28, 10, me.yarn / R.yarnMax, C.yarn);
    const shTxt = me.shield ? '목도리 보호막 두름 (피해 1회 막음)' : me.gauge >= KN.shieldCost ? `Shift 목도리 보호막 (게이지 ${KN.shieldCost})` : `목도리 보호막: 게이지 ${KN.shieldCost} 필요`;
    text(shTxt + (me.combo ? `  ·  콤보 x${me.combo}` : ''), lx, y0 + 81, 12, me.shield ? '#5a7fa8' : C.inkL, 'left', null, me.shield ? 'bold' : '');

    // 오른쪽: 뜨개 게이지
    const rx = W - sideW - 12, gx = rx + 14, gw = sideW - 28;
    // 츄르를 들고 있으면 게이지 위에 아이콘
    if (me.churu) {
      const near = BS.Sim.canTame(S, me), bw2 = near ? 186 : 98, by = y0 - 44;
      panel(rx + sideW - bw2, by, bw2, 36, 18);
      ctx.save(); ctx.translate(rx + sideW - bw2 + 22, by + 18); ctx.rotate(-0.5); drawChuru(0, 0, 1); ctx.restore();
      text(near ? '츄르 · E 눌러 간택!' : '츄르', rx + sideW - bw2 + 40, by + 18, 15, near ? C.accent : C.ink, 'left', null, 'bold');
    }
    panel(rx, y0, sideW, 92);
    text('뜨개 게이지', gx, y0 + 18, 15, C.accent, 'left', null, 'bold');
    text(`${me.gauge} / ${KN.gaugeMax}`, rx + sideW - 14, y0 + 18, 15, C.ink, 'right', null, 'bold');
    bar(gx, y0 + 32, gw, 20, me.gauge / KN.gaugeMax, hexA(me.color, 0.95));
    // 던지기 1번 몫마다 눈금
    ctx.strokeStyle = 'rgba(90,58,34,0.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let g = KN.throwCost; g < KN.gaugeMax; g += KN.throwCost) { const tx = gx + gw * g / KN.gaugeMax; ctx.moveTo(tx, y0 + 33); ctx.lineTo(tx, y0 + 51); }
    ctx.stroke();
    const throwsLeft = Math.floor(me.gauge / KN.throwCost);
    text(`던지기 ${throwsLeft}회 가능 (${KN.throwCost}씩)  ·  깔기 1칸 1 · 남의 땅 2`, gx, y0 + 72, 11.5, C.inkL);

    // 가운데: 항상 떠 있는 코뜨기 창 (화면 가운데 정렬)
    const cw = Math.max(260, Math.min(620, W - 2 * (12 + sideW + 10))), cx0 = W / 2 - cw / 2;
    panel(cx0, y0 - 6, cw, 98);
    const mid = W / 2;
    const k = me.knit;
    if (!k) {
      const full = me.gauge >= KN.gaugeMax;
      text(full ? '뜨개 게이지가 가득 찼어요!' : '실이 없어요', mid, y0 + 26, 18, C.red, 'center');
      text(full ? '왼쪽 클릭을 누른 채 걸어서 땅에 깔거나, 오른쪽 클릭으로 던지세요' : '바닥의 실뭉치를 주우면 바로 뜰 수 있어요', mid, y0 + 54, 13, C.ink, 'center');
    } else {
      const n = k.seq.length, box = Math.max(18, Math.min(32, (cw - 30) / n - 4)), gap = 4;
      const left = k.started ? `${Math.max(0, k.limit - k.t).toFixed(1)}초` : 'WASD를 누르면 시작';
      text(`뜨개 · ${n}코 · ${left}`, mid, y0 + 12, 14, C.ink, 'center');
      const sx = mid - (n * (box + gap) - gap) / 2, sy = y0 + 24;
      const sh = me.shakeT > 0 ? Math.sin(now * 90) * 3 : 0;
      for (let i = 0; i < n; i++) {
        const x = sx + i * (box + gap) + (i === k.idx ? sh : 0);
        rr(x, sy, box, box, 7);
        if (i < k.idx) { ctx.fillStyle = hexA(me.color, 0.75); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke(); }
        else if (i === k.idx) { ctx.fillStyle = me.shakeT > 0 ? 'rgba(232,87,74,0.3)' : '#fffdf7'; ctx.fill(); ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.stroke(); }
        else { ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill(); ctx.strokeStyle = '#c9a77f'; ctx.lineWidth = 1.5; ctx.stroke(); }
        text(i < k.idx ? '✓' : BS.ARROWS[k.seq[i]], x + box / 2, sy + box / 2 + 1, i < k.idx ? box * 0.5 : box * 0.58, i < k.idx ? '#fff' : (i === k.idx ? C.accent : C.ink), 'center', i < k.idx ? C.ink : null, 'bold');
      }
      bar(cx0 + 16, sy + box + 8, cw - 32, 6, k.started ? 1 - k.t / k.limit : 1, k.started ? C.accent : '#e2c9a6');
      text(`실수 ${k.miss}  ·  왼쪽 클릭(누르기) 깔기  ·  오른쪽 클릭 던지기 (게이지 ${KN.throwCost})`, mid, sy + box + 24, 11, C.inkL, 'center');
    }
  }
})();
