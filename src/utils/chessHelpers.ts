import { Chess, type Square } from 'chess.js';
import { OPENING_BOOK } from '../data/openings';
import type {
  AnalyzedMove,
  ClassificationCounts,
  GameAnalysisSummary,
  GameHeaders,
  GamePhase,
  MoveClassification,
  ParsedGame,
  ParsedMove,
  PieceColor,
} from '../types/chess';

export const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

/**
 * Clean raw PGN string while extracting clock comments if present.
 */
export function parsePgnGame(rawPgn: string): ParsedGame {
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    throw new Error('El texto PGN está vacío.');
  }

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed, { strict: false });
  } catch {
    const cleaned = trimmed
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\$\d+/g, ' ')
      .replace(/\r\n/g, '\n');
    chess.loadPgn(cleaned, { strict: false });
  }

  const rawHeaders = chess.getHeaders();
  const headers: GameHeaders = {
    White: rawHeaders.White || 'Blancas',
    Black: rawHeaders.Black || 'Negras',
    WhiteElo: rawHeaders.WhiteElo,
    BlackElo: rawHeaders.BlackElo,
    Event: rawHeaders.Event,
    Site: rawHeaders.Site,
    Date: rawHeaders.Date,
    Result: rawHeaders.Result || '*',
    ECO: rawHeaders.ECO,
    Opening: rawHeaders.Opening,
    TimeControl: rawHeaders.TimeControl,
    Termination: rawHeaders.Termination,
  };

  const commentMap = new Map<string, string>();
  for (const entry of chess.getComments()) {
    commentMap.set(entry.fen, entry.comment);
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) {
    throw new Error('No se encontraron jugadas válidas en el PGN.');
  }

  const initialFen = history[0].before;
  const moves: ParsedMove[] = history.map((m, idx) => {
    const comment = commentMap.get(m.after);
    let clock: string | undefined;
    if (comment) {
      const clkMatch = comment.match(/\[%clk\s+([^\]]+)\]/);
      if (clkMatch) clock = clkMatch[1];
    }
    return {
      ply: idx + 1,
      moveNumber: Math.floor(idx / 2) + 1,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion || ''}`,
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      fenBefore: m.before,
      fenAfter: m.after,
      captured: m.captured,
      flags: m.flags,
      clock,
    };
  });

  return {
    headers,
    moves,
    initialFen,
    pgn: trimmed,
  };
}

/**
 * Convert centipawn score (from White's perspective) to Win% [0, 100] for White.
 */
export function cpToWinPercent(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Chess.com CAPS2-calibrated single-move accuracy [0, 100].
 * Grants 100% within a realistic 1.1% win-probability tolerance band (to account
 * for minor Stockfish depth differences) and decays smoothly beyond that.
 */
export function moveWinLossToAccuracy(winBeforeForMover: number, winAfterForMover: number): number {
  const diff = Math.max(0, winBeforeForMover - winAfterForMover);
  if (diff <= 1.25) return 100;
  const raw = 103.1668 * Math.exp(-0.0275 * (diff - 0.7)) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

export function normalizeScoreToWhiteCp(
  scoreCp: number | null,
  mate: number | null,
  turn: PieceColor
): number {
  const sign = turn === 'w' ? 1 : -1;
  if (mate !== null) {
    const mateVal = mate > 0 ? 10000 - mate * 10 : -10000 - mate * 10;
    return mateVal * sign;
  }
  if (scoreCp !== null) {
    return scoreCp * sign;
  }
  return 0;
}

export function formatEvalLabel(cpFromWhite: number, mateFromWhite: number | null): string {
  if (mateFromWhite !== null) {
    return mateFromWhite > 0 ? `M${mateFromWhite}` : `-M${Math.abs(mateFromWhite)}`;
  }
  const pawns = cpFromWhite / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function getBoardMaterial(fen: string): { white: number; black: number; totalNonPawn: number } {
  const boardPart = fen.split(' ')[0];
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let white = 0;
  let black = 0;
  let totalNonPawn = 0;

  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    const val = values[lower];
    if (!val) continue;
    if (ch === ch.toUpperCase()) {
      white += val;
    } else {
      black += val;
    }
    if (lower !== 'p') {
      totalNonPawn += val;
    }
  }

  return { white, black, totalNonPawn };
}

export function detectGamePhase(ply: number, fen: string): GamePhase {
  const { totalNonPawn } = getBoardMaterial(fen);
  if (totalNonPawn <= 24) return 'endgame';
  if (ply <= 20 && totalNonPawn >= 50) return 'opening';
  return 'middlegame';
}

export function detectOpeningFromMoves(moves: ParsedMove[]): { eco: string; name: string; bookDepthPly: number } {
  const sanList = moves.map((m) => m.san);
  let bestMatch = { eco: 'A00', name: 'Apertura Irregular', bookDepthPly: 0 };

  for (const entry of OPENING_BOOK) {
    const bookMoves = entry.moves.split(' ');
    if (bookMoves.length > sanList.length) continue;
    let matches = true;
    for (let i = 0; i < bookMoves.length; i++) {
      if (sanList[i] !== bookMoves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && bookMoves.length >= bestMatch.bookDepthPly) {
      bestMatch = {
        eco: entry.eco,
        name: entry.name,
        bookDepthPly: bookMoves.length,
      };
    }
  }

  return bestMatch;
}

/**
 * True Chess.com-style Sacrifice Detector (Static Exchange / Hanging Piece Check):
 * Checks if the move places or leaves a piece worth >=3 (or >=2 pawns net material)
 * en prise (attacked by a lower-value piece or undefended and attacked) without
 * immediate compensation in captured material.
 */
function isTrueTacticalSacrifice(move: ParsedMove): boolean {
  if (move.promotion) return false;
  try {
    const chessAfter = new Chess(move.fenAfter);
    const moverColor = move.color;
    const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
    const capturedVal = move.captured ? PIECE_VALUES[move.captured] || 0 : 0;

    // 1. Check destination square where the piece just landed
    const movedPiece = chessAfter.get(move.to as Square);
    if (movedPiece && movedPiece.type !== 'k' && movedPiece.type !== 'p') {
      const movedVal = PIECE_VALUES[movedPiece.type] || 0;
      const oppAttackers = chessAfter.attackers(move.to as Square, oppColor);
      const myDefenders = chessAfter.attackers(move.to as Square, moverColor);

      if (oppAttackers.length > 0) {
        const minOppVal = Math.min(
          ...oppAttackers.map((sq) => {
            const p = chessAfter.get(sq);
            return p ? PIECE_VALUES[p.type] || 10 : 10;
          })
        );

        // Example: Rxd4 (Rook=5 takes Pawn=1, defended by c5 Pawn=1 -> minOppVal=1 < 5)
        if (movedVal - capturedVal >= 2 && minOppVal < movedVal) {
          return true;
        }
        // Example: Qxb8+ / Nb5 (piece placed on undefended attacked square, losing >=2 pawns)
        if (myDefenders.length === 0 && movedVal - capturedVal >= 2) {
          return true;
        }
      }
    }

    // 2. Check if another friendly major/minor piece (>=3) was left hanging / en prise
    //    because the mover played a stronger tactical/attacking move instead of retreating
    const chessBefore = new Chess(move.fenBefore);
    const board = chessAfter.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sqPiece = board[r][f];
        if (!sqPiece || sqPiece.color !== moverColor) continue;
        if (sqPiece.type === 'p' || sqPiece.type === 'k') continue;
        const val = PIECE_VALUES[sqPiece.type];
        const sqName = `${'abcdefgh'[f]}${8 - r}` as Square;
        if (sqName === move.to) continue;

        const oppAttAfter = chessAfter.attackers(sqName, oppColor);
        if (oppAttAfter.length === 0) continue;

        const myDefAfter = chessAfter.attackers(sqName, moverColor);
        const minOppVal = Math.min(
          ...oppAttAfter.map((sq) => {
            const p = chessAfter.get(sq);
            return p ? PIECE_VALUES[p.type] || 10 : 10;
          })
        );

        const wasAlreadyAttacked = chessBefore.attackers(sqName, oppColor).length > 0;
        const isSacrificed =
          (myDefAfter.length === 0 && val - capturedVal >= 2) ||
          (minOppVal <= val - 2 && val - capturedVal >= 2);

        if (isSacrificed && (!wasAlreadyAttacked || capturedVal === 0)) {
          return true;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Classify a move using Chess.com-calibrated thresholds + real sacrifice detection.
 */
export function classifyMove(params: {
  move: ParsedMove;
  isBookMove: boolean;
  evalBeforeWhiteCp: number;
  evalAfterWhiteCp: number;
  mateBeforeWhite: number | null;
  mateAfterWhite: number | null;
  bestMoveUci: string;
  secondBestGapCp: number;
}): {
  classification: MoveClassification;
  cpLoss: number;
  winBeforeMover: number;
  winAfterMover: number;
} {
  const {
    move,
    isBookMove,
    evalBeforeWhiteCp,
    evalAfterWhiteCp,
    mateBeforeWhite,
    mateAfterWhite,
    bestMoveUci,
    secondBestGapCp,
  } = params;

  const isWhite = move.color === 'w';
  const winWhiteBefore = cpToWinPercent(evalBeforeWhiteCp);
  const winWhiteAfter = cpToWinPercent(evalAfterWhiteCp);

  const winBeforeMover = isWhite ? winWhiteBefore : 100 - winWhiteBefore;
  const winAfterMover = isWhite ? winWhiteAfter : 100 - winWhiteAfter;

  const evalBeforeMover = isWhite ? evalBeforeWhiteCp : -evalBeforeWhiteCp;
  const evalAfterMover = isWhite ? evalAfterWhiteCp : -evalAfterWhiteCp;
  const cpLoss = Math.max(0, evalBeforeMover - evalAfterMover);
  const winLoss = Math.max(0, winBeforeMover - winAfterMover);

  if (isBookMove) {
    return { classification: 'book', cpLoss, winBeforeMover, winAfterMover };
  }

  try {
    const c = new Chess(move.fenBefore);
    if (c.moves().length === 1) {
      return { classification: 'forced', cpLoss: 0, winBeforeMover, winAfterMover };
    }
  } catch {
    // ignore
  }

  const playedBest = move.uci === bestMoveUci;

  const hadForcedMate = mateBeforeWhite !== null && (isWhite ? mateBeforeWhite > 0 : mateBeforeWhite < 0);
  const allowedOppMate = mateAfterWhite !== null && (isWhite ? mateAfterWhite < 0 : mateAfterWhite > 0);
  const stillHasMate = mateAfterWhite !== null && (isWhite ? mateAfterWhite > 0 : mateAfterWhite < 0);

  if (allowedOppMate && !hadForcedMate) {
    return { classification: 'blunder', cpLoss: Math.max(cpLoss, 400), winBeforeMover, winAfterMover };
  }
  if (hadForcedMate && !stillHasMate && evalAfterMover < 250) {
    return { classification: 'blunder', cpLoss: Math.max(cpLoss, 350), winBeforeMover, winAfterMover };
  }

  // Real Chess.com-style Brilliant (!!) sacrifice detection
  if ((playedBest || winLoss <= 2.6) && winAfterMover >= 40) {
    const sacrifice = isTrueTacticalSacrifice(move);
    if (sacrifice && evalBeforeMover < 950) {
      return { classification: 'brilliant', cpLoss, winBeforeMover, winAfterMover };
    }
  }

  if (playedBest || winLoss <= 1.2) {
    if (playedBest && secondBestGapCp >= 135 && winBeforeMover >= 32 && winBeforeMover <= 88) {
      return { classification: 'great', cpLoss, winBeforeMover, winAfterMover };
    }
    if (playedBest || winLoss <= 0.6) {
      return { classification: 'best', cpLoss, winBeforeMover, winAfterMover };
    }
    return { classification: 'excellent', cpLoss, winBeforeMover, winAfterMover };
  }

  if (winLoss <= 4.8) {
    return { classification: 'excellent', cpLoss, winBeforeMover, winAfterMover };
  }
  if (winLoss <= 10.0) {
    return { classification: 'good', cpLoss, winBeforeMover, winAfterMover };
  }
  if (winLoss <= 18.0) {
    return { classification: 'inaccuracy', cpLoss, winBeforeMover, winAfterMover };
  }
  if (winLoss <= 29.0) {
    return { classification: 'mistake', cpLoss, winBeforeMover, winAfterMover };
  }
  return { classification: 'blunder', cpLoss, winBeforeMover, winAfterMover };
}

export function buildCoachNote(params: {
  move: ParsedMove;
  classification: MoveClassification;
  bestMoveSan: string;
  cpLoss: number;
  mateBeforeWhite: number | null;
  mateAfterWhite: number | null;
  evalAfterWhiteCp: number;
  openingName?: string;
  refutationSan?: string[];
}): string {
  const {
    move,
    classification,
    bestMoveSan,
    cpLoss,
    mateBeforeWhite,
    mateAfterWhite,
    evalAfterWhiteCp,
    openingName,
    refutationSan,
  } = params;
  const isWhite = move.color === 'w';
  const sideLabel = isWhite ? 'Las blancas' : 'Las negras';
  const refSnippet = refutationSan && refutationSan.length > 0 ? refutationSan.slice(0, 3).join(' ') : '';

  if (classification === 'book') {
    return openingName
      ? `${move.san} forma parte de la teoría principal (${openingName}).`
      : `${move.san} es una jugada teórica estándar de apertura.`;
  }
  if (classification === 'forced') {
    return `${move.san} es la única jugada legal disponible en esta posición.`;
  }
  if (classification === 'brilliant') {
    return `¡Sacrificio brillante! ${move.san} entrega material de forma precisa para desatar un ataque decisivo o ganar la iniciativa.`;
  }
  if (classification === 'great') {
    return `¡Jugada única! ${move.san} era el único recurso preciso para sostener o ampliar la ventaja.`;
  }
  if (classification === 'best') {
    if (mateAfterWhite !== null && (isWhite ? mateAfterWhite > 0 : mateAfterWhite < 0)) {
      return `${move.san} es la jugada óptima y conduce a mate forzado en ${Math.abs(mateAfterWhite)} jugadas.`;
    }
    return `${move.san} coincide con la mejor continuación táctica y posicional.`;
  }
  if (classification === 'excellent') {
    return `${move.san} es una continuación muy sólida, prácticamente equivalente a ${bestMoveSan || 'la mejor línea'}.`;
  }
  if (classification === 'good') {
    return `${move.san} es jugable, aunque ${bestMoveSan || 'otra jugada'} mantenía algo más de presión.`;
  }

  const oppMate = mateAfterWhite !== null && (isWhite ? mateAfterWhite < 0 : mateAfterWhite > 0);
  const missedMate = mateBeforeWhite !== null && (isWhite ? mateBeforeWhite > 0 : mateBeforeWhite < 0);

  if (classification === 'inaccuracy') {
    return `Imprecisión (${(cpLoss / 100).toFixed(1)} peones). ${sideLabel} cedieron iniciativa${refSnippet ? ` ante ${refSnippet}` : ''}; ${bestMoveSan} era más precisa.`;
  }
  if (classification === 'mistake') {
    if (missedMate) {
      return `Error táctico: se escapó una secuencia de mate forzado con ${bestMoveSan}.`;
    }
    return `Error importante: ${move.san} pierde cerca de ${(cpLoss / 100).toFixed(1)} peones${refSnippet ? ` tras ${refSnippet}` : ''}. La mejor respuesta era ${bestMoveSan}.`;
  }

  if (oppMate) {
    return `Error grave: ${move.san} permite mate forzado del rival en ${Math.abs(mateAfterWhite!)} jugadas. Era necesario jugar ${bestMoveSan}.`;
  }
  if (missedMate) {
    return `Error grave: se omitió un remate ganador con ${bestMoveSan}, dejando escapar la partida.`;
  }

  const evalText = formatEvalLabel(evalAfterWhiteCp, mateAfterWhite);
  return `Error grave (${move.san}): permite ${refSnippet || 'contrajuego decisivo'} y la evaluación cambia a ${evalText}. ${bestMoveSan} mantenía la posición bajo control.`;
}

export const CLASSIFICATION_META: Record<
  MoveClassification,
  {
    label: string;
    short: string;
    color: string;
    bg: string;
    border: string;
    pdfRgb: [number, number, number];
  }
> = {
  brilliant: {
    label: 'Brillante',
    short: '!!',
    color: '#26C2A3',
    bg: 'rgba(38, 194, 163, 0.16)',
    border: 'rgba(38, 194, 163, 0.45)',
    pdfRgb: [20, 184, 166],
  },
  great: {
    label: 'Genial',
    short: '!',
    color: '#5C8BB0',
    bg: 'rgba(92, 139, 176, 0.16)',
    border: 'rgba(92, 139, 176, 0.45)',
    pdfRgb: [59, 130, 246],
  },
  best: {
    label: 'Mejor',
    short: '★',
    color: '#81B64C',
    bg: 'rgba(129, 182, 76, 0.16)',
    border: 'rgba(129, 182, 76, 0.45)',
    pdfRgb: [16, 185, 129],
  },
  excellent: {
    label: 'Excelente',
    short: '✓',
    color: '#96BC4B',
    bg: 'rgba(150, 188, 75, 0.14)',
    border: 'rgba(150, 188, 75, 0.38)',
    pdfRgb: [52, 211, 153],
  },
  good: {
    label: 'Buena',
    short: '•',
    color: '#A3BE77',
    bg: 'rgba(163, 190, 119, 0.14)',
    border: 'rgba(163, 190, 119, 0.35)',
    pdfRgb: [132, 204, 22],
  },
  book: {
    label: 'Libro',
    short: 'L',
    color: '#A88865',
    bg: 'rgba(168, 136, 101, 0.16)',
    border: 'rgba(168, 136, 101, 0.42)',
    pdfRgb: [168, 136, 101],
  },
  forced: {
    label: 'Única',
    short: '→',
    color: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.35)',
    pdfRgb: [148, 163, 184],
  },
  inaccuracy: {
    label: 'Imprecisión',
    short: '?!',
    color: '#F7C631',
    bg: 'rgba(247, 198, 49, 0.16)',
    border: 'rgba(247, 198, 49, 0.45)',
    pdfRgb: [245, 158, 11],
  },
  mistake: {
    label: 'Error',
    short: '?',
    color: '#E58F2A',
    bg: 'rgba(229, 143, 42, 0.16)',
    border: 'rgba(229, 143, 42, 0.45)',
    pdfRgb: [234, 88, 12],
  },
  blunder: {
    label: 'Grave',
    short: '??',
    color: '#CA3431',
    bg: 'rgba(202, 52, 49, 0.18)',
    border: 'rgba(202, 52, 49, 0.5)',
    pdfRgb: [202, 52, 49],
  },
};

function createEmptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

/**
 * Compute Chess.com CAPS2-aligned summary metrics (Volatility-weighted Accuracy %, ACPL, Estimated Elo).
 */
export function buildGameSummary(
  analyzedMoves: AnalyzedMove[],
  headers: GameHeaders,
  detectedOpening: { eco: string; name: string }
): GameAnalysisSummary {
  const whiteCounts = createEmptyCounts();
  const blackCounts = createEmptyCounts();

  const whiteWeighted: Array<{ acc: number; weight: number }> = [];
  const blackWeighted: Array<{ acc: number; weight: number }> = [];
  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];

  const phaseAcc = {
    opening: { w: [] as number[], b: [] as number[], count: 0 },
    middlegame: { w: [] as number[], b: [] as number[], count: 0 },
    endgame: { w: [] as number[], b: [] as number[], count: 0 },
  };

  for (const m of analyzedMoves) {
    const counts = m.color === 'w' ? whiteCounts : blackCounts;
    if (m.classification !== 'forced') {
      counts[m.classification] += 1;
    }

    const acc =
      m.classification === 'book' || m.classification === 'forced' || m.classification === 'brilliant'
        ? 100
        : moveWinLossToAccuracy(m.winPercentBefore, m.winPercentAfter);

    // Volatility / competitiveness weight (positions near 50% carry higher weight than +9.0 endgames)
    const weight = Math.max(0.35, 1 - Math.abs(m.winPercentBefore - 50) / 62);
    const cappedLoss = Math.min(600, m.cpLoss);

    if (m.color === 'w') {
      whiteWeighted.push({ acc, weight });
      whiteLosses.push(cappedLoss);
      phaseAcc[m.phase].w.push(acc);
    } else {
      blackWeighted.push({ acc, weight });
      blackLosses.push(cappedLoss);
      phaseAcc[m.phase].b.push(acc);
    }
    phaseAcc[m.phase].count += 1;
  }

  const weightedAvg = (items: Array<{ acc: number; weight: number }>) => {
    if (!items.length) return 100;
    const arith = items.reduce((s, i) => s + i.acc, 0) / items.length;
    const wSum = items.reduce((s, i) => s + i.weight, 0);
    const wMean = wSum > 0 ? items.reduce((s, i) => s + i.acc * i.weight, 0) / wSum : arith;
    return arith * 0.45 + wMean * 0.55;
  };

  const avg = (arr: number[], fallback = 0) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;

  const whiteAccuracy = Number(weightedAvg(whiteWeighted).toFixed(1));
  const blackAccuracy = Number(weightedAvg(blackWeighted).toFixed(1));
  const whiteAcpl = Math.round(avg(whiteLosses, 0));
  const blackAcpl = Math.round(avg(blackLosses, 0));

  const baseWhiteElo = parseInt(headers.WhiteElo || '1500', 10) || 1500;
  const baseBlackElo = parseInt(headers.BlackElo || '1500', 10) || 1500;
  const avgGameElo = (baseWhiteElo + baseBlackElo) / 2;

  const estimatePerformanceElo = (acc: number, acpl: number) => {
    const accComponent = 400 + Math.pow(Math.max(0, acc) / 100, 2.3) * 2450;
    const acplComponent = Math.max(400, 2900 - acpl * 13.5);
    const blended = accComponent * 0.65 + acplComponent * 0.35;
    const finalElo = headers.WhiteElo || headers.BlackElo
      ? blended * 0.78 + avgGameElo * 0.22
      : blended;
    return Math.round(Math.max(400, Math.min(3150, finalElo)) / 5) * 5;
  };

  const criticalMoments = [...analyzedMoves]
    .filter((m) => ['blunder', 'mistake', 'brilliant', 'great'].includes(m.classification))
    .sort((a, b) => {
      const scoreA = a.classification === 'brilliant' ? 35 : Math.abs(a.winPercentBefore - a.winPercentAfter);
      const scoreB = b.classification === 'brilliant' ? 35 : Math.abs(b.winPercentBefore - b.winPercentAfter);
      return scoreB - scoreA;
    })
    .slice(0, 4)
    .sort((a, b) => a.ply - b.ply);

  return {
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    whiteEstElo: estimatePerformanceElo(whiteAccuracy, whiteAcpl),
    blackEstElo: estimatePerformanceElo(blackAccuracy, blackAcpl),
    whiteCounts,
    blackCounts,
    phases: {
      opening: {
        whiteAcc: phaseAcc.opening.w.length ? Number(avg(phaseAcc.opening.w).toFixed(1)) : null,
        blackAcc: phaseAcc.opening.b.length ? Number(avg(phaseAcc.opening.b).toFixed(1)) : null,
        moves: phaseAcc.opening.count,
      },
      middlegame: {
        whiteAcc: phaseAcc.middlegame.w.length ? Number(avg(phaseAcc.middlegame.w).toFixed(1)) : null,
        blackAcc: phaseAcc.middlegame.b.length ? Number(avg(phaseAcc.middlegame.b).toFixed(1)) : null,
        moves: phaseAcc.middlegame.count,
      },
      endgame: {
        whiteAcc: phaseAcc.endgame.w.length ? Number(avg(phaseAcc.endgame.w).toFixed(1)) : null,
        blackAcc: phaseAcc.endgame.b.length ? Number(avg(phaseAcc.endgame.b).toFixed(1)) : null,
        moves: phaseAcc.endgame.count,
      },
    },
    criticalMoments,
    openingName: headers.Opening || detectedOpening.name,
    eco: headers.ECO || detectedOpening.eco,
  };
}

export function formatSanDisplay(san: string, spanishNotation: boolean): string {
  if (!spanishNotation || !san) return san;
  return san
    .replace(/^N/, 'C')
    .replace(/^B/, 'A')
    .replace(/^R/, 'T')
    .replace(/^Q/, 'D')
    .replace(/^K/, 'R')
    .replace(/=N/, '=C')
    .replace(/=B/, '=A')
    .replace(/=R/, '=T')
    .replace(/=Q/, '=D');
}

export function uciListToSan(fen: string, uciMoves: string[]): string[] {
  const temp = new Chess(fen);
  const result: string[] = [];
  for (const uci of uciMoves) {
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const m = temp.move({ from, to, promotion });
      if (!m) break;
      result.push(m.san);
    } catch {
      break;
    }
  }
  return result;
}

let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playChessSound(
  type: 'move' | 'capture' | 'check' | 'castle' | 'end',
  enabled: boolean
): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.connect(gain);
  gain.connect(ctx.destination);

  if (type === 'move') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.06);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (type === 'capture') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.start(now);
    osc.stop(now + 0.09);
  } else if (type === 'castle') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.setValueAtTime(190, now + 0.05);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.start(now);
    osc.stop(now + 0.12);
  } else if (type === 'check') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.start(now);
    osc.stop(now + 0.14);
  } else if (type === 'end') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(554.37, now + 0.09);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}
