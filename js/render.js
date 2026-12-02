// 캔버스 렌더링: 따뜻한 탑뷰 (잔디 바닥 · 도톰한 크림색 벽 · 도트 할머니), 머리 위 닉네임 + 체력바, HUD
(function () {
  const T = BS.TILE, IT = BS.ITEMS, R = BS.RULES, TH = BS.WALL_TH, WH = 16;
  const Rd = BS.Render = {};
  let cv, ctx, W = 0, H = 0, DPR = 1;
  let floorLayer = null, staticKey = '', wallRects = [], furnList = [];
  const disp = {};
  let floats = [], parts = [], toasts = [];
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
  Rd.reset = function () { staticKey = ''; floats = []; parts = []; toasts = []; for (const k in disp) delete disp[k]; };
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
  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  // ---------- 효과 ----------
  Rd.addFx = function (list, me) {
    for (const f of list) {
      if (f.k === 'dmg') floats.push({ x: f.x, y: f.y - 46, s: '-' + f.n, c: '#e8574a', t: 0 });
      else if (f.k === 'heal') floats.push({ x: f.x, y: f.y - 46, s: '+' + f.n, c: '#3fae4a', t: 0 });
      else if (f.k === 'pick' && f.pid === me) floats.push({ x: f.x, y: f.y - 14, s: `+${f.n} 실`, c: '#d98a1c', t: 0 });
      else if (f.k === 'toast' && f.pid === me) toasts.push({ s: f.msg, t: 0 });
      else if (f.k === 'knitDone' && f.pid === me) toasts.push({ s: `${IT[f.type].name} 완성${f.inc ? '(미완성)' : ''} · 데미지 ${f.dmg} · 땅 ${f.tiles}칸 → 템창`, t: 0 });
      else if (f.k === 'place' && f.pid === me) toasts.push({ s: `${IT[f.type].name}을(를) 다 깔았어요`, t: 0 });
      else if (f.k === 'fight') toasts.push({ s: '준비 끝! 이제 던질 수 있어요', t: 0, big: true });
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
      if (t === BS.T_FURN) furnList.push({ x, y, kind: hash(x + 7, y) < 0.35 ? 'basket' : 'crate', col: basketCols[Math.floor(hash(x, y + 3) * basketCols.length)] });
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
    ctx.fillStyle = '#f2d3a2'; ctx.fillRect(0, 0, W, H);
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
      if (me.inv.length && (v.layHeld || me.laying)) {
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
      } else drawItem(pk.item.type, pk.x, pk.y + bob, 22, '#fff7e6');
    }

    // 벽 · 가구 · 캐릭터를 아래쪽 기준으로 정렬해서 그림 (입체감)
    const items = [];
    for (const r of wallRects) if (r.x < cx + vw + 20 && r.x + r.w > cx - 20 && r.y < cy + vh + 40 && r.y + r.h > cy - 40) items.push({ y: r.y + r.h, f: () => drawWall(r) });
    for (const f of furnList) if (f.x * T > cx - 40 && f.x * T < cx + vw + 40 && f.y * T > cy - 40 && f.y * T < cy + vh + 40) items.push({ y: f.y * T + T - 2, f: () => drawFurn(f, now) });
    for (const p of S.players) if (p.alive) items.push({ y: disp[p.id].y + 10, f: () => drawPlayer(S, p, disp[p.id], me, now) });
    items.sort((a, b) => a.y - b.y).forEach(it => it.f());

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
      drawItem(pr.type, pr.x, pr.y, pr.type === 3 ? 24 : 21, owner ? owner.color : '#fff', now * 10);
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
    if (p.inv.length) {
      for (let i = 0; i < R.invMax; i++) {
        ctx.fillStyle = i < p.inv.length ? p.color : 'rgba(255,255,255,0.6)'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x + 32 + i * 8, y - 38, 3, 0, 7); ctx.fill(); ctx.stroke();
      }
    }
  }

  // ---------- HUD ----------
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  function bar(x, y, w, h, f, col) {
    ctx.fillStyle = 'rgba(90,58,34,0.15)'; rr(x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = col; rr(x, y, Math.max(0, Math.min(1, f)) * w, h, h / 2); ctx.fill();
  }

  function drawHud(S, v, me, viewP, dt, now) {
    // 왼쪽 위 상태
    const aliveN = S.players.filter(p => p.alive).length;
    let st = `생존 ${aliveN}/${S.players.length}`;
    if (S.phase === 'fight' && S.mode !== 'br') st += `  ·  ${fmt(S.timeLeft)}`;
    if (S.mode === 'br' && S.phase === 'fight') st += `  ·  풀림까지 ${Math.ceil(R.zoneEvery - S.zoneT)}초`;
    ctx.font = `15px ${FONT}`;
    const sw = Math.max(ctx.measureText(st).width, ctx.measureText(BS.MODES[S.mode]).width) + 28;
    panel(12, 10, sw, 52);
    text(BS.MODES[S.mode], 26, 26, 12, C.inkL);
    text(st, 26, 45, 15, C.ink);

    drawBoard(S, me);

    // 킬피드 (위 가운데)
    S.feed.filter(f => S.t - f.t < 6).slice(-3).forEach((f, i) => {
      const y = 24 + i * 26;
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
      text(`준비 시간 ${Math.ceil(S.prepLeft)}`, W / 2, 104, 34, '#ffd23f', 'center', C.ink, 'bold');
      text('아직 던질 수 없어요 — 방향키로 뜨고, 왼쪽 클릭을 누른 채 걸어서 땅을 넓히세요', W / 2, 136, 16, '#fff', 'center', C.ink);
    }

    if (!me || !me.alive) {
      if (S.phase !== 'end') {
        panel(W / 2 - 210, H - 96, 420, 64);
        text(me ? 'KO! 판이 끝날 때까지 관전 중' : '관전 중 (다음 판부터 참가)', W / 2, H - 74, 17, C.red, 'center');
        text(`보는 중: ${viewP ? viewP.name : '-'}  ·  ← → 시점 바꾸기`, W / 2, H - 50, 14, C.ink, 'center');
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
  }

  // 항상 떠 있는 점수판 (오른쪽 위)
  function drawBoard(S, me) {
    const rows = S.players.slice().sort((a, b) => (b.alive - a.alive) * (S.mode === 'br' ? 1 : 0) || BS.Sim.score(S, b) - BS.Sim.score(S, a));
    const w = 230, h = 40 + rows.length * 22, x = W - w - 12, y = 10;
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
    const y0 = H - 104, sideW = Math.min(240, W * 0.26);
    // 왼쪽: HP · 실 · 구르기
    panel(12, y0, sideW, 92);
    text(`HP ${Math.ceil(Math.max(0, me.hp))} / ${R.hp}`, 26, y0 + 18, 14, C.ink);
    bar(26, y0 + 28, sideW - 28, 10, me.hp / R.hp, C.green);
    text(`실 ${me.yarn} / ${R.yarnMax}`, 26, y0 + 50, 14, C.ink);
    bar(26, y0 + 60, sideW - 28, 10, me.yarn / R.yarnMax, C.yarn);
    text((me.dodgeCd > 0 ? `구르기 ${me.dodgeCd.toFixed(1)}초` : 'Shift 구르기 준비됨') + (me.combo ? `  ·  콤보 x${me.combo}` : ''), 26, y0 + 81, 12, C.inkL);

    // 오른쪽: 템창 · 작업물 키 · 경험치
    const rx = W - sideW - 12;
    panel(rx, y0, sideW, 92);
    const slotW = (sideW - 36) / 3;
    for (let i = 0; i < R.invMax; i++) {
      const it = me.inv[i], x = rx + 12 + i * (slotW + 6), y = y0 + 10;
      rr(x, y, slotW, 40, 8);
      if (it) {
        ctx.fillStyle = it.type === me.sel ? 'rgba(255,138,61,0.22)' : 'rgba(255,255,255,0.7)'; ctx.fill();
        ctx.strokeStyle = it.type === me.sel ? C.accent : C.edge; ctx.lineWidth = 2; ctx.stroke();
        drawItem(it.type, x + 14, y + 20, 20, me.color);
        text(String(it.dmg), x + slotW - 14, y + 13, 12, C.red, 'center', null, 'bold');
        text(`${BS.Sim.budgetOf(it)}칸`, x + slotW - 14, y + 29, 10, C.inkL, 'center');
      } else { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#c9a77f'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
    }
    const kw = (sideW - 24 - 9) / 4;
    for (let k = 0; k < 4; k++) {
      const x = rx + 12 + k * (kw + 3), y = y0 + 56;
      const open = BS.Sim.unlocked(me, k), on = me.sel === k;
      rr(x, y, kw, 18, 5);
      ctx.fillStyle = on ? 'rgba(255,138,61,0.25)' : 'rgba(255,255,255,0.6)'; ctx.fill();
      ctx.lineWidth = on ? 2 : 1; ctx.strokeStyle = on ? C.accent : open ? C.edge : '#d9c2a2';
      if (!open) ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
      text(`${k + 1} ${IT[k].name}`, x + kw / 2, y + 9.5, 10.5, open ? C.ink : '#c2a888', 'center');
    }
    const nxt = IT.find(it => it.unlock > me.xp);
    const prev = [...IT].reverse().find(it => it.unlock <= me.xp).unlock;
    bar(rx + 12, y0 + 80, sideW - 24, 5, nxt ? (me.xp - prev) / (nxt.unlock - prev) : 1, '#6aa8e8');
    text(nxt ? `경험치 ${me.xp}/${nxt.unlock} → ${nxt.name}` : `경험치 ${me.xp} · 모두 열림`, rx + sideW - 12, y0 - 10, 11, '#fff', 'right', C.ink);

    // 가운데: 항상 떠 있는 코뜨기 창
    const cx0 = 12 + sideW + 10, cw = rx - 10 - cx0;
    panel(cx0, y0 - 6, cw, 98);
    const mid = cx0 + cw / 2;
    const k = me.knit;
    if (!k) {
      const full = me.inv.length >= R.invMax;
      text(full ? '템창이 가득 찼어요!' : '실이 없어요', mid, y0 + 26, 18, C.red, 'center');
      text(full ? '왼쪽 클릭을 누른 채 걸어서 땅에 깔거나, 오른쪽 클릭으로 던지세요' : '바닥의 실뭉치를 주우면 바로 뜰 수 있어요', mid, y0 + 54, 13, C.ink, 'center');
    } else {
      const n = k.seq.length, box = Math.max(18, Math.min(32, (cw - 30) / n - 4)), gap = 4;
      const left = k.started ? `${Math.max(0, k.limit - k.t).toFixed(1)}초` : '방향키를 누르면 시작';
      text(`${IT[k.type].name} · ${n}코 · ${left}`, mid, y0 + 12, 14, C.ink, 'center');
      const sx = mid - (n * (box + gap) - gap) / 2, sy = y0 + 24;
      const sh = me.shakeT > 0 ? Math.sin(now * 90) * 3 : 0;
      for (let i = 0; i < n; i++) {
        const x = sx + i * (box + gap) + (i === k.idx ? sh : 0);
        rr(x, sy, box, box, 7);
        if (i < k.idx) { ctx.fillStyle = hexA(me.color, 0.75); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke(); }
        else if (i === k.idx) { ctx.fillStyle = me.shakeT > 0 ? 'rgba(232,87,74,0.3)' : '#fffdf7'; ctx.fill(); ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.stroke(); }
        else { ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill(); ctx.strokeStyle = '#c9a77f'; ctx.lineWidth = 1.5; ctx.stroke(); }
        text(i < k.idx ? '✓' : BS.ARROWS[k.seq[i]], x + box / 2, sy + box / 2 + 1, i < k.idx ? box * 0.5 : box * 0.62, i < k.idx ? '#fff' : (i === k.idx ? C.accent : C.ink), 'center', i < k.idx ? C.ink : null, 'bold');
      }
      bar(cx0 + 16, sy + box + 8, cw - 32, 6, k.started ? 1 - k.t / k.limit : 1, k.started ? C.accent : '#e2c9a6');
      text(`실수 ${k.miss}  ·  1~4 작업물 바꾸기  ·  왼쪽 클릭(누르기) 깔기  ·  오른쪽 클릭 던지기`, mid, sy + box + 24, 11, C.inkL, 'center');
    }
  }
})();
