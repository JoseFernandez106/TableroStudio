import { Chess, type Square } from 'chess.js';
import type { EngineLine, PieceColor } from '../types/chess';
import { normalizeScoreToWhiteCp } from '../utils/chessHelpers';
import { stockfishEngine } from './stockfishEngine';

export type BotId =
  | 'amenadiel'
  | 'fischer'
  | 'capablanca'
  | 'tal'
  | 'morphy'
  | 'stockfish_max';

export interface BotProfile {
  id: BotId;
  name: string;
  elo: string;
  subtitle: string;
  styleSummary: string;
  avatar: string;
  greeting: string;
  isCoach?: boolean;
}

export const BOT_PROFILES: Record<BotId, BotProfile> = {
  amenadiel: {
    id: 'amenadiel',
    name: 'Amenadiel',
    elo: '2250 Elo',
    subtitle: 'Entrenador de Aperturas y Táctica',
    styleSummary:
      'Guía paso a paso cualquier apertura del repertorio ECO, corrige desviaciones teóricas y explica tu plan de ataque en cada posición.',
    avatar: '/src/assets/images/bot_amenadiel_1796120360147.jpg',
    greeting:
      '«El dominio de una apertura nace de comprender la idea detrás de cada jugada, no de memorizar a ciegas». Elige una variante o juega libre.',
    isCoach: true,
  },
  fischer: {
    id: 'fischer',
    name: 'Bobby Fischer',
    elo: '2785 Elo',
    subtitle: 'Precisión Clásica e Iniciativa Implacable',
    styleSummary:
      'Juega 1.e4, Española, Ataque Sozin, Siciliana Najdorf, India de Rey y Grünfeld. Explota la pareja de alfiles y columnas abiertas sin piedad.',
    avatar: '/src/assets/images/bot_fischer_1796120360302.jpg',
    greeting:
      '«1. e4 — la mejor por experiencia». Cada tiempo perdido en el tablero tendrá consecuencias.',
  },
  capablanca: {
    id: 'capablanca',
    name: 'José Raúl Capablanca',
    elo: '2725 Elo',
    subtitle: 'Claridad Posicional y Técnica de Finales',
    styleSummary:
      'Prefiere 1.d4, Gambito de Dama Declinado, Española Ortodoxa y Caro-Kann. Busca armonía perfecta, profilaxis y finales técnicamente ganados.',
    avatar: '/src/assets/images/bot_capablanca_1796120359918.jpg',
    greeting:
      '«Para mejorar en ajedrez debes estudiar primero el final». Jugaremos con lógica limpia y precisión posicional.',
  },
  tal: {
    id: 'tal',
    name: 'Mikhail Tal',
    elo: '2705 Elo',
    subtitle: 'El Mago de Riga · Sacrificios e Imaginación',
    styleSummary:
      'Ama la Siciliana abierta, Benoni, India de Rey y el Gambito de Rey. Sacrifica material por iniciativa feroz y ataques directos al rey.',
    avatar: '/src/assets/images/bot_tal_1796120361948.jpg',
    greeting:
      '«Debes llevar a tu rival a un bosque oscuro y profundo donde 2+2=5». Protege bien a tu rey.',
  },
  morphy: {
    id: 'morphy',
    name: 'Paul Morphy',
    elo: '2690 Elo',
    subtitle: 'Desarrollo Relámpago y Juego Abierto',
    styleSummary:
      'Maestro de 1.e4 e5, Gambito Evans, Italiana y Escocesa. Abre las columnas centrales al instante y castiga cualquier retraso en el desarrollo.',
    avatar: '/src/assets/images/bot_morphy_1796120361948.jpg',
    greeting:
      '«Ayuda a tus piezas para que ellas te ayuden a ti». Salgamos rápido al centro y abramos líneas.',
  },
  stockfish_max: {
    id: 'stockfish_max',
    name: 'Stockfish 19',
    elo: '3200+ Elo',
    subtitle: 'Motor Neuronal NNUE al Máximo',
    styleSummary:
      'Cálculo táctico y posicional puro sin concesiones humanas. Ideal para testar aperturas, defensas críticas y finales exactos.',
    avatar: '/src/assets/images/bot_stockfish_1796120362119.jpg',
    greeting:
      'Stockfish 19 listo a máxima potencia en tu dispositivo. Encuentra la máxima precisión en cada jugada.',
  },
};

export interface BotMoveResult {
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  commentary: string;
  depth: number;
  nps?: number;
  evalWhiteCp: number;
  mateWhite: number | null;
}

interface BookLine {
  prefix: string;
  choices: Array<{ san: string; note: string }>;
}

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

// Authentic Opening Repertoires for each Historical Legend
const LEGEND_BOOKS: Record<Exclude<BotId, 'amenadiel' | 'stockfish_max'>, BookLine[]> = {
  fischer: [
    { prefix: '', choices: [{ san: 'e4', note: '«1. e4 — la mejor por experiencia». Control inmediato del centro.' }] },
    { prefix: 'e4', choices: [{ san: 'c5', note: 'Siciliana: lucho por la iniciativa asimétrica desde la primera jugada.' }] },
    { prefix: 'd4', choices: [{ san: 'Nf6', note: 'Controlo e4 manteniendo flexibilidad hacia India de Rey o Grünfeld.' }] },
    { prefix: 'd4 Nf6 c4', choices: [{ san: 'g6', note: 'Preparo el fianchetto en g7, base de mi contrajuego dinámico.' }] },
    {
      prefix: 'd4 Nf6 c4 g6 Nc3',
      choices: [
        { san: 'Bg7', note: 'India de Rey: el alfil en g7 presionará todo el tablero.' },
        { san: 'd5', note: 'Defensa Grünfeld: golpe central inmediato para activar mis piezas.' },
      ],
    },
    { prefix: 'd4 Nf6 c4 g6 Nc3 Bg7 e4', choices: [{ san: 'd6', note: 'Contengo e5 y preparo la ruptura ...e5 o ...c5.' }] },
    { prefix: 'e4 e5', choices: [{ san: 'Nf3', note: 'Desarrollo clásico atacando e5 hacia la Española.' }] },
    { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'Bb5', note: 'Apertura Española: presión duradera sobre tu flanco de dama.' }] },
    {
      prefix: 'e4 e5 Nf3 Nc6 Bb5 a6',
      choices: [
        { san: 'Ba4', note: 'Mantengo la tensión sobre el caballo de c6.' },
        { san: 'Bxc6', note: 'Variante del Cambio de Fischer: busco un final con mejor estructura.' },
      ],
    },
    { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', choices: [{ san: 'O-O', note: 'Enroque rápido antes de abrir el centro.' }] },
    { prefix: 'e4 c5', choices: [{ san: 'Nf3', note: 'Siciliana Abierta: busco ataque directo y juego de piezas.' }] },
    { prefix: 'e4 c5 Nf3 d6', choices: [{ san: 'd4', note: 'Ruptura central inmediata.' }] },
    { prefix: 'e4 c5 Nf3 Nc6', choices: [{ san: 'd4', note: 'Abro líneas para mis alfiles y dama.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4', choices: [{ san: 'Nxd4', note: 'Centralizo el caballo con dominio espacial.' }] },
    { prefix: 'e4 c5 Nf3 Nc6 d4 cxd4', choices: [{ san: 'Nxd4', note: 'Caballo dominante en d4.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6', choices: [{ san: 'Nc3', note: 'Desarrollo natural defendiendo e4.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6', choices: [{ san: 'Bc4', note: 'Ataque Fischer-Sozin: apunto directamente hacia f7.' }] },
    {
      prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
      choices: [
        { san: 'Bc4', note: 'Ataque Fischer-Sozin contra tu Najdorf: presión directa sobre e6 y f7.' },
        { san: 'Bg5', note: 'Clavada crítica sobre f6 preparando f4.' },
      ],
    },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', choices: [{ san: 'a6', note: 'Defensa Siciliana Najdorf: controlo b5 y preparo expansión.' }] },
  ],
  capablanca: [
    { prefix: '', choices: [{ san: 'd4', note: '1. d4: busco una partida clara, sólida y de dominio espacial central.' }] },
    { prefix: 'd4', choices: [{ san: 'd5', note: 'Defensa clásica simétrica disputando el centro desde el inicio.' }] },
    { prefix: 'd4 d5', choices: [{ san: 'c4', note: 'Gambito de Dama: presiono tu centro buscando mayoría central.' }] },
    { prefix: 'd4 d5 c4', choices: [{ san: 'e6', note: 'Gambito de Dama Declinado: solidez absoluta en el centro.' }] },
    { prefix: 'd4 d5 c4 e6', choices: [{ san: 'Nc3', note: 'Desarrollo armónico aumentando la presión sobre d5.' }] },
    { prefix: 'd4 d5 c4 e6 Nc3', choices: [{ san: 'Nf6', note: 'Controlo e4 y preparo ...Be7 y enroque.' }] },
    { prefix: 'd4 d5 c4 e6 Nc3 Nf6', choices: [{ san: 'Bg5', note: 'Clavada clásica sobre f6 para mantener iniciativa posicional.' }] },
    { prefix: 'e4', choices: [{ san: 'c6', note: 'Defensa Caro-Kann: estructura sólida con vistas a un final superior.' }] },
    { prefix: 'e4 c6 d4 d5', choices: [{ san: 'Nc3', note: 'Desarrollo firme manteniendo la tensión central.' }] },
    { prefix: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4', choices: [{ san: 'Bf5', note: 'Saco el alfil antes de cerrar la cadena con ...e6.' }] },
    { prefix: 'e4 e5', choices: [{ san: 'Nf3', note: 'Desarrollo clásico.' }] },
    { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'Bb5', note: 'Ruy López: juego posicional limpio y profundo.' }] },
    { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', choices: [{ san: 'Re1', note: 'Defiendo e4 con armonía antes de avanzar en el centro.' }] },
  ],
  tal: [
    { prefix: '', choices: [{ san: 'e4', note: '1. e4: ¡que comience la batalla táctica!' }] },
    { prefix: 'e4', choices: [{ san: 'c5', note: 'Defensa Siciliana: busco complicaciones asimétricas desde el primer lance.' }] },
    { prefix: 'd4', choices: [{ san: 'Nf6', note: 'Preparo esquemas agudos de Benoni o India de Rey.' }] },
    { prefix: 'd4 Nf6 c4', choices: [{ san: 'c5', note: 'Defensa Benoni: sacrifico espacio central por dinamismo puro y columnas.' }] },
    { prefix: 'd4 Nf6 c4 c5 d5', choices: [{ san: 'e6', note: 'Abro la diagonal para mi alfil de rey y preparo ...b5.' }] },
    { prefix: 'e4 e5', choices: [{ san: 'Nf3', note: 'Ataco e5 buscando juego vivo de piezas.' }] },
    { prefix: 'e4 e5 f4', choices: [{ san: 'exf4', note: 'Acepto el reto: ¡el tablero será un campo de batalla!' }] },
    { prefix: 'e4 c5', choices: [{ san: 'Nf3', note: 'Preparo la Siciliana Abierta para atacar tu enroque.' }] },
    { prefix: 'e4 c5 Nf3 d6', choices: [{ san: 'd4', note: 'Abro el tablero de inmediato.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4', choices: [{ san: 'Nxd4', note: 'Piezas activas y diagonales abiertas.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', choices: [{ san: 'Bg5', note: 'La variante más feroz contra la Najdorf: ¡enroque largo y f4!' }] },
    { prefix: 'e4 c6 d4 d5', choices: [{ san: 'e5', note: 'Variante del Avance: gano espacio y prepararé h4-h5 contra tu rey.' }] },
  ],
  morphy: [
    { prefix: '', choices: [{ san: 'e4', note: '1. e4: el camino más rápido para liberar dama y alfil.' }] },
    { prefix: 'e4', choices: [{ san: 'e5', note: 'Juego abierto clásico: ¡a luchar por el centro y el desarrollo!' }] },
    { prefix: 'e4 e5', choices: [{ san: 'Nf3', note: 'Desarrollo con amenaza directa sobre e5.' }] },
    { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'Bc4', note: 'Apertura Italiana: apunto al punto más vulnerable, f7.' }] },
    { prefix: 'e4 e5 Nf3 Nc6 Bc4 Bc5', choices: [{ san: 'b4', note: '¡Gambito Evans! Entrego un peón para ganar dos tiempos y dominar el centro.' }] },
    { prefix: 'e4 e5 Nf3 Nc6 Bc4 Nf6', choices: [{ san: 'd4', note: 'Abro las columnas centrales sin perder un instante.' }] },
    { prefix: 'e4 e5 Nf3 d6', choices: [{ san: 'd4', note: 'Aprovecho tu respuesta pasiva para abrir el centro de inmediato.' }] },
    { prefix: 'e4 c5', choices: [{ san: 'Nf3', note: 'Desarrollo veloz para abrir d4 cuanto antes.' }] },
  ],
};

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

function getLegendBookMove(
  botId: Exclude<BotId, 'amenadiel' | 'stockfish_max'>,
  sanHistory: string[]
): { san: string; note: string } | null {
  const key = sanHistory.join(' ');
  const book = LEGEND_BOOKS[botId];
  const found = book.find((line) => line.prefix === key);
  if (!found || found.choices.length === 0) return null;
  const idx = found.choices.length > 1 && Math.random() < 0.3 ? 1 : 0;
  return found.choices[idx];
}

function scoreCandidateByPersonality(
  botId: BotId,
  fenBefore: string,
  line: EngineLine,
  botColor: PieceColor
): number {
  const uci = line.pvUci[0];
  if (!uci || uci.length < 4) return -9999;

  const baseCp = normalizeScoreToWhiteCp(line.scoreCp, line.mate, botColor);
  let score = botColor === 'w' ? baseCp : -baseCp;
  const oppColor: PieceColor = botColor === 'w' ? 'b' : 'w';

  try {
    const chess = new Chess(fenBefore);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!move) return score;

    const board = chess.board();
    let myBishops = 0;
    let backRankMinors = 0;
    const homeRank = botColor === 'w' ? 7 : 0;

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (!p || p.color !== botColor) continue;
        if (p.type === 'b') myBishops++;
        if ((p.type === 'n' || p.type === 'b') && r === homeRank) backRankMinors++;
      }
    }

    const oppKingSq = findKingSquare(chess, oppColor);
    const destFile = 'abcdefgh'.indexOf(move.to[0]);
    const destRank = parseInt(move.to[1], 10);

    if (botId === 'fischer') {
      if (myBishops >= 2) score += 9;
      if (move.isKingsideCastle()) score += 10;
      if (['e4', 'd4', 'e5', 'd5', 'c4', 'f4'].includes(move.to)) score += 6;
      if (move.piece === 'b' && ['c4', 'b5', 'g5', 'f4', 'g7', 'b3'].includes(move.to)) score += 7;
      if (chess.isCheck()) score += 8;
      if (move.piece === 'r') {
        const fc = move.to[0];
        let pawnOnFile = false;
        for (let r = 1; r <= 8; r++) {
          const p = chess.get(`${fc}${r}` as Square);
          if (p && p.color === botColor && p.type === 'p') pawnOnFile = true;
        }
        if (!pawnOnFile) score += 7;
      }
    } else if (botId === 'capablanca') {
      // Prophylaxis, centralization, clean structure, clinical trades when ahead
      if (move.piece === 'q' && move.captured === 'q' && score >= 40) score += 14;
      if (move.captured && score >= 80) score += 8;
      if (move.isKingsideCastle()) score += 10;
      if (['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(move.to)) score += 6;
      if (move.piece === 'n' && ['d4', 'e5', 'c5', 'f5', 'd5', 'c4'].includes(move.to)) score += 6;
      // Slight penalty for unnecessary pawn weakening in front of castled king
      if (move.piece === 'p' && ['g', 'h', 'f'].includes(move.from[0])) score -= 4;
    } else if (botId === 'tal') {
      // Tactical chaos, sacrifices, king-zone pressure, checks, pawn storms
      if (chess.isCheck()) score += 18;
      const movedVal = PIECE_VALUES[move.piece] || 0;
      const capturedVal = move.captured ? PIECE_VALUES[move.captured] || 0 : 0;
      const oppAtt = chess.attackers(move.to as Square, oppColor);
      if (oppAtt.length > 0 && movedVal - capturedVal >= 2) {
        score += 24; // Tal loves sound/dynamic sacrifices!
      }
      if (oppKingSq) {
        const oppKf = 'abcdefgh'.indexOf(oppKingSq[0]);
        const oppKr = parseInt(oppKingSq[1], 10);
        const distToKing = Math.max(Math.abs(destFile - oppKf), Math.abs(destRank - oppKr));
        if (distToKing <= 2 && move.piece !== 'k') score += 14;
      }
      if (move.piece === 'p' && ['f', 'g', 'h'].includes(move.to[0])) score += 8;
    } else if (botId === 'morphy') {
      // Rapid development, open central files, castling, attacking uncastled king
      score += Math.max(0, 4 - backRankMinors) * 5;
      if (move.isKingsideCastle() || move.isQueensideCastle()) score += 14;
      if (chess.isCheck()) score += 12;
      if (move.piece === 'p' && ['d', 'e'].includes(move.to[0]) && move.captured) score += 10;
      if (move.piece === 'r' && ['d', 'e'].includes(move.to[0])) score += 10;
    }
  } catch {
    // ignore
  }

  return score;
}

export async function computeBotMove(params: {
  botId: BotId;
  fen: string;
  sanHistory: string[];
  openingMoves?: string[];
  signal?: AbortSignal;
}): Promise<BotMoveResult> {
  const { botId, fen, sanHistory, openingMoves, signal } = params;
  const chess = new Chess(fen);
  const botColor = chess.turn();

  // 1. If Amenadiel is teaching a specific Opening from the Encyclopedia
  if (botId === 'amenadiel' && openingMoves && sanHistory.length < openingMoves.length) {
    // Verify history matches the opening up to now
    const matchesTheory = sanHistory.every((s, idx) => s === openingMoves[idx]);
    if (matchesTheory) {
      const targetSan = openingMoves[sanHistory.length];
      const legal = chess.moves({ verbose: true }).find((m) => m.san === targetSan);
      if (legal) {
        const evalRes = await stockfishEngine.evaluatePosition(legal.after, 9, 1, undefined, signal);
        return {
          uci: `${legal.from}${legal.to}${legal.promotion || ''}`,
          san: legal.san,
          from: legal.from,
          to: legal.to,
          promotion: legal.promotion,
          commentary: `Amenadiel (Teoría): juego ${legal.san} siguiendo la variante seleccionada. Fíjate en cómo controla casillas clave.`,
          depth: 9,
          evalWhiteCp: evalRes.evalWhiteCp,
          mateWhite: evalRes.mateWhite,
        };
      }
    }
  }

  // 2. Check Historical Legends' Authentic Opening Repertoires
  if (botId !== 'amenadiel' && botId !== 'stockfish_max') {
    const bookChoice = getLegendBookMove(botId, sanHistory);
    if (bookChoice) {
      const legal = chess.moves({ verbose: true }).find((m) => m.san === bookChoice.san);
      if (legal) {
        const evalRes = await stockfishEngine.evaluatePosition(legal.after, 9, 1, undefined, signal);
        return {
          uci: `${legal.from}${legal.to}${legal.promotion || ''}`,
          san: legal.san,
          from: legal.from,
          to: legal.to,
          promotion: legal.promotion,
          commentary: bookChoice.note,
          depth: 9,
          evalWhiteCp: evalRes.evalWhiteCp,
          mateWhite: evalRes.mateWhite,
        };
      }
    }
  }

  // 3. Engine Search Depth & MultiPV Personality Window
  const searchDepth =
    botId === 'stockfish_max' ? 17 : botId === 'amenadiel' ? 12 : 14;
  const multiPv =
    botId === 'stockfish_max' ? 1 : botId === 'amenadiel' ? 3 : 5;

  const evalRes = await stockfishEngine.evaluatePosition(
    fen,
    searchDepth,
    multiPv,
    undefined,
    signal
  );

  let chosenUci = evalRes.bestMoveUci || evalRes.lines[0]?.pvUci[0] || '';
  let chosenLine = evalRes.lines[0];

  if (botId !== 'stockfish_max' && evalRes.lines.length > 1) {
    const bestLine = evalRes.lines[0];
    const bestScore = normalizeScoreToWhiteCp(bestLine.scoreCp, bestLine.mate, botColor);
    const bestMoverScore = botColor === 'w' ? bestScore : -bestScore;

    // Personality tolerance window: Tal takes daring dynamic lines; Fischer/Capablanca stay ultra-exact; Amenadiel gives instructive play
    const cpTolerance =
      botId === 'tal'
        ? 48
        : botId === 'morphy'
          ? 28
          : botId === 'amenadiel'
            ? 55
            : 18;

    const candidates = evalRes.lines.filter((line) => {
      if (!line.pvUci[0]) return false;
      const s = normalizeScoreToWhiteCp(line.scoreCp, line.mate, botColor);
      const moverS = botColor === 'w' ? s : -s;
      return bestMoverScore - moverS <= cpTolerance;
    });

    if (botId === 'amenadiel' && candidates.length >= 2) {
      // Amenadiel picks a solid top-2 move that creates instructive middlegame plans
      const pickIdx = Math.random() < 0.72 ? 0 : 1;
      chosenLine = candidates[pickIdx];
      chosenUci = chosenLine.pvUci[0];
    } else if (candidates.length > 0) {
      let bestPersonaScore = -Infinity;
      for (const cand of candidates) {
        const ps = scoreCandidateByPersonality(botId, fen, cand, botColor);
        if (ps > bestPersonaScore) {
          bestPersonaScore = ps;
          chosenLine = cand;
          chosenUci = cand.pvUci[0];
        }
      }
    }
  }

  if (!chosenUci || chosenUci.length < 4) {
    const fallback = chess.moves({ verbose: true })[0];
    if (!fallback) throw new Error('No hay jugadas legales disponibles.');
    chosenUci = `${fallback.from}${fallback.to}${fallback.promotion || ''}`;
  }

  const from = chosenUci.slice(0, 2);
  const to = chosenUci.slice(2, 4);
  const promotion = chosenUci.length > 4 ? chosenUci[4] : undefined;

  const played = chess.move({ from, to, promotion });
  if (!played) throw new Error('Error ejecutando la jugada del bot.');

  const afterCp = chosenLine
    ? normalizeScoreToWhiteCp(chosenLine.scoreCp, chosenLine.mate, botColor)
    : evalRes.evalWhiteCp;
  const afterMate =
    chosenLine && chosenLine.mate !== null
      ? botColor === 'w'
        ? chosenLine.mate
        : -chosenLine.mate
      : evalRes.mateWhite;

  // Dynamic Chess.com-style personality speech bubble
  const commentary = buildBotSpeechBubble(botId, played, chess, afterMate, chosenLine?.depth || searchDepth);

  return {
    uci: chosenUci,
    san: played.san,
    from: played.from,
    to: played.to,
    promotion: played.promotion,
    commentary,
    depth: chosenLine?.depth || searchDepth,
    nps: chosenLine?.nps,
    evalWhiteCp: afterCp,
    mateWhite: afterMate,
  };
}

function buildBotSpeechBubble(
  botId: BotId,
  played: { san: string; piece: string; captured?: string; isKingsideCastle: () => boolean; isQueensideCastle: () => boolean },
  chessAfter: Chess,
  afterMate: number | null,
  depth: number
): string {
  if (chessAfter.isCheckmate()) {
    if (botId === 'tal') return '¡Jaque mate! A veces basta con seguir la intuición hasta el rey enemigo.';
    if (botId === 'capablanca') return 'Jaque mate. La ventaja acumulada ha encontrado su desenlace natural.';
    if (botId === 'morphy') return '¡Jaque mate! El desarrollo rápido y las líneas abiertas deciden la partida.';
    if (botId === 'amenadiel') return 'Jaque mate. Revisa en el analizador en qué momento se abrió tu defensa para aprender de esta partida.';
    if (botId === 'fischer') return 'Jaque mate. La coordinación de piezas y la iniciativa no dejaron escapatoria.';
    return 'Jaque mate forzado calculado por Stockfish 19.';
  }

  if (botId === 'amenadiel') {
    if (chessAfter.isCheck()) return `Juego ${played.san} con jaque. Observa cómo puedes defenderte ganando actividad.`;
    if (played.captured) return `Capturo con ${played.san}. Analiza si el cambio favorece mi estructura o abre líneas para ti.`;
    return `Juego ${played.san}. Revisa mi panel lateral para ver tu plan de ataque actualizado y las amenazas activas.`;
  }

  if (botId === 'tal') {
    if (chessAfter.isCheck()) return `¡${played.san}+! Cuando el rey enemigo está expuesto, cada jaque alimenta el ataque.`;
    if (played.captured) return `${played.san}: sacrifico la calma por una posición llena de dinamismo y fuego táctico.`;
    return `${played.san}: mis piezas apuntan hacia tu rey. Veamos si encuentras la defensa exacta.`;
  }

  if (botId === 'capablanca') {
    if (played.captured && played.piece === 'q') return `${played.san}: simplifico hacia un final donde la técnica manda.`;
    if (played.isKingsideCastle() || played.isQueensideCastle()) return `${played.san}: orden primero. Rey seguro y torres listas para entrar en juego.`;
    return `${played.san}: cada pieza mejora su armonía sin crear debilidades en mi estructura.`;
  }

  if (botId === 'morphy') {
    if (chessAfter.isCheck()) return `¡${played.san}+! Cada jugada debe golpear o desarrollar con ganancia de tiempo.`;
    if (played.isKingsideCastle() || played.isQueensideCastle()) return `${played.san}: pongo el rey a salvo y traigo la torre al centro al instante.`;
    return `${played.san}: acelero el desarrollo y busco abrir columnas hacia tu posición.`;
  }

  if (botId === 'fischer') {
    if (chessAfter.isCheck()) return `${played.san}: golpe táctico con jaque para mantener la iniciativa bajo control.`;
    if (played.piece === 'b') return `${played.san}: ubico el alfil en una diagonal activa presionando tus puntos débiles.`;
    if (played.piece === 'r') return `${played.san}: tomo la columna clave para infiltrarme en campo enemigo.`;
    return `${played.san}: precisión máxima manteniendo la presión en ambos flancos.`;
  }

  if (afterMate !== null) {
    return `${played.san}: secuencia forzada hacia mate en ${Math.abs(afterMate)} jugadas.`;
  }
  return `${played.san}: línea óptima Stockfish 19 (Prof. ${depth}).`;
}
