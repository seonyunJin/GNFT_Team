// 넓은 탑뷰 맵: 9x9칸 방들이 격자로 붙어 있고, 벽은 칸과 칸 사이의 얇은 선
// vw[k]=1 → k칸 오른쪽에 벽, hw[k]=1 → k칸 아래쪽에 벽
(function () {
  const RS = 9;
  BS.WALL_TH = 8;

  BS.rng = function (seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  function connected(cols, rows, tiles, vw, hw) {
    const N = cols * rows, seen = new Uint8Array(N);
    let start = tiles.findIndex(t => t !== BS.T_FURN);
    const q = [start]; seen[start] = 1;
    for (let qi = 0; qi < q.length; qi++) {
      const k = q[qi], x = k % cols, y = (k / cols) | 0;
      const nb = [];
      if (x < cols - 1 && !vw[k]) nb.push(k + 1);
      if (x > 0 && !vw[k - 1]) nb.push(k - 1);
      if (y < rows - 1 && !hw[k]) nb.push(k + cols);
      if (y > 0 && !hw[k - cols]) nb.push(k - cols);
      for (const n of nb) if (!seen[n] && tiles[n] !== BS.T_FURN) { seen[n] = 1; q.push(n); }
    }
    for (let k = 0; k < N; k++) if (tiles[k] !== BS.T_FURN && !seen[k]) return false;
    return true;
  }

  BS.generateMap = function (nPlayers, seed) {
    const r = BS.rng(seed);
    const rx = nPlayers <= 4 ? 4 : 5, ry = nPlayers <= 4 ? 3 : 4;
    const cols = rx * RS, rows = ry * RS, N = cols * rows;
    const tiles = new Array(N).fill(BS.T_FLOOR);
    const vw = new Array(N).fill(0), hw = new Array(N).fill(0);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x;
      if ((x + 1) % RS === 0 && x < cols - 1) vw[k] = 1;
      if ((y + 1) % RS === 0 && y < rows - 1) hw[k] = 1;
    }
    // 이웃 방 사이 문 (2~3칸)
    for (let j = 0; j < ry; j++) for (let i = 0; i < rx; i++) {
      if (i < rx - 1) {
        const x = (i + 1) * RS - 1, y0 = j * RS + 2 + Math.floor(r() * (RS - 5)), w = r() < 0.5 ? 3 : 2;
        for (let k = 0; k < w; k++) vw[(y0 + k) * cols + x] = 0;
      }
      if (j < ry - 1) {
        const y = (j + 1) * RS - 1, x0 = i * RS + 2 + Math.floor(r() * (RS - 5)), w = r() < 0.5 ? 3 : 2;
        for (let k = 0; k < w; k++) hw[y * cols + x0 + k] = 0;
      }
    }
    // 방마다 흔들의자, 가구, 짧은 칸막이
    const rooms = [], extraV = [], extraH = [];
    for (let j = 0; j < ry; j++) for (let i = 0; i < rx; i++) {
      const ox = i * RS, oy = j * RS;
      const cx = ox + 3 + Math.floor(r() * 3), cy = oy + 3 + Math.floor(r() * 3);
      tiles[cy * cols + cx] = BS.T_CHAIR;
      const near = (x, y) => Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 2;
      const nf = 1 + Math.floor(r() * 2);
      for (let n = 0; n < nf; n++) {
        const w = 1 + Math.floor(r() * 2), h = 1 + Math.floor(r() * 2);
        const fx = ox + 2 + Math.floor(r() * (5 - w + 1)), fy = oy + 2 + Math.floor(r() * (5 - h + 1));
        let ok = true;
        for (let y = fy; y < fy + h; y++) for (let x = fx; x < fx + w; x++) if (near(x, y)) ok = false;
        if (ok) for (let y = fy; y < fy + h; y++) for (let x = fx; x < fx + w; x++) tiles[y * cols + x] = BS.T_FURN;
      }
      if (r() < 0.55) { // 엄폐용 칸막이 3칸
        if (r() < 0.5) {
          const x = ox + 1 + Math.floor(r() * 6), y0 = oy + 1 + Math.floor(r() * 4);
          for (let k = 0; k < 3; k++) if (!near(x, y0 + k) && !near(x + 1, y0 + k)) { vw[(y0 + k) * cols + x] = 1; extraV.push((y0 + k) * cols + x); }
        } else {
          const y = oy + 1 + Math.floor(r() * 6), x0 = ox + 1 + Math.floor(r() * 4);
          for (let k = 0; k < 3; k++) if (!near(x0 + k, y) && !near(x0 + k, y + 1)) { hw[y * cols + x0 + k] = 1; extraH.push(y * cols + x0 + k); }
        }
      }
      rooms.push({ i, j, cx, cy });
    }
    if (!connected(cols, rows, tiles, vw, hw)) { // 길이 막히면 칸막이 제거
      extraV.forEach(k => { vw[k] = 0; }); extraH.forEach(k => { hw[k] = 0; });
    }
    return { cols, rows, tiles, vw, hw, rooms };
  };

  // 서로 가장 멀리 떨어진 방부터 고르기 (팀전은 같은 팀끼리 가까운 방)
  BS.assignSpawns = function (rooms, players, teamMode, seed) {
    const r = BS.rng(seed + 7);
    const d = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
    const free = rooms.slice();
    const out = new Array(players.length);
    const take = (room) => free.splice(free.indexOf(room), 1)[0];
    const farthest = (chosen) => {
      let best = null, bd = -1;
      for (const rm of free) {
        const md = chosen.length ? Math.min(...chosen.map(c => d(c, rm))) : r();
        if (md > bd) { bd = md; best = rm; }
      }
      return best;
    };
    if (!teamMode) {
      const chosen = [];
      players.forEach((p, idx) => { const rm = take(farthest(chosen)); chosen.push(rm); out[idx] = rm; });
      return out;
    }
    const teams = [...new Set(players.map(p => p.team))];
    const anchors = {}, chosen = [], used = new Set();
    teams.forEach(t => { const rm = take(farthest(chosen)); chosen.push(rm); anchors[t] = rm; });
    players.forEach((p, idx) => {
      const a = anchors[p.team];
      if (!used.has(a)) { used.add(a); out[idx] = a; return; }
      let best = free[0];
      for (const rm of free) if (d(rm, a) < d(best, a)) best = rm;
      out[idx] = take(best) || a;
    });
    return out;
  };
})();
