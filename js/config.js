// 바늘 가는 데 실 간다 — 공용 설정값 (밸런스 숫자는 PRD 기준 시작값)
window.BS = window.BS || {};

BS.TILE = 32;

// 뜨개 게이지: 코뜨기를 마치면 차오르고, 땅 깔기와 던지기에 씀
BS.KNIT = {
  min: 5, max: 8,          // 한 번에 뜨는 코 수
  gaugeMax: 60,            // 게이지 최대치
  gaugePerStitch: 2,       // 성공한 코 하나당 게이지 (미완성은 절반)
  throwCost: 10,           // 던지기 한 번에 드는 게이지
  throwDmg: 30,            // 던지기 기본 데미지 (콤보로 조금 늘어남)
  throwSpeed: 480,         // px/s
  throwCd: 0.8,            // 던지기 쿨다운(초)
  shieldCost: 10,          // Shift: 목도리 보호막 (피해 1회 막음)
};

// 고양이 · 츄르 (시간은 전투 시작 = 타이머가 흐르기 시작한 뒤 경과 초)
BS.CAT = {
  appearAt: 30,            // 타이머 3:30 (시작 후 30초)에 실바구니 하나에서 등장
  speed: 105,              // px/s
  safeRadius: 1,           // 흔들의자 주변 (2r+1)×(2r+1)칸은 고양이가 지나가도 그대로 (1 → 3×3)
  tameRange: 1,            // 내 칸 주위 (2r+1)×(2r+1)칸 안에 고양이가 있으면 간택 가능 (1 → 3×3)
  churuEvery: 30,          // 츄르: 30초마다
  churuMax: 4,             // 최대 4번
  bannerSec: 3,            // "고양이 등장합니다." 전체 화면 표시 시간
};

// 타일 좌표 해시 (렌더와 시뮬레이션이 같은 실바구니 위치를 쓰도록 공유)
BS.hash = function (a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
BS.isBasket = (x, y) => BS.hash(x + 7, y) < 0.35;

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
  prepMulti: 30,         // 시작 준비 시간(초) — 던지기 불가
  prepSingle: 15,
  timeLimit: 240,        // 영토전 제한 시간(초) — 4분
  yarnSpawnEvery: 10, yarnPickAmt: 3, maxPicks: 44,
  layEvery: 0.06,        // 깔기: N초마다 한 칸
  ownLandRegen: 3,       // 내 땅 위에서 N초마다 실 +1
  lowYarnRegen: 5,       // 실 3 미만이면 N초마다 +1
  koBonusYarn: 5,
  hitKnitLoss: 0.2,      // 뜨개 중 맞으면 진행도 손실
  zoneEvery: 60,         // 배틀로얄: N초마다 바깥 줄이 풀림
  zoneDps: 5,
  scoreKill: 50, scoreSurvive: 200,
};

BS.AI_LEVELS = {
  // shield = 날아오는 작업물을 보고 목도리 보호막을 두를 확률
  easy:   { label: '쉬움',   kps: 2.0, miss: 0.15, aggro: 0.25, shield: 0.0 },
  normal: { label: '보통',   kps: 3.0, miss: 0.08, aggro: 0.6,  shield: 0.3 },
  hard:   { label: '어려움', kps: 4.5, miss: 0.03, aggro: 0.95, shield: 0.7 },
};

BS.AI_NAMES = ['코바늘봇', '대바늘봇', '실뭉치봇', '털실봇', '뜨개요정봇', '방울봇', '꽈배기봇'];

BS.MODES = {
  territory: '뜨개 영토전 · 개인',
  team: '뜨개 영토전 · 팀',
  br: '배틀로얄 · 개인',
};

BS.ARROWS = ['W', 'D', 'S', 'A'];   // 코뜨기 키: 0 위(W), 1 오른쪽(D), 2 아래(S), 3 왼쪽(A)
BS.DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// 타일 종류
BS.T_FLOOR = 0; BS.T_WALL = 1; BS.T_FURN = 2; BS.T_CHAIR = 3;
