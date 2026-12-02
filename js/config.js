// 바늘 가는 데 실 간다 — 공용 설정값 (밸런스 숫자는 PRD 기준 시작값)
window.BS = window.BS || {};

BS.TILE = 32;

// 작업물 4종. unlock = 해제에 필요한 경험치(성공한 코 수)
BS.ITEMS = [
  { id: 'doll',    name: '인형',   min: 3,  max: 5,  speed: 520, cd: 1.5, unlock: 0,   w: 2, h: 2 },
  { id: 'scarf',   name: '목도리', min: 5,  max: 8,  speed: 420, cd: 1.0, unlock: 25,  w: 6, h: 1 },
  { id: 'blanket', name: '담요',   min: 7,  max: 10, speed: 400, cd: 0.8, unlock: 60,  w: 4, h: 4 },
  { id: 'bag',     name: '가방',   min: 10, max: 13, speed: 300, cd: 0.5, unlock: 110, w: 3, h: 3 },
];

BS.COLORS = [
  { id: 'pink',   name: '딸기',   hex: '#ff5fa2' },
  { id: 'mint',   name: '민트',   hex: '#33e0b0' },
  { id: 'lemon',  name: '레몬',   hex: '#ffd23f' },
  { id: 'sky',    name: '하늘',   hex: '#4fb3ff' },
  { id: 'violet', name: '라벤더', hex: '#a77bff' },
  { id: 'orange', name: '귤',     hex: '#ff8a3d' },
  { id: 'red',    name: '체리',   hex: '#ff4d5e' },
  { id: 'lime',   name: '라임',   hex: '#9be15d' },
];

BS.RULES = {
  hp: 300,
  radius: 11,
  speed: 150,            // px/s
  knitSlow: 0.6,         // 뜨개 중 이동 속도 배율
  ownLandBoost: 1.1,     // 내 땅 위 이동 속도 배율
  yarnStart: 8,
  yarnMax: 30,
  invMax: 3,
  prepMulti: 30,         // 시작 준비 시간(초) — 던지기 불가
  prepSingle: 15,
  timeLimit: 600,        // 영토전 제한 시간(초)
  dodgeCd: 3, dodgeInv: 0.4, dodgeDur: 0.22, dodgeMul: 2.6,
  yarnSpawnEvery: 10, yarnPickAmt: 3, maxPicks: 44,
  tilesPerStitch: 2,     // 작업물 하나로 깔 수 있는 땅 = 성공한 코 수 × 2칸 (남의 땅은 2칸 몫)
  layEvery: 0.06,        // 깔기: N초마다 한 칸
  ownLandRegen: 3,       // 내 땅 위에서 N초마다 실 +1
  lowYarnRegen: 5,       // 실 3 미만이면 N초마다 +1
  koBonusYarn: 5,
  hitKnitLoss: 0.2,      // 뜨개 중 맞으면 진행도 손실
  zoneEvery: 60,         // 배틀로얄: N초마다 바깥 줄이 풀림
  zoneDps: 5,
  scoreKill: 50, scoreSurvive: 200,
  teamHeal: 60,
};

BS.AI_LEVELS = {
  easy:   { label: '쉬움',   kps: 2.0, miss: 0.15, aggro: 0.25, dodge: 0.0 },
  normal: { label: '보통',   kps: 3.0, miss: 0.08, aggro: 0.6,  dodge: 0.3 },
  hard:   { label: '어려움', kps: 4.5, miss: 0.03, aggro: 0.95, dodge: 0.7 },
};

BS.AI_NAMES = ['코바늘봇', '대바늘봇', '실뭉치봇', '털실봇', '뜨개요정봇', '방울봇', '꽈배기봇'];

BS.MODES = {
  territory: '뜨개 영토전 · 개인',
  team: '뜨개 영토전 · 팀',
  br: '배틀로얄 · 개인',
};

BS.ARROWS = ['↑', '→', '↓', '←'];   // 0 위, 1 오른쪽, 2 아래, 3 왼쪽
BS.DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// 타일 종류
BS.T_FLOOR = 0; BS.T_WALL = 1; BS.T_FURN = 2; BS.T_CHAIR = 3;
