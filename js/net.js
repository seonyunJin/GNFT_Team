// 멀티플레이: PeerJS(WebRTC)로 방장 브라우저가 서버 역할. 방 코드는 4자리 숫자
(function () {
  const PREFIX = 'baneulsil-v1-';
  const Net = BS.Net = { peer: null, conns: {}, hostConn: null, isHost: false, code: '', on: {} };

  Net.available = () => typeof window.Peer === 'function';

  function emit(name, ...args) { if (Net.on[name]) Net.on[name](...args); }

  Net.host = function () {
    return new Promise((resolve, reject) => {
      let tries = 0;
      const attempt = () => {
        tries++;
        const code = String(1000 + Math.floor(Math.random() * 9000));
        const peer = new Peer(PREFIX + code, { debug: 0 });
        peer.on('open', () => {
          Net.peer = peer; Net.isHost = true; Net.code = code;
          peer.on('connection', conn => {
            conn.on('open', () => { Net.conns[conn.peer] = conn; });
            conn.on('data', d => emit('msg', conn.peer, d));
            conn.on('close', () => { delete Net.conns[conn.peer]; emit('leave', conn.peer); });
            conn.on('error', () => { delete Net.conns[conn.peer]; emit('leave', conn.peer); });
          });
          peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* 무시 */ } });
          resolve(code);
        });
        peer.on('error', e => {
          if (e.type === 'unavailable-id' && tries < 8) { peer.destroy(); attempt(); }
          else if (!Net.peer) reject(errText(e));
          else emit('error', errText(e));
        });
      };
      attempt();
    });
  };

  Net.join = function (code, hello) {
    return new Promise((resolve, reject) => {
      const peer = new Peer({ debug: 0 });
      let done = false;
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        const timer = setTimeout(() => { if (!done) { done = true; reject('방에 연결하지 못했어요. 코드를 확인해 주세요.'); peer.destroy(); } }, 12000);
        conn.on('open', () => {
          clearTimeout(timer); done = true;
          Net.peer = peer; Net.hostConn = conn; Net.isHost = false; Net.code = code;
          conn.send({ t: 'hello', name: hello.name, color: hello.color });
          resolve();
        });
        conn.on('data', d => emit('msg', 'host', d));
        conn.on('close', () => emit('hostGone'));
      });
      peer.on('error', e => {
        if (!done) { done = true; reject(errText(e)); peer.destroy(); }
        else emit('error', errText(e));
      });
    });
  };

  function errText(e) {
    if (e.type === 'peer-unavailable') return '그 코드의 방을 찾을 수 없어요.';
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return '연결 서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.';
    if (e.type === 'browser-incompatible') return '이 브라우저는 멀티플레이를 지원하지 않아요.';
    return '연결 오류: ' + (e.type || e.message || e);
  }

  Net.send = function (obj) { if (Net.hostConn && Net.hostConn.open) Net.hostConn.send(obj); };
  Net.sendTo = function (cid, obj) { const c = Net.conns[cid]; if (c && c.open) c.send(obj); };
  Net.broadcast = function (obj) { for (const id in Net.conns) { const c = Net.conns[id]; if (c.open) c.send(obj); } };
  Net.close = function () {
    try { if (Net.peer) Net.peer.destroy(); } catch (e) { /* 무시 */ }
    Net.peer = null; Net.conns = {}; Net.hostConn = null; Net.isHost = false; Net.code = '';
  };
})();
