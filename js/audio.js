// 아주 작은 효과음 신디사이저 (파일 없이 WebAudio로 생성)
(function () {
  let ac = null, master = null, muted = false;
  function ensure() {
    if (ac) return ac;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.25; master.connect(ac.destination);
    } catch (e) { ac = null; }
    return ac;
  }
  function tone(freq, dur, type = 'square', vol = 0.5, slide = 0) {
    if (muted || !ensure()) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  BS.Sfx = {
    unlock() { ensure(); if (ac && ac.state === 'suspended') ac.resume(); },
    toggle() { muted = !muted; return muted; },
    stitch() { tone(880 + Math.random() * 120, 0.05, 'triangle', 0.35); },
    miss() { tone(160, 0.14, 'sawtooth', 0.35, -60); },
    done() { tone(660, 0.08, 'triangle', 0.4); setTimeout(() => tone(990, 0.12, 'triangle', 0.4), 70); },
    throw() { tone(420, 0.12, 'triangle', 0.3, 300); },
    hit() { tone(220, 0.1, 'square', 0.35, -120); },
    ko() { tone(330, 0.35, 'sawtooth', 0.35, -260); },
    pick() { tone(1200, 0.05, 'sine', 0.3); },
    place() { tone(520, 0.08, 'triangle', 0.35, 120); },
    fight() { tone(523, 0.1, 'square', 0.3); setTimeout(() => tone(784, 0.18, 'square', 0.3), 110); },
    dodge() { tone(300, 0.08, 'sine', 0.3, 400); },
  };
})();
