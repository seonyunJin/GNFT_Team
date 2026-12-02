// 화면 흐름 · 입력(마우스 이동 · 왼쪽 클릭 깔기 · 오른쪽 클릭 던지기) · 게임 루프
(function () {
  const R = BS.RULES, Sim = BS.Sim, Net = BS.Net;
  const $ = id => document.getElementById(id);
  const G = {
    role: 'none', S: null, me: -1, spec: 0, keys: {}, inp: { ax: 0, ay: 0, lay: 0 }, mouse: null, layHeld: false,
    acc: 0, last: 0, lastSnap: 0, pendingFx: [], endAt: 0, resultShown: false, endSent: false,
    cfg: null, lobby: null, cidToPid: {}, name: '', color: '',
  };
  BS.G = G; // 디버깅용
  BS.Render.init($('cv'));

  // ---------- 설정 저장 ----------
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('baneulsil') || '{}'); } catch (e) { prefs = {}; }
  G.name = prefs.name || '뜨개' + Math.floor(10 + Math.random() * 90);
  G.color = prefs.color && BS.COLORS.some(c => c.hex === prefs.color) ? prefs.color : BS.COLORS[Math.floor(Math.random() * BS.COLORS.length)].hex;
  function savePrefs() {
    G.name = ($('nick').value.trim() || G.name).slice(0, 8);
    try { localStorage.setItem('baneulsil', JSON.stringify({ name: G.name, color: G.color })); } catch (e) { /* 무시 */ }
  }

  // ---------- 화면 ----------
  function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === id)); }
  function anyScreen() { return !!document.querySelector('.screen.show'); }
  function menuMsg(m) { $('menuMsg').textContent = m || ''; }

  $('nick').value = G.name;
  const sw = $('colors');
  function setSkinName() { const c = BS.COLORS.find(x => x.hex === G.color); $('skinName').textContent = `${c ? c.name : ''} 할머니`; }
  // 털실 고르기: 털실 뭉치 도트 버튼 8색 (assets/yarn/yarn_<색 id>.png)
  // 버튼 순서: 빨강 → 주황 → 노랑 → 연두 → 민트 → 파랑 → 보라 → 핑크 (색 목록 자체는 그대로)
  const YARN_ORDER = ['red', 'orange', 'lemon', 'lime', 'mint', 'sky', 'violet', 'pink'];
  BS.COLORS.slice().sort((a, b) => YARN_ORDER.indexOf(a.id) - YARN_ORDER.indexOf(b.id)).forEach(c => {
    const b = document.createElement('button');
    b.className = 'yarn' + (c.hex === G.color ? ' on' : '');
    b.title = c.name + ' 털실'; b.setAttribute('aria-label', c.name + ' 털실');
    const im = document.createElement('img');
    im.src = `assets/yarn/yarn_${c.id}.png`; im.alt = ''; im.draggable = false;
    b.appendChild(im);
    b.onclick = () => { G.color = c.hex; sw.querySelectorAll('.yarn').forEach(x => x.classList.toggle('on', x === b)); setSkinName(); savePrefs(); BS.Sfx.unlock(); BS.Sfx.pick(); };
    sw.appendChild(b);
  });
  setSkinName();
  // 타이틀 배경: 하늘 + 들판 (창 크기가 바뀌면 다시 그림)
  const bgCv = $('titleBg');
  const paintBg = () => { if ($('menu').classList.contains('show')) BS.Title.drawBg(bgCv); };
  window.addEventListener('resize', paintBg);
  paintBg();
  for (const sel of [$('sMode'), $('lMode')]) for (const k in BS.MODES) { const o = document.createElement('option'); o.value = k; o.textContent = BS.MODES[k]; sel.appendChild(o); }
  document.querySelectorAll('.back[data-to]').forEach(b => b.onclick = () => show(b.dataset.to));
  const qs = new URLSearchParams(location.search).get('room');
  if (qs && /^\d{4}$/.test(qs)) { $('joinCode').value = qs; menuMsg('초대받은 방이에요. 실 색을 고르고 입장을 누르세요.'); }

  // 타이틀의 들판 위 흔들의자 할머니 (액자 없음, 러그 대신 풀밭 그림자)
  const skinCv = $('skinCv');
  let lastSkin = '';
  function drawSkin(ts) {
    const f = Math.floor(ts / 420) % 2, key = G.color + f;
    if (key === lastSkin) return;
    lastSkin = key;
    BS.Title.drawGrandma(skinCv, G.color, f);
  }

  function aiPlayers(n, lv, used) {
    const free = BS.COLORS.map(c => c.hex).filter(h => !used.includes(h));
    const out = [];
    for (let i = 0; i < n; i++) out.push({ name: BS.AI_NAMES[i % BS.AI_NAMES.length], color: free[i % free.length] || BS.COLORS[i].hex, ai: lv });
    return out;
  }

  // ---------- 혼자 하기 ----------
  $('btnSingle').onclick = () => { savePrefs(); BS.Sfx.unlock(); show('single'); };
  $('btnSingleStart').onclick = () => { G.cfg = { mode: $('sMode').value, ai: +$('sAi').value, lv: $('sLv').value }; startSingle(); };
  function startSingle() {
    const players = [{ name: G.name, color: G.color }].concat(aiPlayers(G.cfg.ai, G.cfg.lv, [G.color]));
    G.S = Sim.create({ mode: G.cfg.mode, players, prep: R.prepSingle });
    G.role = 'single'; G.me = 0;
    enterGame();
  }
  function enterGame() {
    BS.Render.reset();
    show(null);
    G.resultShown = false; G.endAt = 0; G.endSent = false; G.spec = 0; G.acc = 0;
    G.keys = {}; G.inp = { ax: 0, ay: 0, lay: 0 }; G.layHeld = false;
    $('btnEnd').style.display = G.role === 'client' ? 'none' : 'block';
  }

  // ---------- 방 만들기 (방장) ----------
  $('btnHost').onclick = () => {
    savePrefs(); BS.Sfx.unlock();
    if (!Net.available()) { menuMsg('멀티플레이 모듈을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); return; }
    menuMsg('방 만드는 중…');
    Net.host().then(code => {
      menuMsg('');
      G.role = 'host';
      G.lobby = { players: [{ cid: 'host', name: G.name, color: G.color }], mode: 'territory', ai: 1, lv: 'normal', code };
      $('lMode').value = 'territory'; $('lAi').value = '1'; $('lLv').value = 'normal';
      showLobby(); broadcastLobby();
    }).catch(m => menuMsg(String(m)));
  };
  for (const id of ['lMode', 'lAi', 'lLv']) $(id).onchange = () => {
    if (G.role !== 'host') return;
    G.lobby.mode = $('lMode').value; G.lobby.ai = +$('lAi').value; G.lobby.lv = $('lLv').value;
    broadcastLobby();
  };
  function lobbyView() {
    const L = G.lobby;
    return { t: 'lobby', code: L.code, mode: L.mode, ai: L.ai, lv: L.lv, players: L.players.map(p => ({ name: p.name, color: p.color, host: p.cid === 'host' })) };
  }
  function broadcastLobby() { const v = lobbyView(); Net.broadcast(v); renderLobby(v); }
  function showLobby() {
    show('lobby');
    const host = G.role === 'host';
    $('hostCtl').style.display = host ? 'block' : 'none';
    $('lobbyWait').style.display = host ? 'none' : 'block';
  }
  function renderLobby(v) {
    $('roomCode').textContent = v.code;
    const base = location.protocol.startsWith('http') ? location.href.split('?')[0] : '(웹에 올리면 링크가 생겨요) ';
    $('inviteLink').value = base + '?room=' + v.code;
    $('lobbyList').innerHTML = '';
    v.players.forEach(p => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="dot"></span><span></span><span class="tag"></span>';
      li.children[0].style.background = p.color; li.children[1].textContent = p.name; li.children[2].textContent = p.host ? '방장' : '';
      $('lobbyList').appendChild(li);
    });
    if (v.ai) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="dot" style="background:#c9a77f"></span><span>AI ${v.ai}명 (${BS.AI_LEVELS[v.lv].label})</span><span class="tag">빈자리</span>`;
      $('lobbyList').appendChild(li);
    }
    if (G.role === 'client') $('lobbyWait').textContent = `${BS.MODES[v.mode]} · 방장이 시작하길 기다리는 중…`;
  }
  $('btnCopy').onclick = () => {
    const el = $('inviteLink'); el.select();
    try { navigator.clipboard.writeText(el.value); } catch (e) { document.execCommand('copy'); }
    $('btnCopy').textContent = '복사됨!'; setTimeout(() => { $('btnCopy').textContent = '초대 링크 복사'; }, 1200);
  };
  $('btnStart').onclick = hostStart;

  function hostStart() {
    const L = G.lobby, humans = L.players.slice(0, 8);
    let ai = L.ai;
    if (humans.length === 1 && ai === 0) ai = 1;
    ai = Math.min(ai, 5, 8 - humans.length);
    const players = humans.map(h => ({ name: h.name, color: h.color })).concat(aiPlayers(ai, L.lv, humans.map(h => h.color)));
    G.S = Sim.create({ mode: L.mode, players, prep: R.prepMulti });
    G.cidToPid = {};
    humans.forEach((h, i) => { G.cidToPid[h.cid] = i; });
    G.me = 0;
    enterGame();
    const init = Sim.staticInit(G.S), snap = Sim.snapshot(G.S);
    for (const cid in Net.conns) Net.sendTo(cid, { t: 'start', you: G.cidToPid[cid] != null ? G.cidToPid[cid] : -1, init, snap });
    G.pendingFx = [];
  }

  function hostMsg(cid, d) {
    const L = G.lobby;
    if (d.t === 'hello') {
      const name = String(d.name || '손님').slice(0, 8);
      let color = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ffffff';
      const used = L.players.map(p => p.color);
      if (used.includes(color)) color = BS.COLORS.map(c => c.hex).find(h => !used.includes(h)) || color;
      if (L.players.length >= 8) { Net.sendTo(cid, { t: 'full' }); return; }
      L.players.push({ cid, name, color });
      broadcastLobby();
      if (G.S && G.S.phase !== 'end') Net.sendTo(cid, { t: 'start', you: -1, init: Sim.staticInit(G.S), snap: Sim.snapshot(G.S) });
      return;
    }
    if (!G.S) return;
    const pid = G.cidToPid[cid];
    if (pid == null) return;
    if (d.t === 'i' && d.i) {
      const ax = +d.i.ax || 0, ay = +d.i.ay || 0, l = Math.hypot(ax, ay);
      Sim.setInput(G.S, pid, { ax: l > 1 ? ax / l : ax, ay: l > 1 ? ay / l : ay, lay: d.i.lay ? 1 : 0 });
    } else if (d.t === 'a' && typeof d.a === 'string') {
      let v = d.v;
      if (d.a === 'throw') v = v && isFinite(v.x) && isFinite(v.y) ? { x: +v.x, y: +v.y } : null;
      Sim.action(G.S, pid, d.a, v);
    }
  }

  // ---------- 입장 (참가자) ----------
  $('btnJoin').onclick = () => {
    savePrefs(); BS.Sfx.unlock();
    const code = $('joinCode').value.trim();
    if (!/^\d{4}$/.test(code)) { menuMsg('방 코드는 숫자 4자리예요.'); return; }
    if (!Net.available()) { menuMsg('멀티플레이 모듈을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); return; }
    menuMsg('입장하는 중…');
    Net.join(code, { name: G.name, color: G.color }).then(() => {
      menuMsg(''); G.role = 'client'; showLobby(); $('roomCode').textContent = code;
    }).catch(m => menuMsg(String(m)));
  };
  function clientMsg(d) {
    if (d.t === 'lobby') { renderLobby(d); if (!G.S || G.resultShown) showLobby(); }
    else if (d.t === 'full') { leave(); menuMsg('방이 가득 찼어요 (최대 8명).'); }
    else if (d.t === 'start') {
      const S = Object.assign({}, d.init, { owner: d.init.owner.slice(), fx: [], dirty: new Set(), proj: [], picks: [], feed: [], tileCount: {} });
      Object.assign(S, d.snap);
      G.S = S; G.me = d.you;
      enterGame();
    } else if (d.t === 's' && G.S) {
      Object.assign(G.S, d.s);
      for (const [k, o] of d.td) G.S.owner[k] = o;
      handleFx(d.fx || []);
    } else if (d.t === 'toLobby') { G.S = null; G.resultShown = false; showLobby(); }
  }

  Net.on.msg = (from, d) => { if (!d || typeof d !== 'object') return; if (G.role === 'host') hostMsg(from, d); else if (G.role === 'client') clientMsg(d); };
  Net.on.leave = cid => {
    if (G.role !== 'host') return;
    G.lobby.players = G.lobby.players.filter(p => p.cid !== cid);
    if (G.S && G.cidToPid[cid] != null) Sim.disconnect(G.S, G.cidToPid[cid]);
    broadcastLobby();
  };
  Net.on.hostGone = () => { if (G.role === 'client') { leave(); menuMsg('방장이 방을 닫았어요.'); } };
  Net.on.error = m => { if (G.role === 'none') menuMsg(m); };

  function leave() {
    Net.close(); G.S = null; G.role = 'none'; G.me = -1;
    $('btnEnd').style.display = 'none';
    show('menu');
    paintBg();
  }
  $('btnLeave').onclick = leave;
  $('btnToMenu').onclick = leave;
  $('btnEnd').onclick = () => {
    if (!G.S || G.S.phase === 'end') return;
    if (G.role === 'host' && !confirm('모두의 게임을 끝낼까요?')) return;
    Sim.end(G.S, G.role === 'host' ? '방장이 게임을 끝냈어요' : '게임을 끝냈어요');
  };
  $('btnAgain').onclick = () => { if (G.role === 'single') startSingle(); else if (G.role === 'host') hostStart(); };
  $('btnToLobby').onclick = () => { if (G.role !== 'host') return; G.S = null; Net.broadcast({ t: 'toLobby' }); showLobby(); broadcastLobby(); };

  // ---------- 입력 ----------
  // 코뜨기 키 (BS.ARROWS 순서: 0 W, 1 D, 2 S, 3 A). 이동은 마우스로만
  const KNITK = { KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3 };
  const SPEC = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
  function act(a, v) {
    if (!G.S) return;
    if (G.role === 'client') Net.send({ t: 'a', a, v }); else Sim.action(G.S, G.me, a, v);
  }
  function aimWorld() {
    if (!G.mouse) return null;
    return BS.Render.toWorld(G.mouse.x, G.mouse.y);
  }
  function aimAngle() {
    const sp = G.S && BS.Render.screenOf(G.me);
    if (!G.mouse || !sp) return null;
    return Math.atan2(G.mouse.y - (sp.y - 10), G.mouse.x - sp.x);
  }
  function updateInput() {
    if (!G.S) return;
    const me = G.S.players[G.me];
    let ax = 0, ay = 0;
    if (G.mouse && me && me.alive && !anyScreen()) {
      const sp = BS.Render.screenOf(G.me);
      if (sp) {
        const dx = G.mouse.x - sp.x, dy = G.mouse.y - (sp.y - 10), d = Math.hypot(dx, dy);
        if (d > 26 && G.mouse.y < window.innerHeight - 112) { ax = dx / d; ay = dy / d; }
      }
    }
    if (ax || ay) { // 32방향으로 맞춰 네트워크 전송량 줄이기
      const a = Math.round(Math.atan2(ay, ax) / (Math.PI / 16)) * (Math.PI / 16);
      ax = Math.round(Math.cos(a) * 1000) / 1000; ay = Math.round(Math.sin(a) * 1000) / 1000;
    }
    const lay = G.layHeld ? 1 : 0;
    if (ax === G.inp.ax && ay === G.inp.ay && lay === G.inp.lay) return;
    G.inp = { ax, ay, lay };
    if (G.role === 'client') Net.send({ t: 'i', i: G.inp }); else Sim.setInput(G.S, G.me, G.inp);
  }

  const cvEl = $('cv');
  cvEl.addEventListener('mousemove', e => { G.mouse = { x: e.clientX, y: e.clientY }; });
  cvEl.addEventListener('mouseleave', () => { G.mouse = null; });
  cvEl.addEventListener('contextmenu', e => e.preventDefault());
  cvEl.addEventListener('mousedown', e => {
    BS.Sfx.unlock();
    G.mouse = { x: e.clientX, y: e.clientY };
    if (!G.S || anyScreen()) return;
    if (e.button === 0) G.layHeld = true;
    else if (e.button === 2) act('throw', aimWorld());
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) G.layHeld = false; });

  window.addEventListener('keydown', e => {
    BS.Sfx.unlock();
    if (!G.S || anyScreen()) return;
    const c = e.code;
    const me = G.S.players[G.me], alive = !!(me && me.alive);
    if (c in KNITK) {
      e.preventDefault(); if (e.repeat) return;
      if (alive) act('arrow', KNITK[c]);
      else if (c === 'KeyA' || c === 'KeyD') G.spec += c === 'KeyA' ? -1 : 1;
      return;
    }
    if (c in SPEC) { e.preventDefault(); if (!e.repeat && !alive) G.spec += SPEC[c]; return; }
    if (c === 'KeyE') { e.preventDefault(); if (!e.repeat && alive && Sim.canTame(G.S, me)) act('tame'); return; }
    if (c === 'Space') { e.preventDefault(); if (!e.repeat) act('throw', aimWorld()); return; }
    if (c === 'ShiftLeft' || c === 'ShiftRight') { if (!e.repeat) act('shield'); return; }
    if (c === 'Tab') { e.preventDefault(); return; }
    if (c === 'KeyM') { BS.Sfx.toggle(); return; }
  });
  window.addEventListener('blur', () => { G.keys = {}; G.layHeld = false; G.mouse = null; });

  // ---------- 효과음 ----------
  let layClick = 0;
  function handleFx(list) {
    if (!list.length) return;
    BS.Render.addFx(list, G.me);
    for (const f of list) {
      const mine = f.pid === G.me;
      if (f.k === 'stitch' && mine) BS.Sfx.stitch();
      else if (f.k === 'miss' && mine) BS.Sfx.miss();
      else if (f.k === 'knitDone' && mine) BS.Sfx.done();
      else if ((f.k === 'pick' || f.k === 'pickChuru') && mine) BS.Sfx.pick();
      else if (f.k === 'tamed') BS.Sfx.done();
      else if (f.k === 'catAppear') BS.Sfx.fight();
      else if (f.k === 'lay' && mine) { if (++layClick % 3 === 0) BS.Sfx.place(); }
      else if (f.k === 'shieldOn' && mine) BS.Sfx.dodge();
      else if (f.k === 'shieldBreak') BS.Sfx.miss();
      else if (f.k === 'throw' && mine) BS.Sfx.throw();
      else if (f.k === 'hit') BS.Sfx.hit();
      else if (f.k === 'ko') BS.Sfx.ko();
      else if (f.k === 'fight') BS.Sfx.fight();
    }
  }

  // ---------- 결과 ----------
  function showResult() {
    const S = G.S, res = S.results, rows = res.rows;
    G.resultShown = true; G.layHeld = false;
    const myRank = rows.findIndex(r => r.id === G.me) + 1;
    let title = myRank ? `${myRank}위` : '게임 종료';
    if (myRank === 1 && S.mode !== 'team') title = '우승!';
    if (res.teams && S.players[G.me]) title = res.teams[0].team === S.players[G.me].team ? '우리 팀 승리!' : '아쉬운 패배';
    $('resTitle').textContent = title;
    $('resReason').textContent = `${BS.MODES[S.mode]} · ${res.reason}`;
    $('resTeams').innerHTML = '';
    if (res.teams) {
      const box = document.createElement('div'); box.className = 'teams';
      res.teams.forEach((t, i) => { const d = document.createElement('div'); d.style.background = t.color; d.textContent = `${i + 1}위 팀 · ${t.score}점 (땅 ${t.tiles})`; box.appendChild(d); });
      $('resTeams').appendChild(box);
    }
    const tb = $('resTable');
    tb.innerHTML = '<tr><th>순위</th><th>닉네임</th><th>킬</th><th>땅</th><th>상태</th><th>점수</th></tr>';
    rows.forEach((r, i) => {
      const tr = document.createElement('tr'); if (r.id === G.me) tr.className = 'me';
      [i + 1, r.name, r.kills, r.tiles, r.alive ? '생존' : 'KO', S.mode === 'br' ? '-' : r.score].forEach((c, j) => {
        const td = document.createElement('td');
        if (j === 1) { const dot = document.createElement('span'); dot.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;border:2px solid #6b3f1f;background:${r.color}`; td.appendChild(dot); }
        td.appendChild(document.createTextNode(String(c))); tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    $('btnAgain').style.display = G.role === 'client' ? 'none' : 'inline-block';
    $('btnToLobby').style.display = G.role === 'host' ? 'inline-block' : 'none';
    $('resWait').textContent = G.role === 'client' ? '방장이 다음 판을 시작하길 기다리는 중…' : '';
    $('btnEnd').style.display = 'none';
    show('result');
  }

  // ---------- 루프 ----------
  function hostBroadcast(now) {
    const S = G.S, td = [];
    S.dirty.forEach(k => td.push([k, S.owner[k]]));
    S.dirty.clear();
    G.lastSnap = now;
    if (S.phase === 'end' && G.endSent) { G.pendingFx = []; return; }
    Net.broadcast({ t: 's', s: Sim.snapshot(S), td, fx: G.pendingFx });
    G.pendingFx = [];
    if (S.phase === 'end') G.endSent = true;
  }
  // 시뮬레이션은 Worker 타이머로: 방장 탭이 뒤로 가도 멈추지 않음
  let lastTick = performance.now();
  function tick() {
    const now = performance.now(), dt = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;
    const S = G.S;
    if (!S || G.role === 'client') return;
    G.acc += dt;
    let n = 0;
    while (G.acc >= 1 / 60 && n < 15) { Sim.step(S, 1 / 60); G.acc -= 1 / 60; n++; }
    if (n >= 15) G.acc = 0;
    const fx = S.fx.splice(0);
    handleFx(fx);
    if (G.role === 'host') { G.pendingFx.push(...fx); if (now - G.lastSnap >= 50) hostBroadcast(now); }
    else S.dirty.clear();
  }
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},16)'], { type: 'text/javascript' })));
    w.onmessage = tick;
  } catch (e) { setInterval(tick, 16); }

  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (G.last || ts)) / 1000);
    G.last = ts;
    if ($('menu').classList.contains('show')) drawSkin(ts);
    const S = G.S;
    if (S && G.role === 'client') for (const pr of S.proj) { pr.x += pr.vx * dt; pr.y += pr.vy * dt; }
    if (S) updateInput();
    let view = G.me;
    const me = S && S.players[G.me];
    if (S && (!me || !me.alive)) {
      const al = S.players.filter(p => p.alive);
      if (al.length) { G.spec = ((G.spec % al.length) + al.length) % al.length; view = al[G.spec].id; }
    }
    BS.Render.draw(S, { me: G.me, view, aimAng: me && me.alive ? aimAngle() : null, layHeld: G.layHeld }, dt);
    if (S && S.phase === 'end' && S.results && !G.resultShown) {
      if (!G.endAt) G.endAt = ts;
      if (ts - G.endAt > 1500) showResult();
    }
  }
  requestAnimationFrame(frame);
})();
