// 게임 규칙 시뮬레이션. 싱글과 멀티 방장이 같은 코드를 돌리고, 멀티 참가자는 결과만 받아 그림
(function () {
  const R = BS.RULES, T = BS.TILE, KN = BS.KNIT, CAT = BS.CAT;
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
      hp: R.hp, alive: true, yarn: R.yarnStart, gauge: 0, churu: false, combo: 0, knit: null,
      throwCd: 0, shield: false, invT: 0, slowT: 0, stunT: 0, shakeT: 0,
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
      fightT: 0, churuN: 0, catDone: false, cat: null, safe: new Uint8Array(map.tiles.length),
    };
    // 흔들의자 주변은 고양이가 지나가도 땅이 그대로
    for (let y = 0; y < S.rows; y++) for (let x = 0; x < S.cols; x++) {
      if (S.tiles[y * S.cols + x] !== BS.T_CHAIR) continue;
      for (let dy = -CAT.safeRadius; dy <= CAT.safeRadius; dy++) for (let dx = -CAT.safeRadius; dx <= CAT.safeRadius; dx++)
        if (inb(S, x + dx, y + dy)) S.safe[(y + dy) * S.cols + x + dx] = 1;
    }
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
  // 실뭉치 · 츄르 공용: 빈 바닥(중립 땅 우선)에 놓음
  function spawnPick(S, o) {
    let pick = null;
    for (let n = 0; n < 16; n++) {
      const tx = ri(0, S.cols - 1), ty = ri(0, S.rows - 1), k = ty * S.cols + tx;
      if (S.tiles[k] !== BS.T_FLOOR || Sim.isVoid(S, tx, ty)) continue;
      pick = [tx, ty];
      if (S.owner[k] < 0) break; // 중립 땅 우선
    }
    if (pick) addPick(S, o, (pick[0] + 0.5) * T, (pick[1] + 0.5) * T);
  }
  function spawnYarn(S) { spawnPick(S, { kind: 'yarn', amt: R.yarnPickAmt }); }
  function recount(S) {
    const c = {};
    for (let i = 0; i < S.owner.length; i++) if (S.owner[i] >= 0) c[S.owner[i]] = (c[S.owner[i]] || 0) + 1;
    S.tileCount = c;
  }
  function tileOf(S, p) { return Math.floor(p.y / T) * S.cols + Math.floor(p.x / T); }
  Sim.score = function (S, p) {
    if (!p.alive) return p.finalScore;
    const tiles = S.tileCount[keyOf(S, p)] || 0;
    return p.kills * R.scoreKill + (S.mode === 'team' ? 0 : tiles) + (S.phase === 'end' ? R.scoreSurvive : 0);
  };

  // ---------- 뜨개 (항상 다음 코가 준비돼 있고, 첫 키를 누르면 시간이 흐름) → 뜨개 게이지 ----------
  function prepareKnit(S, p) {
    const n = ri(KN.min, KN.max), seq = [];
    for (let i = 0; i < n; i++) seq.push(ri(0, 3)); // 첫 코도 W A S D 중 무작위
    p.knit = { seq, idx: 0, miss: 0, t: 0, limit: 1 + 0.6 * n, started: false };
  }
  function finishKnit(S, p, complete) {
    const k = p.knit; p.knit = null;
    const n = k.idx;
    if (n <= 0) return;
    const C = 1 + 0.05 * Math.min(5, p.combo);
    if (complete && k.miss === 0) p.combo = Math.min(5, p.combo + 1); else p.combo = 0;
    const gain = Math.max(1, Math.round(n * KN.gaugePerStitch * C * (complete ? 1 : 0.5)));
    const before = p.gauge;
    p.gauge = Math.min(KN.gaugeMax, p.gauge + gain);
    fx(S, { k: 'knitDone', pid: p.id, inc: !complete, gain: p.gauge - before });
  }

  // ---------- 행동 ----------
  Sim.setInput = function (S, pid, inp) { const p = S.players[pid]; if (p) p.input = inp; };

  Sim.action = function (S, pid, a, v) {
    const p = S.players[pid];
    if (!p || !p.alive || S.phase === 'end') return;
    if (a === 'arrow') {
      const k = p.knit;
      if (!k) {
        if (p.gauge >= KN.gaugeMax) toast(S, p, '뜨개 게이지가 가득 찼어요 — 왼쪽 클릭으로 깔거나 오른쪽 클릭으로 던지세요');
        else if (p.yarn < 1) toast(S, p, '실이 없어요. 실뭉치를 주우세요');
        return;
      }
      if (p.yarn < 1) { toast(S, p, '실이 없어요. 실뭉치를 주우세요'); return; }
      k.started = true;
      if ((v | 0) === k.seq[k.idx]) {
        k.idx++; p.yarn--;
        fx(S, { k: 'stitch', pid: p.id });
        if (k.idx >= k.seq.length) finishKnit(S, p, true);
      } else {
        k.miss++; p.shakeT = 0.25;
        fx(S, { k: 'miss', pid: p.id });
      }
    } else if (a === 'tame') {
      if (!Sim.canTame(S, p)) return;
      S.cat.owner = p.id; p.churu = false;
      fx(S, { k: 'tamed', pid: p.id, name: p.name, x: S.cat.x, y: S.cat.y });
    } else if (a === 'throw') {
      throwItem(S, p, v);
    } else if (a === 'shield') {
      if (p.shield) return; // 이미 두르고 있으면 아무 일 없음
      if (p.gauge < KN.shieldCost) { toast(S, p, `뜨개 게이지가 ${KN.shieldCost} 이상 있어야 목도리 보호막을 두를 수 있어요 — WASD로 먼저 뜨세요`); return; }
      p.gauge -= KN.shieldCost; p.shield = true;
      fx(S, { k: 'shieldOn', pid: p.id, x: p.x, y: p.y });
    }
  };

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
    if (p.gauge < KN.throwCost) { toast(S, p, `뜨개 게이지가 ${KN.throwCost} 이상 있어야 던질 수 있어요 — WASD로 먼저 뜨세요`); return; }
    if (S.phase !== 'fight') { toast(S, p, '준비 시간에는 던질 수 없어요'); return; }
    if (p.throwCd > 0 || p.stunT > 0) return;
    let tx, ty, tgt = null;
    if (aim && typeof aim.x === 'number') tgt = aimTarget(S, p, aim);
    else tgt = S.players[p.target] && S.players[p.target].alive ? S.players[p.target] : null;
    if (tgt) { tx = tgt.x; ty = tgt.y; p.target = tgt.id; }
    else if (aim && typeof aim.x === 'number') { tx = aim.x; ty = aim.y; }
    else { tx = p.x + Math.cos(p.ang); ty = p.y + Math.sin(p.ang); }
    let dx = tx - p.x, dy = ty - p.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    p.gauge -= KN.throwCost;
    const sp = KN.throwSpeed, dmg = Math.round(KN.throwDmg * (1 + 0.05 * Math.min(5, p.combo)));
    S.proj.push({ id: S.nid++, owner: p.id, type: 0, x: p.x + dx * 14, y: p.y - 10 + dy * 14, vx: dx * sp, vy: dy * sp, dmg, life: 2.6 });
    p.throwCd = KN.throwCd;
    p.ang = Math.atan2(dy, dx);
    fx(S, { k: 'throw', pid: p.id, x: p.x, y: p.y });
  }

  // 왼쪽 클릭을 누르고 있으면: 커서 쪽으로 걸으며 주변의 아직 내 것이 아닌 땅에 뜨개 게이지를 써서 깜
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
    if (p.gauge < 1) return false;
    const cand = Sim.layCandidates(S, p);
    if (!cand.length) return false;
    const k = cand[0], key = keyOf(S, p);
    const cost = S.owner[k] >= 0 ? 2 : 1; // 남의 땅은 2칸 몫
    if (p.gauge < cost) return false;
    setTile(S, k, key);
    p.gauge -= cost;
    fx(S, { k: 'lay', pid: p.id });
    if (p.gauge < 1) { fx(S, { k: 'place', pid: p.id }); recount(S); }
    return true;
  }

  // ---------- 피해 ----------
  function damage(S, v, dmg, by) {
    if (S.phase !== 'fight' || !v.alive || v.invT > 0) return false;
    if (v.shield) { // 목도리 보호막이 피해 1회를 막고 풀림
      v.shield = false;
      fx(S, { k: 'shieldBreak', pid: v.id, x: v.x, y: v.y });
      return false;
    }
    v.hp -= dmg;
    if (dmg >= 1) {
      v.combo = 0;
      if (v.knit && v.knit.started) v.knit.idx = Math.floor(v.knit.idx * (1 - R.hitKnitLoss));
      fx(S, { k: 'dmg', pid: v.id, x: v.x, y: v.y, n: Math.round(dmg) });
    }
    if (v.hp <= 0) ko(S, v, by);
    return true;
  }
  function ko(S, v, by) {
    v.hp = 0; v.alive = false; v.knit = null; v.deathT = S.t; v.shield = false;
    addPick(S, { kind: 'yarn', amt: v.yarn + R.koBonusYarn, big: true }, v.x, v.y);
    if (v.churu) addPick(S, { kind: 'churu' }, v.x + 16, v.y + 12);
    if (S.cat && S.cat.owner === v.id) S.cat.owner = -1; // 주인이 쓰러지면 다시 길고양이
    v.yarn = 0; v.gauge = 0; v.churu = false;
    const killer = S.players[by];
    if (killer && killer.id !== v.id) killer.kills++;
    v.finalTiles = S.tileCount[keyOf(S, v)] || 0;
    v.finalScore = v.kills * R.scoreKill + (S.mode === 'team' ? 0 : v.finalTiles);
    S.feed.push({ k: killer && killer.id !== v.id ? killer.name : '풀린 실', kc: killer ? killer.color : '#a08060', v: v.name, vc: v.color, t: S.t });
    if (S.feed.length > 6) S.feed.shift();
    fx(S, { k: 'ko', pid: v.id, by, x: v.x, y: v.y });
  }
  function hit(S, pr, v) {
    if (damage(S, v, pr.dmg, pr.owner) && v.knit && v.knit.started) v.knit.idx = Math.max(0, v.knit.idx - 1);
    fx(S, { k: 'hit', x: pr.x, y: pr.y, type: pr.type });
  }

  // ---------- 진행 ----------
  Sim.step = function (S, dt) {
    if (S.phase === 'end') return;
    S.t += dt;
    if (S.phase === 'prep') {
      S.prepLeft -= dt;
      if (S.prepLeft <= 0) { S.phase = 'fight'; fx(S, { k: 'fight' }); }
    } else {
      S.fightT += dt;
      if (S.mode !== 'br') {
        S.timeLeft -= dt;
        if (S.timeLeft <= 0) { Sim.end(S, '제한 시간 종료'); return; }
      }
      // 츄르: 30초마다 최대 4번 (실뭉치와 같은 방식으로 놓임)
      if (S.churuN < CAT.churuMax && S.fightT >= (S.churuN + 1) * CAT.churuEvery) {
        S.churuN++;
        spawnPick(S, { kind: 'churu' });
        fx(S, { k: 'churuSpawn' });
      }
      if (!S.catDone && S.fightT >= CAT.appearAt) { S.catDone = true; spawnCat(S); }
    }
    if (S.cat) stepCat(S, dt);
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
    if (p.throwCd > 0) p.throwCd -= dt;
    p.invT -= dt; p.slowT -= dt; p.stunT -= dt; p.shakeT -= dt;
    if (!p.alive) return;
    if (!p.connected) { p.dcT -= dt; if (p.dcT <= 0) { ko(S, p, -1); return; } }

    if (!p.knit && p.gauge < KN.gaugeMax && p.yarn >= 1) prepareKnit(S, p);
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
    vx += p.kbx; vy += p.kby;
    const decay = Math.exp(-9 * dt); p.kbx *= decay; p.kby *= decay;
    const r = R.radius;
    if (!blocked(S, p.x + vx * dt, p.y, r)) p.x += vx * dt;
    if (!blocked(S, p.x, p.y + vy * dt, r)) p.y += vy * dt;

    // 깔기
    p.laying = !!inp.lay && p.gauge >= 1;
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
          if (owner && !enemy(S, owner, v)) continue;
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
        } else if (pk.kind === 'churu' && !p.churu) {
          p.churu = true; S.picks.splice(i, 1);
          fx(S, { k: 'pickChuru', pid: p.id, x: pk.x, y: pk.y });
        }
      }
    }
  }

  // ---------- 고양이 ----------
  function spawnCat(S) {
    const C = S.cols, spots = [];
    for (let y = 0; y < S.rows; y++) for (let x = 0; x < C; x++) {
      if (S.tiles[y * C + x] !== BS.T_FURN || !BS.isBasket(x, y)) continue;
      for (const d of BS.DIRS) {
        const nx = x + d[0], ny = y + d[1];
        if (inb(S, nx, ny) && S.tiles[ny * C + nx] === BS.T_FLOOR && !Sim.isVoid(S, nx, ny)) { spots.push([nx, ny, x, y]); break; }
      }
    }
    let s = spots.length ? spots[ri(0, spots.length - 1)] : null;
    if (!s) { // 실바구니가 없으면 아무 빈 바닥
      for (let n = 0; n < 50 && !s; n++) { const tx = ri(0, C - 1), ty = ri(0, S.rows - 1); if (S.tiles[ty * C + tx] === BS.T_FLOOR) s = [tx, ty, tx, ty]; }
    }
    if (!s) return;
    S.cat = { x: (s[0] + 0.5) * T, y: (s[1] + 0.5) * T, owner: -1, flip: false, moving: false, path: [], wait: 0.6 };
    fx(S, { k: 'catAppear', x: S.cat.x, y: S.cat.y, bx: s[2], by: s[3] });
  }
  function stepCat(S, dt) {
    const c = S.cat;
    if (!c.path.length) {
      c.moving = false;
      c.wait -= dt;
      if (c.wait > 0) return;
      // 무작위로 멀리 있는 칸을 골라 걸어감
      const cx = Math.floor(c.x / T), cy = Math.floor(c.y / T), gx = cx + ri(-10, 10), gy = cy + ri(-10, 10);
      c.path = bfs(S, cx, cy, (x, y) => Math.abs(x - gx) + Math.abs(y - gy) <= 1 && !Sim.isVoid(S, x, y)) || [];
      c.wait = rand() < 0.3 ? 0.4 + rand() * 1.2 : 0;
      if (!c.path.length) { c.wait = 0.3; return; }
    }
    const [tx, ty] = c.path[0];
    const dx = (tx + 0.5) * T - c.x, dy = (ty + 0.5) * T - c.y, d = Math.hypot(dx, dy), st = CAT.speed * dt;
    if (d <= st) { c.x = (tx + 0.5) * T; c.y = (ty + 0.5) * T; c.path.shift(); }
    else { c.x += dx / d * st; c.y += dy / d * st; }
    c.moving = true;
    if (Math.abs(dx) > 1) c.flip = dx < 0;
    // 지나간 칸은 기본 상태로 (흔들의자 주변 · 내 고양이면 주인 땅은 예외)
    const k = tileOf(S, c), o = S.owner[k];
    if (o < 0 || S.safe[k]) return;
    const owner = S.players[c.owner];
    if (owner && o === keyOf(S, owner)) return;
    setTile(S, k, -1);
  }
  Sim.catNear = function (S, p) {
    const c = S.cat;
    if (!c) return false;
    return Math.abs(Math.floor(c.x / T) - Math.floor(p.x / T)) <= CAT.tameRange && Math.abs(Math.floor(c.y / T) - Math.floor(p.y / T)) <= CAT.tameRange;
  };
  Sim.canTame = (S, p) => !!(p && p.alive && p.churu && S.cat && S.cat.owner < 0 && S.phase !== 'end' && Sim.catNear(S, p));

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
      t: S.t, phase: S.phase, prepLeft: S.prepLeft, timeLeft: S.timeLeft, zone: S.zone, zoneT: S.zoneT, fightT: S.fightT,
      cat: S.cat ? { x: S.cat.x, y: S.cat.y, owner: S.cat.owner, flip: S.cat.flip, moving: S.cat.moving } : null,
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
      const set = new Set(S.picks.filter(pk => pk.kind === 'yarn').map(pk => Math.floor(pk.y / T) * S.cols + Math.floor(pk.x / T)));
      if (set.size) { const path = bfs(S, ptx, pty, (x, y, k) => set.has(k)); if (path) return path; }
    }
    if (foe && S.phase === 'fight' && p.gauge >= KN.throwCost && rand() < L.aggro) {
      const fx0 = Math.floor(foe.x / T), fy0 = Math.floor(foe.y / T);
      return bfs(S, ptx, pty, (x, y) => Math.abs(x - fx0) + Math.abs(y - fy0) <= 3);
    }
    const gx = ptx + ri(-8, 8), gy = pty + ri(-8, 8);
    return bfs(S, ptx, pty, (x, y) => Math.abs(x - gx) + Math.abs(y - gy) <= 1);
  }

  function aiStep(S, p, dt) {
    const a = p.ai, L = BS.AI_LEVELS[a.lv];
    // 1순위: 간택할 수 있으면 다른 행동보다 먼저, 즉시 간택
    if (Sim.canTame(S, p)) Sim.action(S, p.id, 'tame');
    // 뜨개: 게이지에 여유가 있고 실이 넉넉하면 코뜨기 키를 누름
    a.wantKnit = p.gauge < KN.gaugeMax && p.yarn >= 3;
    if (p.knit && (p.knit.started || a.wantKnit)) {
      a.keyT -= dt;
      if (a.keyT <= 0) {
        a.keyT = (1 / L.kps) * (0.7 + rand() * 0.6);
        const c = p.knit.seq[p.knit.idx];
        Sim.action(S, p.id, 'arrow', rand() < L.miss ? (c + 1 + ri(0, 2)) % 4 : c);
      }
    }
    // 날아오는 작업물을 보면 목도리 보호막
    if (L.shield > 0 && !p.shield && p.gauge >= KN.shieldCost) {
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
        if (rand() < L.shield) Sim.action(S, p.id, 'shield');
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
      if (!acted && S.phase === 'fight' && p.gauge >= KN.throwCost && p.throwCd <= 0 && foe && fd < 9 * T && rand() < L.aggro && los(S, p, foe)) {
        p.target = foe.id; throwItem(S, p, null); acted = true;
      }
      // 던질 몫(게이지 throwCost)은 남겨두고 나머지로 땅을 깜
      if (!acted && p.gauge > KN.throwCost && a.layT <= 0 && (fd > 6 * T || S.phase === 'prep') && rand() < (S.mode === 'br' ? 0.2 : 0.5)) {
        a.layT = 1.5 + rand() * 2; a.repath = 0;
      }
    }

    const laying = a.layT > 0 && p.gauge >= 1;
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
