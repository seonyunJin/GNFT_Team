// 타이틀 화면: 하늘색 그라데이션 하늘 + 초록 들판 배경, 들판 위의 흔들의자 할머니
(function () {
  const Tt = BS.Title = {};

  Tt.drawBg = function (c) {
    const W = c.clientWidth || window.innerWidth, H = c.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizon = H * 0.6;

    // 하늘: 위는 진한 하늘색 → 지평선 쪽은 아주 옅은 하늘색
    let gr = g.createLinearGradient(0, 0, 0, horizon);
    gr.addColorStop(0, '#5aa9e6');
    gr.addColorStop(0.55, '#9fd1f2');
    gr.addColorStop(1, '#e4f4fc');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);

    // 도트 구름: 저해상도 캔버스에 그린 뒤 최근접 확대 (로고·할머니와 같은 도트 느낌)
    const PX = 5, lw = Math.ceil(W / PX), lh = Math.ceil(horizon / PX);
    const lc = document.createElement('canvas'); lc.width = lw; lc.height = lh;
    const l = lc.getContext('2d');
    const clouds = [[0.1, 0.16, 1.1], [0.3, 0.06, 0.75], [0.72, 0.2, 1.0], [0.9, 0.08, 1.2], [0.96, 0.42, 0.7], [0.06, 0.46, 0.85], [0.5, 0.5, 0.6], [0.25, 0.32, 0.55]];
    const puff = (cx, cy, w, col, dy) => {
      l.fillStyle = col;
      const parts = [[-0.32, 0.05, 0.2], [-0.12, -0.12, 0.28], [0.1, -0.06, 0.24], [0.3, 0.06, 0.18]];
      for (const [ox, oy, r] of parts) { l.beginPath(); l.arc(cx + ox * w, cy + oy * w + dy, r * w, 0, 7); l.fill(); }
      l.fillRect(cx - 0.45 * w, cy + dy, 0.9 * w, 0.16 * w);
    };
    for (const [x, y, s] of clouds) {
      const cx = x * lw, cy = y * lh, w = lw * 0.1 * s;
      puff(cx, cy, w, '#cfe6f5', 2);   // 아래 그림자
      puff(cx, cy, w, '#ffffff', 0);
    }
    const id = l.getImageData(0, 0, lw, lh), d = id.data;   // 가장자리를 딱 떨어지게 (반투명 픽셀 없애기)
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 120 ? 255 : 0;
    l.putImageData(id, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(lc, 0, 0, lw * PX, lh * PX);

    // 들판: 완만한 지평선, 멀수록 밝고 가까울수록 진한 초록
    const edge = () => {
      g.beginPath();
      g.moveTo(0, horizon + H * 0.02);
      g.bezierCurveTo(W * 0.3, horizon - H * 0.035, W * 0.65, horizon - H * 0.02, W, horizon + H * 0.01);
    };
    gr = g.createLinearGradient(0, horizon - H * 0.04, 0, H);
    gr.addColorStop(0, '#a8da6a');
    gr.addColorStop(0.45, '#8cc955');
    gr.addColorStop(1, '#5f9f38');
    g.fillStyle = gr;
    edge(); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(220,245,180,0.6)'; g.lineWidth = Math.max(2, H * 0.004);
    edge(); g.stroke();
  };

  // 들판 위 흔들의자 할머니 (도트 72x60 → 대상 캔버스 크기로 최근접 확대). 러그 대신 풀밭 그림자
  const low = document.createElement('canvas'); low.width = 72; low.height = 60;
  Tt.drawGrandma = function (target, color, f) {
    const g = low.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 72, 60);
    g.fillStyle = 'rgba(40,90,20,0.28)';
    for (let y = -3; y <= 3; y++) for (let x = -34; x <= 34; x++) if ((x * x) / (34 * 34) + (y * y) / 9 <= 1) g.fillRect(30 + x, 53 + y, 1, 1);
    g.drawImage(BS.Sprites.titleScene(color, f, true), 0, 0);
    const tg = target.getContext('2d');
    tg.imageSmoothingEnabled = false;
    tg.clearRect(0, 0, target.width, target.height);
    tg.drawImage(low, 0, 0, target.width, target.height);
  };
})();
