import { Chess, type Square } from 'chess.js';
import type { EngineLine, MoveClassification, PieceColor } from '../types/chess';
import { formatEvalLabel, getBoardMaterial, normalizeScoreToWhiteCp } from './chessHelpers';

const PIECE_NAMES_ES: Record<string, string> = {
  p: 'Peón',
  n: 'Caballo',
  b: 'Alfil',
  r: 'Torre',
  q: 'Dama',
  k: 'Rey',
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export interface TacticalCoachReport {
  attackPlanTitle: string;
  attackPlanSteps: string[];
  threatsAndAlerts: string[];
  positionalTips: string[];
  hintLevel1: string;
  hintBestMoveSan: string;
  hintBestMoveUci: string;
  hintContinuation: string;
  evalLabel: string;
}

export interface PlayerMoveFeedback {
  classification: MoveClassification;
  title: string;
  explanation: string;
  bestMoveSan: string;
  bestMoveUci: string;
  cpLoss: number;
}

function findKingSquare(chess: Chess, color: PieceColor): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.color === color && p.type === 'k') {
        return `${'abcdefgh'[f]}${8 - r}` as Square;
      }
    }
  }
  return null;
}

function detectFileStatus(chess: Chess, fileChar: string, color: PieceColor): 'open' | 'semi' | 'closed' {
  const opp: PieceColor = color === 'w' ? 'b' : 'w';
  let ownPawns = 0;
  let oppPawns = 0;
  for (let r = 1; r <= 8; r++) {
    const p = chess.get(`${fileChar}${r}` as Square);
    if (p && p.type === 'p') {
      if (p.color === color) ownPawns++;
      else oppPawns++;
    }
  }
  if (ownPawns === 0 && oppPawns === 0) return 'open';
  if (ownPawns === 0 && oppPawns > 0) return 'semi';
  return 'closed';
}

export function generatePositionalCoachReport(
  fen: string,
  playerColor: PieceColor,
  plyCount: number,
  topLines: EngineLine[]
): TacticalCoachReport {
  const chess = new Chess(fen);
  const oppColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const mat = getBoardMaterial(fen);
  const isEndgame = mat.totalNonPawn <= 24;

  const playerKing = findKingSquare(chess, playerColor);
  const oppKing = findKingSquare(chess, oppColor);

  const playerKingFile = playerKing ? 'abcdefgh'.indexOf(playerKing[0]) : 4;
  const oppKingFile = oppKing ? 'abcdefgh'.indexOf(oppKing[0]) : 4;

  // 1. Attack Plan Engine
  let attackPlanTitle = 'Consolidación Central y Juego de Piezas';
  const attackPlanSteps: string[] = [];

  if (isEndgame) {
    attackPlanTitle = 'Plan de Final: Activación del Rey y Peones Pasados';
    attackPlanSteps.push(
      'Acerca tu Rey al centro del tablero para apoyar tus peones y restringir al rey rival.',
      'Crea un peón pasado avanzando la mayoría de peones y coloca tus Torres detrás de él.'
    );
  } else if (oppKing && (oppKing[0] === 'e' || oppKing[0] === 'd') && plyCount >= 10) {
    attackPlanTitle = 'Ataque al Rey Atrapado en el Centro';
    attackPlanSteps.push(
      'El rey enemigo aún no se ha enrocado: abre columnas centrales (e/d) con rupturas de peón.',
      'Evita cambiar damas; busca jaques tácticos y desarrolla piezas con ganancia de tiempo.'
    );
  } else if (
    (playerKingFile >= 5 && oppKingFile <= 2) ||
    (playerKingFile <= 2 && oppKingFile >= 5)
  ) {
    attackPlanTitle = 'Carrera de Ataques en Enroques Opuestos';
    const targetWing = oppKingFile <= 2 ? 'flanco de dama (a/b/c)' : 'flanco de rey (f/g/h)';
    attackPlanSteps.push(
      `Lanza una avalancha de peones sobre el ${targetWing} para abrir líneas frente al rey rival.`,
      'Coordina Dama y Alfiles sobre las casillas del enroque enemigo sin perder tiempos en defensa pasiva.'
    );
  } else if (oppKingFile >= 5) {
    attackPlanTitle = 'Presión sobre el Enroque Corto Rival';
    const breakMove = playerColor === 'w' ? 'f4-f5 o e4-e5' : 'f5-f4 o ...h5-h4';
    attackPlanSteps.push(
      `Coordina piezas mayores y alfiles hacia h6/g7/f7 y evalúa rupturas como ${breakMove}.`,
      'Controla las casillas centrales para impedir que el rival contraataque en el centro.'
    );
  } else if (oppKingFile <= 2) {
    attackPlanTitle = 'Asalto al Enroque Largo Rival';
    attackPlanSteps.push(
      'Presiona por las columnas a, b y c con tus Torres y abre diagonales con el Alfil de fianchetto.',
      'Busca rupturas con el peón de a o b para debilitar el escudo del rey enemigo.'
    );
  } else {
    attackPlanSteps.push(
      'Completa el desarrollo de tus piezas menores hacia el centro (c4/f4 o c5/f5) y pon tu rey a salvo.',
      'Conecta tus Torres en la primera fila y busca ocupar columnas abiertas.'
    );
  }

  // Add open/semi-open file guidance
  const openFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].filter(
    (f) => detectFileStatus(chess, f, playerColor) === 'open'
  );
  const semiFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].filter(
    (f) => detectFileStatus(chess, f, playerColor) === 'semi'
  );
  if (openFiles.length > 0) {
    attackPlanSteps.push(
      `Columna(s) abierta(s) detectada(s) (${openFiles.join(', ')}): disputa el control doblando Torres.`
    );
  } else if (semiFiles.length > 0) {
    attackPlanSteps.push(
      `Presiona por la columna semiabierta "${semiFiles[0]}" atacando el peón rival retrasado.`
    );
  }

  // 2. Hanging Pieces & Tactical Alerts
  const threatsAndAlerts: string[] = [];
  if (chess.isCheck()) {
    threatsAndAlerts.push('¡Estás en jaque! Prioriza cubrir, capturar al atacante o mover el rey a una casilla segura.');
  }

  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p || p.color !== playerColor || p.type === 'k' || p.type === 'p') continue;
      const sq = `${'abcdefgh'[f]}${8 - r}` as Square;
      const oppAttackers = chess.attackers(sq, oppColor);
      if (oppAttackers.length === 0) continue;

      const myDefenders = chess.attackers(sq, playerColor);
      const minOppVal = Math.min(
        ...oppAttackers.map((aSq) => {
          const ap = chess.get(aSq);
          return ap ? PIECE_VALUES[ap.type] : 10;
        })
      );

      if (myDefenders.length === 0) {
        threatsAndAlerts.push(
          `Pieza colgada: tu ${PIECE_NAMES_ES[p.type]} en ${sq} está atacado y sin defensa.`
        );
      } else if (minOppVal < PIECE_VALUES[p.type]) {
        threatsAndAlerts.push(
          `Amenaza de ganancia: un peón o pieza menor rival ataca a tu ${PIECE_NAMES_ES[p.type]} en ${sq}.`
        );
      }
    }
  }

  // 3. Positional Tips (Bishop pair, undeveloped pieces)
  const positionalTips: string[] = [];
  let bishops = 0;
  let undevelopedMinors = 0;
  const homeRank = playerColor === 'w' ? 7 : 0;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p || p.color !== playerColor) continue;
      if (p.type === 'b') bishops++;
      if ((p.type === 'n' || p.type === 'b') && r === homeRank) {
        undevelopedMinors++;
      }
    }
  }

  if (bishops >= 2) {
    positionalTips.push('Conservas la pareja de alfiles: busca abrir la posición en el centro para potenciarlos.');
  }
  if (undevelopedMinors >= 2 && plyCount >= 6 && !isEndgame) {
    positionalTips.push(`Aún tienes ${undevelopedMinors} piezas menores sin desarrollar en la primera fila; sácalas antes de atacar.`);
  }
  if (threatsAndAlerts.length === 0 && positionalTips.length === 0) {
    positionalTips.push('Tu estructura está sólida. Mejora la pieza menos activa o busca una ruptura de peón oportuna.');
  }

  // 4. Stockfish 19 MultiPV Hint
  const bestLine = topLines[0];
  const bestUci = bestLine?.pvUci[0] || '';
  const bestSan = bestLine?.pvSan[0] || '';
  const turn = chess.turn();
  const evalCp = bestLine ? normalizeScoreToWhiteCp(bestLine.scoreCp, bestLine.mate, turn) : 0;
  const mateW = bestLine && bestLine.mate !== null ? (turn === 'w' ? bestLine.mate : -bestLine.mate) : null;
  const evalLabel = formatEvalLabel(evalCp, mateW);

  let hintLevel1 = 'Calculando la mejor idea táctica de la posición…';
  if (bestUci.length >= 4) {
    const fromSq = bestUci.slice(0, 2) as Square;
    const toSq = bestUci.slice(2, 4);
    const piece = chess.get(fromSq);
    if (piece) {
      const targetWing =
        'abc'.includes(toSq[0])
          ? 'el flanco de dama'
          : 'fgh'.includes(toSq[0])
            ? 'el flanco de rey'
            : 'el centro';
      hintLevel1 = `Pista: observa qué puede lograr tu ${PIECE_NAMES_ES[piece.type]} de ${fromSq} avanzando hacia ${targetWing}.`;
    }
  }

  const hintContinuation = bestLine?.pvSan.slice(0, 5).join(' ') || '';

  return {
    attackPlanTitle,
    attackPlanSteps: attackPlanSteps.slice(0, 3),
    threatsAndAlerts: threatsAndAlerts.slice(0, 3),
    positionalTips: positionalTips.slice(0, 2),
    hintLevel1,
    hintBestMoveSan: bestSan,
    hintBestMoveUci: bestUci,
    hintContinuation,
    evalLabel,
  };
}
