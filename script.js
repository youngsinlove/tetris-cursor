// ─────────────────────────────────────────────
// 캔버스 및 기본 상수
// ─────────────────────────────────────────────

const canvas = document.getElementById('game-board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-board');
const nextCtx = nextCanvas.getContext('2d');
const scoreElement = document.getElementById('score');
const levelElement = document.getElementById('level');
const gameOverOverlay = document.getElementById('game-over');
const restartButton = document.getElementById('restart-btn');

/** 보드 가로 칸 수 */
const COLS = 10;

/** 보드 세로 칸 수 */
const ROWS = 20;

/** 한 칸의 픽셀 크기 (캔버스 너비 ÷ 열 수) */
const BLOCK_SIZE = canvas.width / COLS;

/** 그리드 선 색상 */
const GRID_COLOR = '#222';

/** 빈 칸 배경 색상 */
const BOARD_BG = '#000';

// ─────────────────────────────────────────────
// (1) 10×20 보드 그리드
// 0 = 빈 칸, 문자열(색상 코드) = 고정된 블록이 있는 칸
// ─────────────────────────────────────────────

/** 2차원 배열로 표현한 게임 보드 */
const board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));

// ─────────────────────────────────────────────
// (2) 7가지 테트로미노 정의
// shape: 4×4 행렬, 1 = 블록이 있는 칸, 0 = 빈 칸
// ─────────────────────────────────────────────

const TETROMINOES = {
  /** I 조각 — 가로 4칸 직선 (하늘색) */
  I: {
    color: '#00f0f0',
    shape: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },

  /** O 조각 — 2×2 정사각형 (노란색) */
  O: {
    color: '#f0f000',
    shape: [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },

  /** T 조각 — T자 형태 (보라색) */
  T: {
    color: '#a000f0',
    shape: [
      [0, 1, 0, 0],
      [1, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },

  /** S 조각 — S자 형태 (초록색) */
  S: {
    color: '#00f000',
    shape: [
      [0, 1, 1, 0],
      [1, 1, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },

  /** Z 조각 — Z자 형태 (빨간색) */
  Z: {
    color: '#f00000',
    shape: [
      [1, 1, 0, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },

  /** J 조각 — J자 형태 (파란색) */
  J: {
    color: '#0000f0',
    shape: [
      [1, 0, 0, 0],
      [1, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },

  /** L 조각 — L자 형태 (주황색) */
  L: {
    color: '#f0a000',
    shape: [
      [0, 0, 1, 0],
      [1, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },
};

/** 레벨 1 기준 자동 낙하 간격 (밀리초) */
const BASE_DROP_INTERVAL = 500;

/** 낙하 간격 최솟값 (밀리초) */
const MIN_DROP_INTERVAL = 120;

/** 레벨이 오를 때마다 줄어드는 낙하 간격 (밀리초) */
const DROP_SPEED_DECREASE = 40;

/** 레벨이 1 올라가는 데 필요한 점수 */
const SCORE_PER_LEVEL = 500;

/** 다음 블록 미리보기 캔버스의 칸 크기 */
const NEXT_CELL_SIZE = nextCanvas.width / 4;

/** 테트로미노 종류 목록 (랜덤 생성용) */
const PIECE_TYPES = Object.keys(TETROMINOES);

/** 한 번에 지운 줄 수에 따른 점수 */
const LINE_SCORES = {
  1: 100,
  2: 300,
  3: 500,
  4: 800,
};

/** 현재 누적 점수 */
let score = 0;

/** 게임 오버 상태 여부 */
let isGameOver = false;

/** 다음에 등장할 테트로미노 종류 */
let nextPieceType = null;

// ─────────────────────────────────────────────
// 현재 떨어지는 블록
// ─────────────────────────────────────────────

/** 현재 블록의 종류·모양·보드 상 행·열 위치 */
const currentPiece = {
  type: 'T',
  shape: [],
  row: 0,
  col: 0,
};

/**
 * 블록을 보드 가로 중앙에 맞추기 위한 시작 열(column)을 계산한다.
 * @param {number[][]} shape - 4×4 테트로미노 행렬
 * @returns {number} 보드 좌표계 기준 시작 열
 */
function getSpawnCol(shape) {
  let minCol = shape[0].length;
  let maxCol = -1;

  // shape 안에서 실제 블록이 차지하는 가로 범위를 찾는다
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) {
        minCol = Math.min(minCol, c);
        maxCol = Math.max(maxCol, c);
      }
    }
  }

  const pieceWidth = maxCol - minCol + 1;
  // 보드 중앙에 오도록 보정 (shape 내부 오프셋 minCol 만큼 뺀다)
  return Math.floor((COLS - pieceWidth) / 2) - minCol;
}

/**
 * 4×4 shape 행렬을 복사한다. (회전 시 원본 정의를 보존하기 위함)
 * @param {number[][]} shape
 * @returns {number[][]}
 */
function cloneShape(shape) {
  return shape.map((row) => [...row]);
}

/**
 * 테트로미노가 차지하는 보드 칸 좌표 목록을 반환한다.
 * @param {number[][]} shape - 4×4 테트로미노 행렬
 * @param {number} row - 보드 기준 시작 행
 * @param {number} col - 보드 기준 시작 열
 * @returns {{ row: number, col: number }[]}
 */
function getPieceCells(shape, row, col) {
  const cells = [];

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) {
        cells.push({ row: row + r, col: col + c });
      }
    }
  }

  return cells;
}

/**
 * 주어진 위치에 블록을 놓을 수 있는지 충돌 판정한다.
 * - 좌·우·아래 보드 경계를 벗어나면 불가
 * - 이미 고정된 블록과 겹치면 불가
 * - 위쪽(row < 0)은 스폰 시 일부가 보드 밖에 있어도 허용
 *
 * @param {number[][]} shape - 4×4 테트로미노 행렬
 * @param {number} row - 보드 기준 시작 행
 * @param {number} col - 보드 기준 시작 열
 * @returns {boolean} 놓을 수 있으면 true
 */
function isValidPosition(shape, row, col) {
  const cells = getPieceCells(shape, row, col);

  for (const { row: cellRow, col: cellCol } of cells) {
    // 좌·우 벽 충돌
    if (cellCol < 0 || cellCol >= COLS) {
      return false;
    }

    // 바닥(아래 경계) 충돌
    if (cellRow >= ROWS) {
      return false;
    }

    // 보드 안쪽에서 이미 채워진 칸과 겹침
    if (cellRow >= 0 && board[cellRow][cellCol]) {
      return false;
    }
  }

  return true;
}

/**
 * 현재 블록을 보드에 고정한다.
 */
function lockPiece() {
  const { color } = TETROMINOES[currentPiece.type];
  const { shape } = currentPiece;

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;

      const boardRow = currentPiece.row + r;
      const boardCol = currentPiece.col + c;

      // 보드 범위 안의 칸만 기록 (스폰 직후 위쪽 잘린 부분 제외)
      if (boardRow >= 0 && boardRow < ROWS && boardCol >= 0 && boardCol < COLS) {
        board[boardRow][boardCol] = color;
      }
    }
  }
}

/**
 * 한 줄이 가로로 가득 찼는지 검사한다.
 * @param {number} row - 검사할 행 인덱스
 * @returns {boolean}
 */
function isRowFull(row) {
  return board[row].every((cell) => cell !== 0);
}

/**
 * 가득 찬 줄을 모두 제거하고, 위 블록을 아래로 내린다.
 * 여러 줄이 동시에 지워질 수 있다.
 * @returns {number} 지워진 줄 수
 */
function clearFullLines() {
  const remainingRows = [];

  for (let row = 0; row < ROWS; row++) {
    if (isRowFull(row)) {
      continue;
    }
    remainingRows.push(board[row]);
  }

  const clearedCount = ROWS - remainingRows.length;

  // 지워진 만큼 위쪽에 빈 줄을 채워 넣어 보드 크기를 유지한다
  while (remainingRows.length < ROWS) {
    remainingRows.unshift(Array(COLS).fill(0));
  }

  for (let row = 0; row < ROWS; row++) {
    board[row] = remainingRows[row];
  }

  return clearedCount;
}

/**
 * 지운 줄 수에 따라 점수를 더하고 화면에 반영한다.
 * @param {number} linesCleared - 이번에 지운 줄 수
 */
function addLineScore(linesCleared) {
  if (linesCleared <= 0) return;

  const prevLevel = getLevel();
  score += LINE_SCORES[linesCleared] || 0;
  updateInfoDisplay();

  // 레벨이 올라가면 낙하 속도 갱신
  if (getLevel() > prevLevel) {
    updateDropSpeed();
  }
}

/** 점수에 따른 현재 레벨을 계산한다. */
function getLevel() {
  return Math.floor(score / SCORE_PER_LEVEL) + 1;
}

/** 현재 레벨에 맞는 낙하 간격을 반환한다. */
function getDropInterval() {
  return Math.max(
    MIN_DROP_INTERVAL,
    BASE_DROP_INTERVAL - (getLevel() - 1) * DROP_SPEED_DECREASE
  );
}

/** 점수·레벨 표시를 갱신한다. */
function updateInfoDisplay() {
  scoreElement.textContent = String(score);
  levelElement.textContent = String(getLevel());
}

/** 랜덤 테트로미노 종류를 반환한다. */
function randomPieceType() {
  return PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
}

/**
 * 블록 고정 직후 줄 삭제·점수 처리를 수행한다.
 */
function afterLock() {
  const linesCleared = clearFullLines();
  addLineScore(linesCleared);
}

/**
 * 맨 위 중앙에서 새 테트로미노를 생성한다.
 * @returns {boolean} 스폰 성공 시 true, 게임 오버(겹침) 시 false
 */
function spawnPiece() {
  // next 큐에서 현재 블록을 꺼내고, 새 next를 준비한다
  const type = nextPieceType || randomPieceType();
  nextPieceType = randomPieceType();

  currentPiece.type = type;
  currentPiece.shape = cloneShape(TETROMINOES[type].shape);
  currentPiece.row = 0;
  currentPiece.col = getSpawnCol(currentPiece.shape);

  drawNextPiece();

  return isValidPosition(currentPiece.shape, currentPiece.row, currentPiece.col);
}

/**
 * 블록을 한 칸 아래로 이동한다.
 * 더 이상 내려갈 수 없으면 고정 후 새 블록을 스폰한다.
 * @returns {boolean} 게임이 계속되면 true, 게임 오버면 false
 */
function dropPiece() {
  const nextRow = currentPiece.row + 1;

  if (isValidPosition(currentPiece.shape, nextRow, currentPiece.col)) {
    currentPiece.row = nextRow;
    return true;
  }

  // 바닥 또는 다른 블록에 닿음 → 고정 → 줄 삭제 → 새 블록 등장
  lockPiece();
  afterLock();
  return spawnPiece();
}

/**
 * shape를 시계 방향으로 90° 회전한 새 행렬을 반환한다.
 * @param {number[][]} shape
 * @returns {number[][]}
 */
function rotateShapeClockwise(shape) {
  const size = shape.length;
  const rotated = Array.from({ length: size }, () => Array(size).fill(0));

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      rotated[c][size - 1 - r] = shape[r][c];
    }
  }

  return rotated;
}

/**
 * 현재 블록을 좌(-1) 또는 우(+1)로 한 칸 이동한다.
 * @param {number} deltaCol - 열 이동량
 * @returns {boolean} 이동 성공 시 true
 */
function movePiece(deltaCol) {
  const nextCol = currentPiece.col + deltaCol;

  if (isValidPosition(currentPiece.shape, currentPiece.row, nextCol)) {
    currentPiece.col = nextCol;
    return true;
  }

  return false;
}

/**
 * 현재 블록을 시계 방향으로 회전한다.
 * 벽·블록에 막히면 회전을 취소한다. (벽 차기 없음)
 * @returns {boolean} 회전 성공 시 true
 */
function rotatePiece() {
  const rotated = rotateShapeClockwise(currentPiece.shape);

  if (isValidPosition(rotated, currentPiece.row, currentPiece.col)) {
    currentPiece.shape = rotated;
    return true;
  }

  return false;
}

/**
 * 블록을 바닥·장애물에 닿을 때까지 즉시 낙하(hard drop)시킨다.
 * @returns {boolean} 게임이 계속되면 true, 게임 오버면 false
 */
function hardDrop() {
  while (isValidPosition(currentPiece.shape, currentPiece.row + 1, currentPiece.col)) {
    currentPiece.row++;
  }

  lockPiece();
  afterLock();
  return spawnPiece();
}

// ─────────────────────────────────────────────
// 그리기 헬퍼 함수
// ─────────────────────────────────────────────

/**
 * 보드 좌표 (열, 행) 한 칸을 캔버스에 그린다.
 * @param {number} col - 보드 열 (0 ~ COLS-1)
 * @param {number} row - 보드 행 (0 ~ ROWS-1)
 * @param {string} color - 칸 채우기 색상
 */
function drawCell(col, row, color) {
  const x = col * BLOCK_SIZE;
  const y = row * BLOCK_SIZE;

  // 블록 본체
  ctx.fillStyle = color;
  ctx.fillRect(x, y, BLOCK_SIZE, BLOCK_SIZE);

  // 블록 테두리 (입체감)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, BLOCK_SIZE - 1, BLOCK_SIZE - 1);
}

/**
 * 보드 전체 배경과 격자선을 그린다.
 */
function drawGrid() {
  // 배경
  ctx.fillStyle = BOARD_BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 세로·가로 격자선
  ctx.strokeStyle = GRID_COLOR;
  ctx.lineWidth = 1;

  for (let col = 0; col <= COLS; col++) {
    const x = col * BLOCK_SIZE;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  for (let row = 0; row <= ROWS; row++) {
    const y = row * BLOCK_SIZE;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

/**
 * 보드에 이미 고정된 블록들을 그린다.
 * (현재는 보드가 비어 있지만, 이후 블록이 쌓이면 여기서 렌더링)
 */
function drawBoardBlocks() {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = board[row][col];
      if (cell) {
        drawCell(col, row, cell);
      }
    }
  }
}

/**
 * 현재 떨어지는(또는 대기 중인) 테트로미노를 그린다.
 * @param {{ type: string, row: number, col: number }} piece
 */
function drawCurrentPiece(piece) {
  const { color } = TETROMINOES[piece.type];
  const { shape } = piece;

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;

      const boardCol = piece.col + c;
      const boardRow = piece.row + r;

      // 보드 범위를 벗어나면 그리지 않음
      if (boardCol < 0 || boardCol >= COLS || boardRow < 0 || boardRow >= ROWS) {
        continue;
      }

      drawCell(boardCol, boardRow, color);
    }
  }
}

/**
 * 다음 블록 미리보기 캔버스에 그린다.
 */
function drawNextPiece() {
  nextCtx.fillStyle = BOARD_BG;
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

  if (!nextPieceType) return;

  const { color, shape } = TETROMINOES[nextPieceType];

  // 미리보기 안에서 블록이 중앙에 오도록 오프셋 계산
  let minRow = 4;
  let maxRow = -1;
  let minCol = 4;
  let maxCol = -1;

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      minRow = Math.min(minRow, r);
      maxRow = Math.max(maxRow, r);
      minCol = Math.min(minCol, c);
      maxCol = Math.max(maxCol, c);
    }
  }

  const pieceWidth = maxCol - minCol + 1;
  const pieceHeight = maxRow - minRow + 1;
  const offsetCol = Math.floor((4 - pieceWidth) / 2) - minCol;
  const offsetRow = Math.floor((4 - pieceHeight) / 2) - minRow;

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;

      const x = (offsetCol + c) * NEXT_CELL_SIZE;
      const y = (offsetRow + r) * NEXT_CELL_SIZE;

      nextCtx.fillStyle = color;
      nextCtx.fillRect(x, y, NEXT_CELL_SIZE, NEXT_CELL_SIZE);

      nextCtx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      nextCtx.lineWidth = 1;
      nextCtx.strokeRect(x + 0.5, y + 0.5, NEXT_CELL_SIZE - 1, NEXT_CELL_SIZE - 1);
    }
  }
}

// ─────────────────────────────────────────────
// (3) 메인 draw() — 보드 + 현재 블록을 한 번에 그림
// ─────────────────────────────────────────────

/**
 * 캔버스 전체를 갱신한다.
 * 1) 격자  2) 고정 블록  3) 현재 블록 순서로 그린다.
 */
function draw() {
  drawGrid();
  drawBoardBlocks();

  // 게임 오버 시 겹친 스폰 블록은 그리지 않음
  if (!isGameOver) {
    drawCurrentPiece(currentPiece);
  }
}

// ─────────────────────────────────────────────
// 게임 루프 — 약 0.5초마다 한 칸씩 자동 낙하
// ─────────────────────────────────────────────

/** 낙하 타이머 ID (게임 오버 시 해제) */
let dropTimerId = null;

/** 보드 그리드를 모두 비운다. */
function resetBoard() {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      board[row][col] = 0;
    }
  }
}

/** 게임 오버 오버레이를 표시한다. */
function showGameOverOverlay() {
  gameOverOverlay.classList.remove('hidden');
}

/** 게임 오버 오버레이를 숨긴다. */
function hideGameOverOverlay() {
  gameOverOverlay.classList.add('hidden');
}

/** 자동 낙하 타이머만 중지한다. */
function stopDropTimer() {
  if (dropTimerId !== null) {
    clearInterval(dropTimerId);
    dropTimerId = null;
  }
}

/**
 * 게임 오버 처리: 낙하 중지, 메시지 표시, 화면 갱신.
 */
function handleGameOver() {
  stopDropTimer();
  isGameOver = true;
  showGameOverOverlay();
  draw();
}

/**
 * 한 틱(tick)마다 낙하 처리 후 화면을 갱신한다.
 */
function gameTick() {
  const isPlaying = dropPiece();
  draw();

  if (!isPlaying) {
    handleGameOver();
  }
}

/** 레벨 변화에 맞춰 낙하 타이머 간격을 다시 설정한다. */
function updateDropSpeed() {
  if (dropTimerId === null) return;

  stopDropTimer();
  dropTimerId = setInterval(gameTick, getDropInterval());
}

function startGame() {
  stopDropTimer();
  isGameOver = false;
  hideGameOverOverlay();

  resetBoard();
  score = 0;
  nextPieceType = randomPieceType();
  updateInfoDisplay();

  spawnPiece();
  draw();

  dropTimerId = setInterval(gameTick, getDropInterval());
}

// ─────────────────────────────────────────────
// 키보드 조작
// ←/→ 이동, ↓ soft drop, ↑ 회전, Space hard drop
// ─────────────────────────────────────────────

document.addEventListener('keydown', (event) => {
  // 게임 오버 후에는 입력 무시
  if (!dropTimerId) return;

  let isPlaying = true;
  let shouldRedraw = false;

  switch (event.key) {
    case 'ArrowLeft':
      event.preventDefault();
      movePiece(-1);
      shouldRedraw = true;
      break;

    case 'ArrowRight':
      event.preventDefault();
      movePiece(1);
      shouldRedraw = true;
      break;

    case 'ArrowDown':
      // soft drop: 한 칸 빠르게 낙하
      event.preventDefault();
      isPlaying = dropPiece();
      shouldRedraw = true;
      break;

    case 'ArrowUp':
      event.preventDefault();
      rotatePiece();
      shouldRedraw = true;
      break;

    case ' ':
      event.preventDefault();
      isPlaying = hardDrop();
      shouldRedraw = true;
      break;

    default:
      return;
  }

  if (shouldRedraw) {
    draw();
  }

  if (!isPlaying) {
    handleGameOver();
  }
});

restartButton.addEventListener('click', startGame);

startGame();
