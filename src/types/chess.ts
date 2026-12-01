export type PieceColor = 'w' | 'b';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'forced';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export type BoardTheme = 'emerald' | 'walnut' | 'graphite' | 'slate';

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mate: number | null;
  pvUci: string[];
  pvSan: string[];
  nodes?: number;
  nps?: number;
}

export interface ParsedMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  captured?: string;
  flags: string;
  clock?: string;
}

export interface AnalyzedMove extends ParsedMove {
  evalBeforeCp: number;
  evalAfterCp: number;
  mateBefore: number | null;
  mateAfter: number | null;
  bestMoveUci: string;
  bestMoveSan: string;
  cpLoss: number;
  winPercentBefore: number;
  winPercentAfter: number;
  classification: MoveClassification;
  phase: GamePhase;
  topLines: EngineLine[];
  refutationSan?: string[];
  refutationUci?: string[];
  coachNote: string;
}

export interface ClassificationCounts {
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
}

export interface PhaseStats {
  opening: { whiteAcc: number | null; blackAcc: number | null; moves: number };
  middlegame: { whiteAcc: number | null; blackAcc: number | null; moves: number };
  endgame: { whiteAcc: number | null; blackAcc: number | null; moves: number };
}

export interface GameAnalysisSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  whiteEstElo: number;
  blackEstElo: number;
  whiteCounts: ClassificationCounts;
  blackCounts: ClassificationCounts;
  phases: PhaseStats;
  criticalMoments: AnalyzedMove[];
  openingName: string;
  eco: string;
}

export interface GameHeaders {
  White: string;
  Black: string;
  WhiteElo?: string;
  BlackElo?: string;
  Event?: string;
  Site?: string;
  Date?: string;
  Result?: string;
  ECO?: string;
  Opening?: string;
  TimeControl?: string;
  Termination?: string;
}

export interface ParsedGame {
  headers: GameHeaders;
  moves: ParsedMove[];
  initialFen: string;
  pgn: string;
}

export type PlatformType = 'chesscom' | 'lichess';

export interface RemotePlayerProfile {
  platform: PlatformType;
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  country?: string;
  url: string;
  ratings: {
    rapid?: number;
    blitz?: number;
    bullet?: number;
    daily?: number;
  };
  archives?: string[];
}

export interface RemoteGameItem {
  id: string;
  platform: PlatformType;
  url: string;
  white: { username: string; rating?: number; result?: string };
  black: { username: string; rating?: number; result?: string };
  timeClass: string;
  timeControl: string;
  endTime: number;
  opening?: string;
  eco?: string;
  pgn: string;
  resultLabel: string;
  playerWon: boolean | null; // null for draw
}

export interface ExplorerMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
}

export interface ExplorerResponse {
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMoveStat[];
  opening?: { eco: string; name: string } | null;
}
