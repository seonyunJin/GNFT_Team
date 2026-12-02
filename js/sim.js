// 게임 규칙 시뮬레이션. 싱글과 멀티 방장이 같은 코드를 돌리고, 멀티 참가자는 결과만 받아 그림
(function () {
  const R = BS.RULES, T = BS.TILE, IT = BS.ITEMS;
  const Sim = BS.Sim = {};
  const rand = Math.random;
  const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const TH = BS.WALL_TH;

  // ---------- 생성 ----------
  Sim.create = function (opts) {
    const seed = opts.seed || ((rand() * 1e9) | 0);
    const list = opts.players;
    const map = BS.generateMap(list.length, seed);
    const mode = opts.mode, teamMode = mode === 'team';
    let teamColors = [];
    const teams = list.map(() => 0);
    if (teamMode) {
      const nTeams = list.length >= 6 ? 3 : 2;
      teamColors = BS.COLORS.slice().sort(() => rand() - 0.5).slice(0, nTeams).map(c => c.hex);
      list.map((_, i) => i).sort(() => rand() - 0.5).forEach((pi, k) => { teams[pi] = k % nTeams; });
    }
    const players = list.map((d, i) => ({
      id: i, name: d.name, color: teamMode ? teamColors[teams[i]] : d.color, team: teamMode ? teams[i] : i,
      ai: d.ai ? { lv: d.ai, think: 0, keyT: 0.5, path: [], repath: 0, seen: {}, stuckT: 0, lx: 0, ly: 0, layT: 0, wantKnit: false } : null,
      x: 0, y: 0, ang: Math.PI / 2, flip: false, kbx: 0, kby: 0, moving: false,
      hp: R.hp, alive: true, yarn: R.yarnStart, inv: [], sel: 0, xp: 0, combo: 0, knit: null,
      cds: [0, 0, 0, 0], dodgeCd: 0, dodgeT: 0, dvx: 0, dvy: 0, invT: 0, slowT: 0, stunT: 0, shakeT: 0,
      target: -1, kills: 0, deathT: 0, finalScore: 0, finalTiles: 0, regenT: 0, lowT: 0, layT: 0, laying: false,
      connected: true, dcT: 0, input: { ax: 0, ay: 0, lay: 0 },
    }));
    const S = {
      mode, seed, cols: map.cols, rows: map.rows, tiles: map.tiles, vw: map.vw, hw: map.hw, rooms: map.rooms,
      owner: new Array(map.tiles.length).fill(-1),
      ownerColors: teamMode ? teamColors : players.map(p => p.color),
      players, proj: [], picks: [], feed: [], fx: [], dirty: new Set(),
      t: 0, phase: 'prep', prepLeft: opts.prep != null ? opts.prep : R.prepMulti,
      timeLeft: R.timeLimit, zone: 0, zoneT: 0, spawnT: 0, countT: 0, tileCount: {},
      nid: 1, results: null, nGroups: teamMode ? teamColors.length : players.length,
    };
    const spawns = BS.assignSpawns(map.rooms, players, teamMode, seed);
    players.forEach((p, i) => {
      const rm = spawns[i];
      p.x = (rm.cx + 0.5) * T; p.y = (rm.cy + 1.5) * T;
      for (let y = rm.cy - 1; y <= rm.cy + 1; y++) for (let x = rm.cx - 1; x <= rm.cx + 1; x++) {
        const k = y * S.cols + x;
        if (S.tiles[k] !== BS.T_FURN) S.owner[k] = keyOf(S, p);
      }
      for (let n = 0; n < 5; n++) {
        const tx = rm.i * 9 + ri(0, 8), ty = rm.j * 9 + ri(0, 8);
        if (S.tiles[ty * S.cols + tx] === BS.T_FLOOR) addPick(S, { kind: 'yarn', amt: R.yarnPickAmt }, (tx + 0.5) * T, (ty + 0.5) * T);
      }
    });
    for (let n = 0; n < players.length * 3; n++) spawnYarn(S);
    recount(S);
    return S;
  };

  // ---------- 도우미 ----------
  function keyOf(S, p) { return S.mode === 'team' ? p.team : p.id; }
  Sim.keyOf = keyOf;
  function enemy(S, a, b) { return a.id !== b.id && (S.mode !== 'team' || a.team !== b.team); }
  Sim.isEnemy = enemy;
  function fx(S, o) { S.fx.push(o); if (S.fx.length > 300) S.fx.shift(); }
  function toast(S, p, msg) { fx(S, { k: 'toast', pid: p.id, msg }); }
  function inb(S, tx, ty) { return tx >= 0 && ty >= 0 && tx < S.cols && ty < S.rows; }
  function furn(S, tx, ty) { return !inb(S, tx, ty) || S.tiles[ty * S.cols + tx] === BS.T_FURN; }
  function ringOf(S, tx, ty) { return Math.min(tx, ty, S.cols - 1 - tx, S.rows - 1 - ty); }
  Sim.isVoid = (S, tx, ty) => S.mode === 'br' && S.zone > 0 && ringOf(S, tx, ty) < S.zone;

  // 칸 사이 이동 가능? (얇은 벽 · 가구)
  function canStep(S, x, y, dx, dy) {
    const nx = x + dx, ny = y + dy;
    if (furn(S, nx, ny)) return false;
    const C = S.cols;
    if (dx === 1) return !S.vw[y * C + x];
    if (dx === -1) return !S.vw[y * C + nx];
    if (dy === 1) return !S.hw[y * C + x];
    if (dy === -1) return !S.hw[ny * C + x];
    return true;
  }
  Sim.canStep = canStep;
  // 점이 벽 안에 있나 (작업물 · 시야용)
  function wallAt(S, x, y, pad) {
    const W = S.cols * T, H = S.rows * T;
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    const tx = Math.floor(x / T), ty = Math.floor(y / T), C = S.cols, h = TH / 2 + pad;
    if (S.vw[ty * C + tx] && Math.abs(x - (tx + 1) * T) <= h) return true;
    if (tx > 0 && S.vw[ty * C + tx - 1] && Math.abs(x - tx * T) <= h) return true;
    if (S.hw[ty * C + tx] && Math.abs(y - (ty + 1) * T) <= h) return true;
    if (ty > 0 && S.hw[(ty - 1) * C + tx] && Math.abs(y - ty * T) <= h) return true;
    return false;
  }
  function circleRect(cx, cy, r, x, y, w, h) {
    const nx = Math.max(x, Math.min(cx, x + w)), ny = Math.max(y, Math.min(cy, y + h));
    return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
  }
  function blocked(S, x, y, r) {
    if (x < r || y < r || x > S.cols * T - r || y > S.rows * T - r) return true;
    const tx0 = Math.floor((x - r) / T), tx1 = Math.floor((x + r) / T), ty0 = Math.floor((y - r) / T), ty1 = Math.floor((y + r) / T);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++)
      if (furn(S, tx, ty) && inb(S, tx, ty) && circleRect(x, y, r - 2, tx * T, ty * T, T, T)) return true;
    const C = S.cols;
    for (let ty = ty0 - 1; ty <= ty1; ty++) for (let tx = tx0 - 1; tx <= tx1; tx++) {
      if (!inb(S, tx, ty)) continue;
      const k = ty * C + tx;
      if (S.vw[k] && circleRect(x, y, r, (tx + 1) * T - TH / 2, ty * T - TH / 2, TH, T + TH)) return true;
      if (S.hw[k] && circleRect(x, y, r, tx * T - TH / 2, (ty + 1) * T - TH / 2, T + TH, TH)) return true;
    }
    return false;
  }
  function setTile(S, k, owner) { if (S.owner[k] !== owner) { S.owner[k] = owner; S.dirty.add(k); } }
  function addPick(S, o, x, y) { o.id = S.nid++; o.x = x; o.y = y; S.picks.push(o); }
  function spawnYarn(S) {
    let pick = null;
    for (let n = 0; n < 16; n++) {
      const tx = ri(0, S.cols - 1), ty = ri(0, S.rows - 1), k = ty * S.cols + tx;
      if (S.tiles[k] !== BS.T_FLOOR || Sim.isVoid(S, tx, ty)) continue;
      pick = [tx, ty];
      if (S.owner[k] < 0) break; // 중립 땅 우선
    }
    if (pick) addPick(S, { kind: 'yarn', amt: R.yarnPickAmt }, (pick[0] + 0.5) * T, (pick[1] + 0.5) * T);
  }
  function recount(S) {
    const c = {};
    for (let i = 0; i < S.owner.length; i++) if (S.owner[i] >= 0) c[S.owner[i]] = (c[S.owner[i]] || 0) + 1;
    S.tileCount = c;
  }
  function tileOf(S, p) { return Math.floor(p.y / T) * S.cols + Math.floor(p.x / T); }
  Sim.unlocked = (p, type) => p.xp >= IT[type].unlock;
  Sim.budgetOf = it => it.budget != null ? it.budget : Math.max(2, it.n * R.tilesPerStitch);
  Sim.score = function (S, p) {
    if (!p.alive) return p.finalScore;
    const tiles = S.tileCount[keyOf(S, p)] || 0;
    return p.kills * R.scoreKill + (S.mode === 'team' ? 0 : tiles) + (S.phase === 'end' ? R.scoreSurvive : 0);
  };

  // ---------- 뜨개 (항상 다음 코가 준비돼 있고, 첫 방향키를 누르면 시간이 흐름) ----------
  function prepareKnit(S, p) {
    const type = Sim.unlocked(p, p.sel) ? p.sel : 0;
    const it = IT[type], n = ri(it.min, it.max), seq = [0];
    for (let i = 1; i < n; i++) seq.push(ri(0, 3));
    p.knit = { type, seq, idx: 0, miss: 0, t: 0, limit: 1 + 0.6 * n, started: false };
  }
  function finishKnit(S, p, complete) {
    const k = p.knit; p.knit = null;
    const n = k.idx;
    if (n <= 0) return;
    const A = Math.max(0.5, 1 - 0.1 * k.miss);
    const Sp = complete ? 1 + 0.2 * Math.max(0, (k.limit - k.t) / k.limit) : 1;
    const C = 1 + 0.05 * Math.min(5, p.combo);
    const dmg = Math.round(5 * Math.pow(n, 1.3) * A * Sp * C * (complete ? 1 : 0.5));
    if (complete && k.miss === 0) p.combo = Math.min(5, p.combo + 1); else p.combo = 0;
    const item = { type: k.type, dmg, n, inc: !complete };
    item.budget = Math.max(2, Math.ceil(n * R.tilesPerStitch * (complete ? 1 : 0.5)));
    p.inv.push(item);
    fx(S, { k: 'knitDone', pid: p.id, type: k.type, dmg, inc: !complete, tiles: item.budget });
  }

  // ---------- 행동 ----------
  Sim.setInput = function (S, pid, inp) { const p = S.players[pid]; if (p) p.input = inp; };

  Sim.action = function (S, pid, a, v) {
    const p = S.players[pid];
    if (!p || !p.alive || S.phase === 'end') return;
    if (a === 'sel') {
      const k = v | 0;
      if (k < 0 || k > 3) return;
      if (!Sim.unlocked(p, k)) { toast(S, p, `${IT[k].name}은(는) 경험치 ${IT[k].unlock}에 열려요`); return; }
      p.sel = k;
      if (p.knit && p.knit.type !== k) p.knit = null; // 다음 틱에 새 작업물로 준비
    } else if (a === 'arrow') {
      const k = p.knit;
      if (!k) {
        if (p.inv.length >= R.invMax) toast(S, p, '템창이 가득 찼어요 — 왼쪽 클릭으로 깔거나 오른쪽 클릭으로 던지세요');
        else if (p.yarn < 1) toast(S, p, '실이 없어요. 실뭉치를 주우세요');
        return;
      }
      if (p.yarn < 1) { toast(S, p, '실이 없어요. 실뭉치를 주우세요'); return; }
      k.started = true;
      if ((v | 0) === k.seq[k.idx]) {
        k.idx++; p.yarn--; p.xp++;
        fx(S, { k: 'stitch', pid: p.id });
        if (k.idx >= k.seq.length) finishKnit(S, p, true);
      } else {
        k.miss++; p.shakeT = 0.25;
        fx(S, { k: 'miss', pid: p.id });
      }
    } else if (a === 'throw') {
      throwItem(S, p, v);
    } else if (a === 'dodge') {
      if (p.dodgeCd > 0 || p.stunT > 0) return;
      let dx = Math.cos(p.ang), dy = Math.sin(p.ang);
      if (p.input.ax || p.input.ay) { const l = Math.hypot(p.input.ax, p.input.ay); dx = p.input.ax / l; dy = p.input.ay / l; }
      p.dvx = dx; p.dvy = dy; p.dodgeT = R.dodgeDur; p.invT = Math.max(p.invT, R.dodgeInv); p.dodgeCd = R.dodgeCd;
      fx(S, { k: 'dodge', pid: p.id });
    }
  };

  function pickItem(p) {
    let idx = p.inv.findIndex(it => it.type === p.sel);
    if (idx < 0) idx = p.inv.length ? 0 : -1;
    return idx;
  }

  // 조준점 근처의 상대를 자동으로 노림
  function aimTarget(S, p, aim) {
    let best = null, bs = 1e9;
    const ax = aim.x - p.x, ay = aim.y - p.y, al = Math.hypot(ax, ay) || 1;
    for (const o of S.players) {
      if (!o.alive || !enemy(S, p, o)) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d > 12 * T) continue;
      const nearAim = Math.hypot(o.x - aim.x, o.y - aim.y);
      const cos = ((o.x - p.x) * ax + (o.y - p.y) * ay) / (d * al || 1);
      let s = 1e9;
      if (nearAim < 90) s = nearAim;
      else if (cos > 0.9) s = 100 + (1 - cos) * 1000 + d * 0.1;
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  function throwItem(S, p, aim) {
    const idx = pickItem(p);
    if (idx < 0) { toast(S, p, '템창이 비었어요. 방향키로 먼저 뜨세요'); return; }
    if (S.phase !== 'fight') { toast(S, p, '준비 시간에는 던질 수 없어요'); return; }
    const item = p.inv[idx];
    if (p.cds[item.type] > 0 || p.stunT > 0) return;
    let tx, ty, tgt = null;
    if (aim && typeof aim.x === 'number') tgt = aimTarget(S, p, aim);
    else tgt = S.players[p.target] && S.players[p.target].alive ? S.players[p.target] : null;
    if (tgt) { tx = tgt.x; ty = tgt.y; p.target = tgt.id; }
    else if (aim && typeof aim.x === 'number') { tx = aim.x; ty = aim.y; }
    else { tx = p.x + Math.cos(p.ang); ty = p.y + Math.sin(p.ang); }
    let dx = tx - p.x, dy = ty - p.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    p.inv.splice(idx, 1);
    const sp = IT[item.type].speed;
    S.proj.push({ id: S.nid++, owner: p.id, type: item.type, x: p.x + dx * 14, y: p.y - 10 + dy * 14, vx: dx * sp, vy: dy * sp, dmg: item.dmg, life: 2.6 });
    p.cds[item.type] = IT[item.type].cd;
    p.ang = Math.atan2(dy, dx);
    fx(S, { k: 'throw', pid: p.id, x: p.x, y: p.y });
  }

  // 왼쪽 클릭을 누르고 있으면: 커서 쪽으로 걸으며 주변의 아직 내 것이 아닌 땅에 작업물을 깜
  Sim.layCandidates = function (S, p) {
    const x = Math.floor(p.x / T), y = Math.floor(p.y / T), key = keyOf(S, p), C = S.cols;
    const fx0 = Math.cos(p.ang), fy0 = Math.sin(p.ang);
    const ahead = Math.abs(fx0) > Math.abs(fy0) ? [Math.sign(fx0), 0] : [0, Math.sign(fy0)];
    const side = [-ahead[1], ahead[0]];
    const order = [[0, 0], ahead, side, [-side[0], -side[1]], [ahead[0] + side[0], ahead[1] + side[1]], [ahead[0] - side[0], ahead[1] - side[1]]];
    const out = [];
    for (const [dx, dy] of order) {
      const nx = x + dx, ny = y + dy;
      if (!inb(S, nx, ny)) continue;
      // 벽 너머는 안 됨
      if (dx && dy) { if (!((canStep(S, x, y, dx, 0) && canStep(S, x + dx, y, 0, dy)) || (canStep(S, x, y, 0, dy) && canStep(S, x, y + dy, dx, 0)))) continue; }
      else if ((dx || dy) && !canStep(S, x, y, dx, dy)) continue;
      const k = ny * C + nx;
      if (S.tiles[k] === BS.T_FURN || Sim.isVoid(S, nx, ny) || S.owner[k] === key) continue;
      let adj = false;
      for (const d of BS.DIRS) { const ax = nx + d[0], ay = ny + d[1]; if (inb(S, ax, ay) && S.owner[ay * C + ax] === key) { adj = true; break; } }
      if (adj) out.push(k);
    }
    return out;
  };
  function layOne(S, p) {
    const idx = pickItem(p);
    if (idx < 0) return false;
    const it = p.inv[idx];
    if (it.budget == null) it.budget = Sim.budgetOf(it);
    const cand = Sim.layCandidates(S, p);
    if (!cand.length) return false;
    const k = cand[0], key = keyOf(S, p);
    const cost = S.owner[k] >= 0 && it.type !== 3 ? 2 : 1; // 남의 땅은 2칸 몫 (가방은 1)
    setTile(S, k, key);
    it.budget -= cost;
    fx(S, { k: 'lay', pid: p.id });
    if (it.budget <= 0) {
      p.inv.splice(idx, 1);
      fx(S, { k: 'place', pid: p.id, type: it.type });
      recount(S);
    }
    return true;
  }

  // ---------- 피해 ----------
  function damage(S, v, dmg, by) {
    if (S.phase !== 'fight' || !v.alive || v.invT > 0) return;
    v.hp -= dmg;
    if (dmg >= 1) {
      v.combo = 0;
      if (v.knit && v.knit.started) v.knit.idx = Math.floor(v.knit.idx * (1 - R.hitKnitLoss));
      fx(S, { k: 'dmg', pid: v.id, x: v.x, y: v.y, n: Math.round(dmg) });
    }
    if (v.hp <= 0) ko(S, v, by);
  }
  function ko(S, v, by) {
    v.hp = 0; v.alive = false; v.knit = null; v.deathT = S.t;
    addPick(S, { kind: 'yarn', amt: v.yarn + R.koBonusYarn, big: true }, v.x, v.y);
    v.inv.forEach((it, i) => addPick(S, { kind: 'item', item: it }, v.x + (i - 1) * 18, v.y + 16));
    v.yarn = 0; v.inv = [];
    const killer = S.players[by];
    if (killer && killer.id !== v.id) killer.kills++;
    v.finalTiles = S.tileCount[keyOf(S, v)] || 0;
    v.finalScore = v.kills * R.scoreKill + (S.mode === 'team' ? 0 : v.finalTiles);
    S.feed.push({ k: killer && killer.id !== v.id ? killer.name : '풀린 실', kc: killer ? killer.color : '#a08060', v: v.name, vc: v.color, t: S.t });
    if (S.feed.length > 6) S.feed.shift();
    fx(S, { k: 'ko', pid: v.id, by, x: v.x, y: v.y });
  }
  function hit(S, pr, v) {
    const owner = S.players[pr.owner];
    damage(S, v, pr.dmg, pr.owner);
    const l = Math.hypot(pr.vx, pr.vy) || 1;
    if (pr.type === 0 && v.knit && v.knit.started) v.knit.idx = Math.max(0, v.knit.idx - 1);
    if (pr.type === 1) v.slowT = 2;
    if (pr.type === 3) { v.kbx = pr.vx / l * 460; v.kby = pr.vy / l * 460; v.stunT = 0.5; }
    if (pr.type === 2) {
      for (const o of S.players) {
        if (o === v || !o.alive || (owner && !enemy(S, owner, o))) continue;
        if (Math.hypot(o.x - pr.x, o.y - pr.y) < 1.6 * T) damage(S, o, pr.dmg * 0.6, pr.owner);
      }
    }
    fx(S, { k: 'hit', x: pr.x, y: pr.y, type: pr.type });
  }

  // ---------- 진행 ----------
  Sim.step = function (S, dt) {
    if (S.phase === 'end') return;
    S.t += dt;
    if (S.phase === 'prep') {
      S.prepLeft -= dt;
      if (S.prepLeft <= 0) { S.phase = 'fight'; fx(S, { k: 'fight' }); }
    } else if (S.mode !== 'br') {
      S.timeLeft -= dt;
      if (S.timeLeft <= 0) { Sim.end(S, '제한 시간 종료'); return; }
    }
    for (const p of S.players) {
      if (p.ai && p.alive) aiStep(S, p, dt);
      stepPlayer(S, p, dt);
    }
    stepProj(S, dt);
    stepPicks(S, dt);

    if (S.mode === 'br' && S.phase === 'fight') {
      S.zoneT += dt;
      const maxZone = Math.floor(Math.min(S.cols, S.rows) / 2) - 3;
      if (S.zoneT >= R.zoneEvery && S.zone < maxZone) {
        S.zoneT = 0; S.zone++;
        for (let y = 0; y < S.rows; y++) for (let x = 0; x < S.cols; x++) if (Sim.isVoid(S, x, y)) setTile(S, y * S.cols + x, -1);
        S.picks = S.picks.filter(pk => !Sim.isVoid(S, Math.floor(pk.x / T), Math.floor(pk.y / T)));
        fx(S, { k: 'zone' });
      }
      for (const p of S.players) if (p.alive && Sim.isVoid(S, Math.floor(p.x / T), Math.floor(p.y / T))) {
        p.hp -= R.zoneDps * dt;
        if (p.hp <= 0) ko(S, p, -1);
      }
    }
    S.countT += dt;
    if (S.countT > 0.5) { S.countT = 0; recount(S); }
    if (S.phase === 'fight') {
      const groups = new Set(S.players.filter(p => p.alive).map(p => keyOf(S, p)));
      if (S.nGroups > 1 && groups.size <= 1) Sim.end(S, groups.size ? '마지막 생존' : '모두 쓰러짐');
    }
  };

  function stepPlayer(S, p, dt) {
    for (let i = 0; i < 4; i++) if (p.cds[i] > 0) p.cds[i] -= dt;
    p.dodgeCd -= dt; p.dodgeT -= dt; p.invT -= dt; p.slowT -= dt; p.stunT -= dt; p.shakeT -= dt;
    if (!p.alive) return;
    if (!p.connected) { p.dcT -= dt; if (p.dcT <= 0) { ko(S, p, -1); return; } }

    if (!p.knit && p.inv.length < R.invMax && p.yarn >= 1) prepareKnit(S, p);
    if (p.knit && p.knit.started) { p.knit.t += dt; if (p.knit.t >= p.knit.limit) finishKnit(S, p, false); }

    const inp = p.input || {};
    let mx = +inp.ax || 0, my = +inp.ay || 0;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (p.stunT > 0) { mx = 0; my = 0; }
    p.moving = Math.hypot(mx, my) > 0.05;
    if (p.moving) { p.ang = Math.atan2(my, mx); if (Math.abs(mx) > 0.2) p.flip = mx < 0; }
    const own = S.owner[tileOf(S, p)] === keyOf(S, p);
    const sp = R.speed * (p.knit && p.knit.started ? R.knitSlow : 1) * (own ? R.ownLandBoost : 1) * (p.slowT > 0 ? 0.7 : 1);
    let vx = mx * sp, vy = my * sp;
    if (p.dodgeT > 0) { vx = p.dvx * R.speed * R.dodgeMul; vy = p.dvy * R.speed * R.dodgeMul; }
    vx += p.kbx; vy += p.kby;
    const decay = Math.exp(-9 * dt); p.kbx *= decay; p.kby *= decay;
    const r = R.radius;
    if (!blocked(S, p.x + vx * dt, p.y, r)) p.x += vx * dt;
    if (!blocked(S, p.x, p.y + vy * dt, r)) p.y += vy * dt;

    // 깔기
    p.laying = !!inp.lay && p.inv.length > 0;
    if (p.laying) {
      p.layT += dt;
      while (p.layT >= R.layEvery) { p.layT -= R.layEvery; if (!layOne(S, p)) { p.layT = 0; break; } }
    } else p.layT = 0;

    if (own) { p.regenT += dt; if (p.regenT >= R.ownLandRegen) { p.regenT = 0; if (p.yarn < R.yarnMax) p.yarn++; } }
    if (p.yarn < 3) { p.lowT += dt; if (p.lowT >= R.lowYarnRegen) { p.lowT = 0; p.yarn++; } } else p.lowT = 0;
  }

  function stepProj(S, dt) {
    const keep = [];
    for (const pr of S.proj) {
      pr.life -= dt;
      if (pr.life <= 0) continue;
      const dist = Math.hypot(pr.vx, pr.vy) * dt, n = Math.max(1, Math.ceil(dist / 4));
      let gone = false;
      for (let s = 0; s < n && !gone; s++) {
        pr.x += pr.vx * dt / n; pr.y += pr.vy * dt / n;
        if (wallAt(S, pr.x, pr.y + 10, 1)) { fx(S, { k: 'poof', x: pr.x, y: pr.y }); gone = true; break; }
        const owner = S.players[pr.owner];
        for (const v of S.players) {
          if (!v.alive || v.id === pr.owner) continue;
          if (Math.hypot(v.x - pr.x, v.y - 10 - pr.y) > R.radius + 10) continue;
          if (owner && !enemy(S, owner, v)) {
            if (pr.type === 2) {
              v.hp = Math.min(R.hp, v.hp + R.teamHeal);
              fx(S, { k: 'heal', pid: v.id, x: v.x, y: v.y, n: R.teamHeal });
              gone = true; break;
            }
            continue;
          }
          if (v.invT > 0) continue;
          hit(S, pr, v); gone = true; break;
        }
      }
      if (!gone) keep.push(pr);
    }
    S.proj = keep;
  }

  function stepPicks(S, dt) {
    S.spawnT += dt;
    if (S.spawnT >= R.yarnSpawnEvery) {
      S.spawnT = 0;
      const n = Math.max(1, Math.ceil(S.players.filter(p => p.alive).length / 2) + 1);
      for (let i = 0; i < n && S.picks.length < R.maxPicks; i++) spawnYarn(S);
    }
    for (const p of S.players) {
      if (!p.alive) continue;
      for (let i = S.picks.length - 1; i >= 0; i--) {
        const pk = S.picks[i];
        if (Math.hypot(pk.x - p.x, pk.y - p.y) > 22) continue;
        if (pk.kind === 'yarn') {
          const take = Math.min(pk.amt, R.yarnMax - p.yarn);
          if (take <= 0) continue;
          p.yarn += take; pk.amt -= take;
          fx(S, { k: 'pick', pid: p.id, n: take, x: pk.x, y: pk.y });
          if (pk.amt <= 0) S.picks.splice(i, 1);
        } else if (pk.kind === 'item' && p.inv.length < R.invMax) {
          p.inv.push(pk.item); S.picks.splice(i, 1);
          fx(S, { k: 'pickItem', pid: p.id, x: pk.x, y: pk.y });
        }
      }
    }
  }

  Sim.end = function (S, reason) {
    if (S.phase === 'end') return;
    recount(S);
    S.phase = 'end';
    const rows = S.players.map(p => {
      const tiles = p.alive ? (S.tileCount[keyOf(S, p)] || 0) : p.finalTiles;
      const score = p.alive ? p.kills * R.scoreKill + (S.mode === 'team' ? 0 : tiles) + R.scoreSurvive : p.finalScore;
      return { id: p.id, name: p.name, color: p.color, team: p.team, kills: p.kills, tiles, alive: p.alive, score, deathT: p.deathT };
    });
    let teams = null;
    if (S.mode === 'team') {
      teams = S.ownerColors.map((c, t) => {
        const mem = rows.filter(r => r.team === t);
        return { team: t, color: c, score: mem.reduce((a, r) => a + r.score, 0) + (S.tileCount[t] || 0), tiles: S.tileCount[t] || 0, alive: mem.some(r => r.alive) };
      }).sort((a, b) => b.score - a.score);
    }
    if (S.mode === 'br') rows.sort((a, b) => (b.alive - a.alive) || (b.deathT - a.deathT) || (b.kills - a.kills));
    else rows.sort((a, b) => b.score - a.score);
    S.results = { reason, rows, teams };
    fx(S, { k: 'end' });
  };

  Sim.disconnect = function (S, pid) {
    const p = S.players[pid];
    if (p && p.connected) { p.connected = false; p.dcT = 10; }
  };

  Sim.snapshot = function (S) {
    return {
      t: S.t, phase: S.phase, prepLeft: S.prepLeft, timeLeft: S.timeLeft, zone: S.zone, zoneT: S.zoneT,
      players: S.players.map(p => { const o = Object.assign({}, p); delete o.ai; delete o.input; return o; }),
      proj: S.proj, picks: S.picks, feed: S.feed, tileCount: S.tileCount, results: S.results,
    };
  };
  Sim.staticInit = function (S) {
    return { mode: S.mode, seed: S.seed, cols: S.cols, rows: S.rows, tiles: S.tiles, vw: S.vw, hw: S.hw, rooms: S.rooms, owner: S.owner, ownerColors: S.ownerColors, nGroups: S.nGroups };
  };

  // ---------- AI ----------
  function los(S, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), n = Math.ceil(d / 6);
    for (let i = 1; i < n; i++) if (wallAt(S, a.x + dx * i / n, a.y + dy * i / n, 0)) return false;
    return true;
  }
  function bfs(S, sx, sy, goalFn) {
    const C = S.cols, N = C * S.rows, prev = new Int32Array(N).fill(-1);
    const s = sy * C + sx;
    const q = [s]; prev[s] = s;
    let g = -1;
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi], x = c % C, y = (c / C) | 0;
      if (c !== s && goalFn(x, y, c)) { g = c; break; }
      for (const d of BS.DIRS) {
        const nx = x + d[0], ny = y + d[1];
        if (!inb(S, nx, ny)) continue;
        const nk = ny * C + nx;
        if (prev[nk] >= 0 || !canStep(S, x, y, d[0], d[1])) continue;
        prev[nk] = c; q.push(nk);
      }
      if (q.length > 2500) break;
    }
    if (g < 0) return null;
    const path = [];
    for (let c = g; c !== s; c = prev[c]) path.push([c % C, (c / C) | 0]);
    return path.reverse();
  }
  function pickPath(S, p, foe, laying) {
    const L = BS.AI_LEVELS[p.ai.lv];
    const ptx = Math.floor(p.x / T), pty = Math.floor(p.y / T), key = keyOf(S, p);
    if (S.mode === 'br' && S.zone > 0 && ringOf(S, ptx, pty) < S.zone + 2) {
      const cx = S.cols >> 1, cy = S.rows >> 1;
      return bfs(S, ptx, pty, (x, y) => Math.abs(x - cx) + Math.abs(y - cy) < 3);
    }
    if (laying) { // 내 땅 가장자리 바깥으로
      const path = bfs(S, ptx, pty, (x, y, k) => S.owner[k] !== key && S.tiles[k] === BS.T_FLOOR && !Sim.isVoid(S, x, y) && rand() < 0.35);
      if (path) return path;
    }
    if (p.yarn < 8) {
      const set = new Set(S.picks.filter(pk => pk.kind === 'yarn' || p.inv.length < R.invMax).map(pk => Math.floor(pk.y / T) * S.cols + Math.floor(pk.x / T)));
      if (set.size) { const path = bfs(S, ptx, pty, (x, y, k) => set.has(k)); if (path) return path; }
    }
    if (foe && S.phase === 'fight' && p.inv.length && rand() < L.aggro) {
      const fx0 = Math.floor(foe.x / T), fy0 = Math.floor(foe.y / T);
      return bfs(S, ptx, pty, (x, y) => Math.abs(x - fx0) + Math.abs(y - fy0) <= 3);
    }
    const gx = ptx + ri(-8, 8), gy = pty + ri(-8, 8);
    return bfs(S, ptx, pty, (x, y) => Math.abs(x - gx) + Math.abs(y - gy) <= 1);
  }

  function aiStep(S, p, dt) {
    const a = p.ai, L = BS.AI_LEVELS[a.lv];
    // 뜨개: 템창에 자리가 있고 실이 넉넉하면 방향키를 누름
    a.wantKnit = p.inv.length < R.invMax && p.yarn >= 3;
    if (p.knit && (p.knit.started || a.wantKnit)) {
      a.keyT -= dt;
      if (a.keyT <= 0) {
        a.keyT = (1 / L.kps) * (0.7 + rand() * 0.6);
        const c = p.knit.seq[p.knit.idx];
        Sim.action(S, p.id, 'arrow', rand() < L.miss ? (c + 1 + ri(0, 2)) % 4 : c);
      }
    }
    // 피하기
    let dodged = false;
    if (L.dodge > 0 && p.dodgeCd <= 0) {
      for (const pr of S.proj) {
        if (pr.owner === p.id || a.seen[pr.id]) continue;
        const owner = S.players[pr.owner];
        if (owner && !enemy(S, owner, p)) continue;
        const rx = p.x - pr.x, ry = p.y - 10 - pr.y, d = Math.hypot(rx, ry);
        if (d > 130) continue;
        const sp = Math.hypot(pr.vx, pr.vy) || 1;
        if ((pr.vx * rx + pr.vy * ry) / sp < 0) continue;
        if (Math.abs(pr.vx * ry - pr.vy * rx) / sp > 24) continue;
        a.seen[pr.id] = 1;
        if (rand() < L.dodge) {
          const s = rand() < 0.5 ? 1 : -1;
          p.input = { ax: -pr.vy / sp * s, ay: pr.vx / sp * s, lay: 0 };
          Sim.action(S, p.id, 'dodge'); dodged = true;
        }
        break;
      }
    }

    a.think -= dt; a.repath -= dt; a.layT -= dt;
    let foe = null, fd = 1e9;
    for (const o of S.players) {
      if (!o.alive || !enemy(S, p, o)) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < fd) { fd = d; foe = o; }
    }
    if (a.think <= 0) {
      a.think = 0.25 + rand() * 0.25;
      let acted = false;
      const blanket = S.mode === 'team' && S.phase === 'fight' && p.inv.find(it => it.type === 2);
      if (blanket && p.cds[2] <= 0) {
        const mate = S.players.find(o => o.alive && o.id !== p.id && !enemy(S, p, o) && o.hp < R.hp - 80 && Math.hypot(o.x - p.x, o.y - p.y) < 7 * T && los(S, p, o));
        if (mate) { p.sel = 2; p.target = mate.id; throwItem(S, p, null); acted = true; }
      }
      if (!acted && S.phase === 'fight' && p.inv.length && foe && fd < 9 * T && rand() < L.aggro && los(S, p, foe)) {
        const best = p.inv.slice().sort((x, y) => y.dmg - x.dmg)[0];
        if (p.cds[best.type] <= 0) { p.sel = best.type; p.target = foe.id; throwItem(S, p, null); acted = true; }
      }
      if (!acted && p.inv.length && a.layT <= 0 && (fd > 6 * T || S.phase === 'prep') && rand() < (S.mode === 'br' ? 0.2 : 0.5)) {
        a.layT = 1.5 + rand() * 2; a.repath = 0;
      }
      // 고를 작업물
      if (!p.knit || !p.knit.started) {
        const cap = a.lv === 'easy' ? 1 : 3;
        const opts = [0, 1, 2, 3].filter(t => t <= cap && Sim.unlocked(p, t) && IT[t].min <= p.yarn);
        if (opts.length) {
          const t = rand() < 0.6 ? opts[opts.length - 1] : opts[ri(0, opts.length - 1)];
          if (t !== p.sel) Sim.action(S, p.id, 'sel', t);
        }
      }
    }
    if (dodged || p.dodgeT > 0) return;

    const laying = a.layT > 0 && p.inv.length > 0;
    if (Math.hypot(p.x - a.lx, p.y - a.ly) < 1.5) a.stuckT += dt; else a.stuckT = 0;
    a.lx = p.x; a.ly = p.y;
    if (!a.path || !a.path.length || a.repath <= 0 || a.stuckT > 0.8) {
      a.path = pickPath(S, p, foe, laying) || [];
      a.repath = 1.5 + rand(); a.stuckT = 0;
    }
    let ax = 0, ay = 0;
    if (a.path.length) {
      const [tx, ty] = a.path[0];
      const dx = (tx + 0.5) * T - p.x, dy = (ty + 0.5) * T - p.y, d = Math.hypot(dx, dy);
      if (d < 6) a.path.shift(); else { ax = dx / d; ay = dy / d; }
    }
    if (foe && fd < 3 * T && a.lv === 'hard' && S.phase === 'fight') {
      const dx = p.x - foe.x, dy = p.y - foe.y, d = Math.hypot(dx, dy) || 1; ax = dx / d; ay = dy / d;
    }
    p.input = { ax, ay, lay: laying ? 1 : 0 };
  }
})();
