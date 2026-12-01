import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Brain,
  CheckCircle2,
  Eye,
  FileText,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Shuffle,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { OPENING_CATALOG, type OpeningCategory } from '../data/openings';
import { BOT_PROFILES, computeBotMove, type BotId } from '../services/botEngine';
import { stockfishEngine } from '../services/stockfishEngine';
import type {
  BoardTheme,
  EngineLine,
  MoveClassification,
  ParsedMove,
  PieceColor,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  DEFAULT_FEN,
  classifyMove,
  getBoardMaterial,
  normalizeScoreToWhiteCp,
  playChessSound,
} from '../utils/chessHelpers';
import { generatePositionalCoachReport } from '../utils/positionalCoach';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { ClassificationBadge } from './ClassificationBadge';
import { EvalBar } from './EvalBar';

interface BotArenaViewProps {
  onSendGameToAnalyzer: (pgn: string, playedAsBlack: boolean) => void;
}

interface ArenaMoveRecord {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  classification?: MoveClassification;
  comment?: string;
}

const OPENING_CATEGORIES: Array<'Todas' | OpeningCategory> = [
  'Todas',
  '1. e4 Abiertas',
  'Defensa Siciliana',
  'Semiabiertas',
  '1. d4 Cerradas',
  'Defensas Indias',
  'Flanco e Irregulares',
];

const LEGEND_BOT_IDS: BotId[] = ['fischer', 'capablanca', 'tal', 'morphy', 'stockfish_max'];

export const BotArenaView: React.FC<BotArenaViewProps> = ({ onSendGameToAnalyzer }) => {
  // Stage: Chess.com-style Lobby -> Dedicated Match Screen
  const [viewMode, setViewMode] = useState<'lobby' | 'match'>('lobby');

  // Lobby Setup State
  const [selectedBot, setSelectedBot] = useState<BotId>('amenadiel');
  const [colorPref, setColorPref] = useState<'w' | 'b' | 'random'>('w');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [trainingMode, setTrainingMode] = useState<boolean>(true);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('emerald');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Amenadiel Opening Encyclopedia State
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>('ruy-lopez-base');
  const [openingSearch, setOpeningSearch] = useState<string>('');
  const [openingCategory, setOpeningCategory] = useState<'Todas' | OpeningCategory>('Todas');

  // Active Match State
  const [fen, setFen] = useState<string>(DEFAULT_FEN);
  const [history, setHistory] = useState<ArenaMoveRecord[]>([]);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [botComment, setBotComment] = useState<string>(BOT_PROFILES.amenadiel.greeting);
  const [botTelemetry, setBotTelemetry] = useState<{ depth?: number; nps?: number }>({});

  // Live Evaluation & Coach State
  const [evalWhiteCp, setEvalWhiteCp] = useState<number>(20);
  const [mateWhite, setMateWhite] = useState<number | null>(null);
  const [playerPreLines, setPlayerPreLines] = useState<EngineLine[]>([]);
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [lastFeedback, setLastFeedback] = useState<{
    classification: MoveClassification;
    san: string;
    bestSan: string;
    cpLoss: number;
    note: string;
  } | null>(null);
  const [theoryDeviation, setTheoryDeviation] = useState<{
    playedSan: string;
    expectedSan: string;
  } | null>(null);

  const botAbortRef = useRef<AbortController | null>(null);
  const coachAbortRef = useRef<AbortController | null>(null);

  const selectedOpening = useMemo(() => {
    if (selectedBot !== 'amenadiel' || selectedOpeningId === 'free') return null;
    return OPENING_CATALOG.find((o) => o.id === selectedOpeningId) || null;
  }, [selectedBot, selectedOpeningId]);

  const openingMovesList = useMemo(
    () => (selectedOpening ? selectedOpening.moves.split(' ') : []),
    [selectedOpening]
  );

  const filteredOpenings = useMemo(() => {
    const q = openingSearch.trim().toLowerCase();
    return OPENING_CATALOG.filter((o) => {
      if (openingCategory !== 'Todas' && o.category !== openingCategory) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.eco.toLowerCase().includes(q) ||
        o.summary.toLowerCase().includes(q)
      );
    });
  }, [openingSearch, openingCategory]);

  const chessInstance = useMemo(() => new Chess(fen), [fen]);
  const turn = chessInstance.turn();
  const isGameOver = chessInstance.isGameOver();
  const isPlayerTurn = viewMode === 'match' && !isGameOver && turn === playerColor;
  const flipped = playerColor === 'b';

  const gameResultInfo = useMemo(() => {
    if (!isGameOver) return null;
    if (chessInstance.isCheckmate()) {
      const winner = turn === 'w' ? 'Negras' : 'Blancas';
      const playerWon = turn !== playerColor;
      return {
        result: turn === 'w' ? '0-1' : '1-0',
        label: playerWon
          ? `¡Victoria por jaque mate! Ganaste con ${winner}.`
          : `Jaque mate. Ganan las ${winner}.`,
      };
    }
    return {
      result: '1/2-1/2',
      label: 'Partida finalizada en tablas.',
    };
  }, [isGameOver, chessInstance, turn, playerColor]);

  // Opening Theory Progress Tracker (when Amenadiel trains a chosen opening)
  const theoryStatus = useMemo(() => {
    if (selectedBot !== 'amenadiel' || !selectedOpening || openingMovesList.length === 0) {
      return null;
    }
    let matchedCount = 0;
    for (let i = 0; i < Math.min(history.length, openingMovesList.length); i++) {
      if (history[i].san === openingMovesList[i]) {
        matchedCount++;
      } else {
        break;
      }
    }
    const stillInBook = matchedCount === history.length && matchedCount < openingMovesList.length;
    const completedBook = matchedCount === openingMovesList.length;
    const expectedNextSan = stillInBook ? openingMovesList[matchedCount] : null;
    return {
      matchedCount,
      totalCount: openingMovesList.length,
      stillInBook,
      completedBook,
      expectedNextSan,
    };
  }, [selectedBot, selectedOpening, openingMovesList, history]);

  const launchMatch = useCallback(
    (overrideBot?: BotId) => {
      botAbortRef.current?.abort();
      coachAbortRef.current?.abort();
      stockfishEngine.stopCurrent();

      const bot = overrideBot ?? selectedBot;
      const opening =
        bot === 'amenadiel' && selectedOpeningId !== 'free'
          ? OPENING_CATALOG.find((o) => o.id === selectedOpeningId) || null
          : null;

      let resolvedColor: PieceColor;
      if (opening) {
        resolvedColor = opening.side;
      } else if (colorPref === 'random') {
        resolvedColor = Math.random() < 0.5 ? 'w' : 'b';
      } else {
        resolvedColor = colorPref;
      }

      setPlayerColor(resolvedColor);
      setFen(DEFAULT_FEN);
      setHistory([]);
      setBotThinking(false);
      setHintTier(0);
      setLastFeedback(null);
      setTheoryDeviation(null);
      setPlayerPreLines([]);
      setEvalWhiteCp(20);
      setMateWhite(null);
      setBotTelemetry({});
      setBotComment(
        opening
          ? `Practicaremos ${opening.eco} · ${opening.name}. ${opening.summary}`
          : BOT_PROFILES[bot].greeting
      );
      setViewMode('match');
    },
    [selectedBot, selectedOpeningId, colorPref]
  );

  const exitMatchToLobby = () => {
    botAbortRef.current?.abort();
    coachAbortRef.current?.abort();
    stockfishEngine.stopCurrent();
    setBotThinking(false);
    setViewMode('lobby');
  };

  // Trigger Bot Turn automatically inside Dedicated Match View
  useEffect(() => {
    if (viewMode !== 'match' || isGameOver || turn === playerColor) return;

    botAbortRef.current?.abort();
    const controller = new AbortController();
    botAbortRef.current = controller;

    setBotThinking(true);
    setHintTier(0);

    const timer = window.setTimeout(async () => {
      try {
        const sanHistory = history.map((h) => h.san);
        const res = await computeBotMove({
          botId: selectedBot,
          fen,
          sanHistory,
          openingMoves: selectedBot === 'amenadiel' ? openingMovesList : undefined,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const nextChess = new Chess(fen);
        const moved = nextChess.move({
          from: res.from,
          to: res.to,
          promotion: res.promotion || 'q',
        });
        if (!moved) return;

        if (moved.san.includes('#')) playChessSound('end', soundEnabled);
        else if (moved.san.includes('+')) playChessSound('check', soundEnabled);
        else if (moved.isKingsideCastle() || moved.isQueensideCastle())
          playChessSound('castle', soundEnabled);
        else if (moved.captured) playChessSound('capture', soundEnabled);
        else playChessSound('move', soundEnabled);

        const nextRecord: ArenaMoveRecord = {
          ply: history.length + 1,
          moveNumber: Math.floor(history.length / 2) + 1,
          color: moved.color,
          san: moved.san,
          uci: res.uci,
          from: moved.from,
          to: moved.to,
          fenBefore: fen,
          fenAfter: nextChess.fen(),
          comment: res.commentary,
        };

        setHistory((prev) => [...prev, nextRecord]);
        setFen(nextChess.fen());
        setBotComment(res.commentary);
        setBotTelemetry({ depth: res.depth, nps: res.nps });
        setEvalWhiteCp(res.evalWhiteCp);
        setMateWhite(res.mateWhite);
        setBotThinking(false);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setBotThinking(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [viewMode, fen, turn, playerColor, isGameOver, selectedBot, history, openingMovesList, soundEnabled]);

  // Evaluate player's turn position in Training Mode for live Attack Plan & Hints
  useEffect(() => {
    if (viewMode !== 'match' || !trainingMode || !isPlayerTurn || botThinking) return;

    coachAbortRef.current?.abort();
    const controller = new AbortController();
    coachAbortRef.current = controller;

    const timer = window.setTimeout(async () => {
      try {
        const res = await stockfishEngine.evaluatePosition(
          fen,
          13,
          3,
          (lines) => {
            if (!controller.signal.aborted) {
              setPlayerPreLines(lines);
            }
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setPlayerPreLines(res.lines);
          setEvalWhiteCp(res.evalWhiteCp);
          setMateWhite(res.mateWhite);
        }
      } catch {
        // ignore abort
      }
    }, 90);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [viewMode, fen, trainingMode, isPlayerTurn, botThinking]);

  const coachReport = useMemo(() => {
    if (viewMode !== 'match' || !trainingMode) return null;
    return generatePositionalCoachReport(fen, playerColor, history.length, playerPreLines);
  }, [viewMode, trainingMode, fen, playerColor, history.length, playerPreLines]);

  const handlePlayerMove = (from: string, to: string, promotion?: string): boolean => {
    if (!isPlayerTurn || botThinking) return false;

    const chess = new Chess(fen);
    try {
      const moved = chess.move({ from, to, promotion: promotion || 'q' });
      if (!moved) return false;

      if (moved.san.includes('#')) playChessSound('end', soundEnabled);
      else if (moved.san.includes('+')) playChessSound('check', soundEnabled);
      else if (moved.isKingsideCastle() || moved.isQueensideCastle())
        playChessSound('castle', soundEnabled);
      else if (moved.captured) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);

      const uci = `${from}${to}${moved.promotion || ''}`;
      const newRecord: ArenaMoveRecord = {
        ply: history.length + 1,
        moveNumber: Math.floor(history.length / 2) + 1,
        color: moved.color,
        san: moved.san,
        uci,
        from: moved.from,
        to: moved.to,
        fenBefore: fen,
        fenAfter: chess.fen(),
      };

      // Check Opening Theory Compliance when training with Amenadiel
      if (selectedBot === 'amenadiel' && theoryStatus?.stillInBook && theoryStatus.expectedNextSan) {
        if (moved.san !== theoryStatus.expectedNextSan) {
          setTheoryDeviation({
            playedSan: moved.san,
            expectedSan: theoryStatus.expectedNextSan,
          });
          setBotComment(
            `Te desviaste de la línea de ${selectedOpening?.name}: jugaste ${moved.san}, pero la teoría recomienda ${theoryStatus.expectedNextSan}. Puedes deshacer para practicarla o seguir jugando.`
          );
        } else {
          setTheoryDeviation(null);
        }
      }

      if (trainingMode && playerPreLines.length > 0) {
        const preBest = playerPreLines[0];
        const preBestUci = preBest?.pvUci[0] || uci;
        const preBestSan = preBest?.pvSan[0] || moved.san;
        const evalBeforeW = normalizeScoreToWhiteCp(preBest.scoreCp, preBest.mate, playerColor);
        const mateBeforeW =
          preBest.mate !== null ? (playerColor === 'w' ? preBest.mate : -preBest.mate) : null;

        const parsedMove: ParsedMove = {
          ...newRecord,
          promotion: moved.promotion,
          captured: moved.captured,
          flags: moved.flags,
        };
        stockfishEngine
          .evaluatePosition(chess.fen(), 10, 1)
          .then((afterRes) => {
            const secGap =
              playerPreLines.length >= 2
                ? Math.abs(
                    normalizeScoreToWhiteCp(
                      playerPreLines[0].scoreCp,
                      playerPreLines[0].mate,
                      playerColor
                    ) -
                      normalizeScoreToWhiteCp(
                        playerPreLines[1].scoreCp,
                        playerPreLines[1].mate,
                        playerColor
                      )
                  )
                : 0;

            const { classification, cpLoss } = classifyMove({
              move: parsedMove,
              isBookMove:
                Boolean(
                  selectedBot === 'amenadiel' &&
                    theoryStatus?.stillInBook &&
                    moved.san === theoryStatus.expectedNextSan
                ) ||
                (history.length < 4 && preBestUci === uci),
              evalBeforeWhiteCp: evalBeforeW,
              evalAfterWhiteCp: afterRes.evalWhiteCp,
              mateBeforeWhite: mateBeforeW,
              mateAfterWhite: afterRes.mateWhite,
              bestMoveUci: preBestUci,
              secondBestGapCp: secGap,
            });

            newRecord.classification = classification;

            let note = '';
            if (classification === 'book') {
              note = `Jugada teórica exacta (${moved.san}). Sigues el esquema principal de la apertura.`;
            } else if (classification === 'brilliant') {
              note = `¡Sacrificio brillante! ${moved.san} crea problemas tácticos concretos.`;
            } else if (classification === 'best' || classification === 'great') {
              note = `¡Exacto! ${moved.san} mantiene el plan óptimo de ataque y defensa.`;
            } else if (classification === 'excellent' || classification === 'good') {
              note = `Buena decisión. ${preBestSan !== moved.san ? `También existía ${preBestSan}.` : ''}`;
            } else if (classification === 'inaccuracy') {
              note = `Imprecisión (-${(cpLoss / 100).toFixed(1)}). ${preBestSan} era más precisa para tu plan.`;
            } else {
              note = `Cuidado: ${moved.san} cede ventaja importante (-${(cpLoss / 100).toFixed(1)}). ${preBestSan} protegía mejor la posición.`;
            }

            setLastFeedback({
              classification,
              san: moved.san,
              bestSan: preBestSan,
              cpLoss,
              note,
            });
          })
          .catch(() => {});
      }

      setHistory((prev) => [...prev, newRecord]);
      setFen(chess.fen());
      setHintTier(0);
      return true;
    } catch {
      return false;
    }
  };

  const handleUndoPair = () => {
    if (botThinking || history.length === 0) return;
    botAbortRef.current?.abort();
    coachAbortRef.current?.abort();
    stockfishEngine.stopCurrent();

    let targetIdx = history.length - 1;
    while (targetIdx >= 0 && history[targetIdx].color !== playerColor) {
      targetIdx--;
    }
    if (targetIdx < 0) {
      launchMatch();
      return;
    }

    const sliced = history.slice(0, targetIdx);
    const nextFen = sliced.length > 0 ? sliced[sliced.length - 1].fenAfter : DEFAULT_FEN;
    setHistory(sliced);
    setFen(nextFen);
    setLastFeedback(null);
    setTheoryDeviation(null);
    setHintTier(0);
  };

  const handleExportToAnalyzer = () => {
    const botProfile = BOT_PROFILES[selectedBot];
    const whiteName = playerColor === 'w' ? 'Tú' : `${botProfile.name} (${botProfile.elo})`;
    const blackName = playerColor === 'b' ? 'Tú' : `${botProfile.name} (${botProfile.elo})`;
    const resTag = gameResultInfo?.result || '*';
    const moveTokens: string[] = [];
    for (let i = 0; i < history.length; i += 2) {
      const w = history[i];
      const b = history[i + 1];
      moveTokens.push(`${w.moveNumber}. ${w.san}${b ? ` ${b.san}` : ''}`);
    }
    const openingHeader = selectedOpening
      ? `[ECO "${selectedOpening.eco}"]\n[Opening "${selectedOpening.name}"]\n`
      : '';
    const pgn = `[Event "Duelo — Tablero Studio"]\n[White "${whiteName}"]\n[Black "${blackName}"]\n[Result "${resTag}"]\n${openingHeader}\n${moveTokens.join(' ')} ${resTag}`;
    exitMatchToLobby();
    onSendGameToAnalyzer(pgn, playerColor === 'b');
  };

  const hintArrows = useMemo<BoardArrow[]>(() => {
    if (viewMode !== 'match') return [];
    // If Amenadiel is teaching an opening and user requests level 2 hint or deviated
    if (selectedBot === 'amenadiel' && theoryStatus?.stillInBook && theoryStatus.expectedNextSan && hintTier >= 2) {
      try {
        const tmp = new Chess(fen);
        const match = tmp.moves({ verbose: true }).find((m) => m.san === theoryStatus.expectedNextSan);
        if (match) return [{ from: match.from, to: match.to, color: 'emerald' }];
      } catch {
        // fallback to engine hint
      }
    }
    if (!trainingMode || hintTier < 2 || !coachReport?.hintBestMoveUci) return [];
    const uci = coachReport.hintBestMoveUci;
    if (uci.length < 4) return [];
    return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'emerald' }];
  }, [viewMode, selectedBot, theoryStatus, fen, trainingMode, hintTier, coachReport?.hintBestMoveUci]);

  const lastMove = history.length > 0 ? history[history.length - 1] : null;
  const materialDiff = useMemo(() => {
    const m = getBoardMaterial(fen);
    return m.white - m.black;
  }, [fen]);

  const activeProfile = BOT_PROFILES[selectedBot];

  // =========================================================================
  // STAGE 1: CHESS.COM-STYLE LOBBY (SELECT AMENADIEL OPENING OR LEGEND BOT)
  // =========================================================================
  if (viewMode === 'lobby') {
    return (
      <div className="space-y-6">
        {/* Featured Coach Card: Amenadiel + Full Encyclopedia Opening Trainer */}
        <section className="rounded-xl bg-[#211F1C] border border-white/[0.09] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#1B1A17]">
            <button
              type="button"
              onClick={() => setSelectedBot('amenadiel')}
              className="flex items-center gap-4 text-left cursor-pointer group"
            >
              <img
                src={BOT_PROFILES.amenadiel.avatar}
                alt="Retrato de Amenadiel"
                referrerPolicy="no-referrer"
                className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl object-cover shrink-0 border-2 transition-colors ${
                  selectedBot === 'amenadiel'
                    ? 'border-[#81B64C]'
                    : 'border-white/15 group-hover:border-white/30'
                }`}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-display font-bold text-lg sm:text-xl text-[#F3F1EC]">
                    {BOT_PROFILES.amenadiel.name}
                  </h1>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#D9A441]">
                    {BOT_PROFILES.amenadiel.elo}
                  </span>
                </div>
                <p className="text-xs font-medium text-[#95C662]">
                  {BOT_PROFILES.amenadiel.subtitle}
                </p>
                <p className="text-xs text-[#B4B0A8] max-w-2xl leading-relaxed">
                  {BOT_PROFILES.amenadiel.styleSummary}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedBot('amenadiel');
                  launchMatch('amenadiel');
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Entrenar con Amenadiel</span>
              </button>
            </div>
          </div>

          {/* Encyclopedia Opening Selector when Amenadiel is active */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#D9A441] shrink-0" />
                <h2 className="text-xs sm:text-sm font-semibold text-[#F3F1EC]">
                  Biblioteca de Aperturas ({OPENING_CATALOG.length} líneas ECO para practicar)
                </h2>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-3.5 h-3.5 text-[#7D7970] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={openingSearch}
                  onChange={(e) => setOpeningSearch(e.target.value)}
                  placeholder="Buscar apertura o código ECO (ej. Siciliana, C65)…"
                  className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-lg bg-[#161512] border border-white/10 text-xs text-[#F3F1EC] placeholder:text-[#7D7970] focus:outline-none focus:border-[#81B64C]"
                />
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {OPENING_CATEGORIES.map((cat) => {
                const active = openingCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setOpeningCategory(cat)}
                    className={`min-h-[36px] px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#81B64C] text-white'
                        : 'bg-[#1B1A17] text-[#B4B0A8] hover:text-[#F3F1EC] border border-white/[0.07]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Opening Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[290px] overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedBot('amenadiel');
                  setSelectedOpeningId('free');
                }}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  selectedBot === 'amenadiel' && selectedOpeningId === 'free'
                    ? 'bg-[#2B2823] border-[#81B64C]'
                    : 'bg-[#1B1A17] border-white/[0.07] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#F3F1EC]">
                  <span>Modo Libre Guiado</span>
                  <span className="font-mono text-[11px] text-[#95C662]">Todas</span>
                </div>
                <p className="text-[11px] text-[#B4B0A8] mt-1 leading-relaxed">
                  Juega cualquier apertura desde cero con consejos tácticos y planes en vivo.
                </p>
              </button>

              {filteredOpenings.map((op) => {
                const active = selectedBot === 'amenadiel' && selectedOpeningId === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setSelectedBot('amenadiel');
                      setSelectedOpeningId(op.id);
                    }}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'bg-[#2B2823] border-[#81B64C]'
                        : 'bg-[#1B1A17] border-white/[0.07] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F3F1EC] truncate">{op.name}</span>
                      <span className="font-mono text-[11px] text-[#D9A441] shrink-0">
                        {op.eco}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#B4B0A8]">
                      <span>{op.side === 'w' ? 'Con Blancas' : 'Con Negras'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono truncate text-[#7D7970]">{op.moves}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Historical Legends & Stockfish Roster */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base sm:text-lg text-[#F3F1EC]">
              Leyendas del Ajedrez y Motor Maestro
            </h2>
            <span className="text-xs text-[#B4B0A8]">
              Elige un rival y abre la mesa de duelo
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {LEGEND_BOT_IDS.map((id) => {
              const bot = BOT_PROFILES[id];
              const active = selectedBot === id;
              return (
                <div
                  key={id}
                  onClick={() => setSelectedBot(id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedBot(id);
                    }
                  }}
                  className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-[#282520] border-[#81B64C]'
                      : 'bg-[#211F1C] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <img
                      src={bot.avatar}
                      alt={`Retrato de ${bot.name}`}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/15 bg-[#161512]"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display font-bold text-sm sm:text-base text-[#F3F1EC] truncate">
                          {bot.name}
                        </h3>
                        <span className="font-mono tabular-nums text-xs font-bold text-[#D9A441] shrink-0">
                          {bot.elo}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#95C662]">{bot.subtitle}</p>
                      <p className="text-xs text-[#B4B0A8] leading-relaxed">{bot.styleSummary}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
                    <span className="text-[11px] text-[#7D7970]">
                      {active ? 'Rival seleccionado' : 'Pulsa para desafiar'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBot(id);
                        launchMatch(id);
                      }}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#81B64C] hover:bg-[#93C75D] text-white'
                          : 'bg-[#2C2925] hover:bg-[#81B64C] text-[#F3F1EC] hover:text-white'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Jugar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Match Configuration Bar */}
        <section className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B4B0A8]">Tus piezas:</span>
              <div className="inline-flex items-center p-1 rounded-lg bg-[#161512] border border-white/10">
                {(
                  [
                    { id: 'w', label: 'Blancas' },
                    { id: 'random', label: 'Aleatorio' },
                    { id: 'b', label: 'Negras' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColorPref(c.id)}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      colorPref === c.id
                        ? 'bg-[#2C2925] text-[#F3F1EC]'
                        : 'text-[#7D7970] hover:text-[#F3F1EC]'
                    }`}
                  >
                    {c.id === 'random' && <Shuffle className="w-3 h-3" />}
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B4B0A8]">Modo:</span>
              <button
                type="button"
                onClick={() => setTrainingMode((v) => !v)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                  trainingMode
                    ? 'bg-[#2B2823] border-[#81B64C]/55 text-[#95C662]'
                    : 'bg-[#161512] border-white/10 text-[#B4B0A8]'
                }`}
              >
                {trainingMode ? 'Asistente Táctico Activo' : 'Torneo Puro (Sin ayudas)'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => launchMatch()}
            className="min-h-[46px] px-6 py-2.5 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Swords className="w-4 h-4" />
            <span>
              Iniciar Partida vs {activeProfile.name}
            </span>
          </button>
        </section>
      </div>
    );
  }

  // =========================================================================
  // STAGE 2: DEDICATED CHESS.COM-STYLE MATCH WINDOW (FULL FOCUS ARENA)
  // =========================================================================
  return (
    <div className="fixed inset-0 z-50 bg-[#161512] overflow-y-auto">
      {/* Dedicated Match Top Bar */}
      <header className="sticky top-0 z-30 bg-[#1B1A17]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-13 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={exitMatchToLobby}
            className="min-h-[38px] inline-flex items-center gap-2 px-3 rounded-lg bg-[#262421] hover:bg-[#312E2B] text-xs font-semibold text-[#F3F1EC] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Bots</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-bold text-sm text-[#F3F1EC] truncate">
              {activeProfile.name}
            </span>
            <span className="font-mono tabular-nums text-xs text-[#D9A441] shrink-0">
              {activeProfile.elo}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setTrainingMode((v) => !v)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                trainingMode
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#262421] text-[#B4B0A8] border border-white/10'
              }`}
            >
              {trainingMode ? 'Asistente ON' : 'Torneo'}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#262421] text-[#B4B0A8] hover:text-[#F3F1EC] cursor-pointer"
              aria-label={soundEnabled ? 'Silenciar' : 'Activar sonido'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1380px] mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-10 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* LEFT COLUMN: OPPONENT BUBBLE + BOARD + CONTROLS */}
        <div className="lg:col-span-7 flex flex-col gap-2.5 sm:gap-3">
          {/* Chess.com-style Opponent Avatar + Live Speech Bubble */}
          <div className="flex items-start gap-3 p-3 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <img
              src={activeProfile.avatar}
              alt={activeProfile.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shrink-0 border border-white/15 bg-[#161512]"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-xs shrink-0 border ${
                      playerColor === 'b'
                        ? 'bg-[#EFECE5] border-white/40'
                        : 'bg-[#2C2925] border-white/30'
                    }`}
                  />
                  <span className="font-display font-bold text-xs sm:text-sm text-[#F3F1EC] truncate">
                    {activeProfile.name}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[#D9A441]">
                    {activeProfile.elo}
                  </span>
                  {botThinking && (
                    <span className="text-[11px] font-medium text-[#95C662]">Pensando…</span>
                  )}
                </div>

                <div className="flex items-center gap-2 font-mono tabular-nums text-xs text-[#B4B0A8] shrink-0">
                  {botTelemetry.depth && <span>p.{botTelemetry.depth}</span>}
                  {((playerColor === 'b' && materialDiff > 0) ||
                    (playerColor === 'w' && materialDiff < 0)) && (
                    <span className="text-[#95C662] font-semibold">
                      +{Math.abs(materialDiff)}
                    </span>
                  )}
                </div>
              </div>

              {/* Speech Bubble */}
              <div className="relative px-3 py-2 rounded-lg bg-[#161512] border border-white/[0.07] text-xs text-[#F3F1EC] leading-relaxed">
                {botComment}
              </div>
            </div>
          </div>

          {/* Game Over Banner */}
          {gameResultInfo && (
            <div className="p-3.5 rounded-xl bg-[#262A21] border border-[#81B64C]/45 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-[#F3F1EC]">{gameResultInfo.label}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportToAnalyzer}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white font-semibold cursor-pointer"
                >
                  Revisar en Analizador / PDF
                </button>
                <button
                  type="button"
                  onClick={() => launchMatch()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#2C2925] hover:bg-[#38342F] text-[#F3F1EC] font-medium cursor-pointer"
                >
                  Revancha
                </button>
              </div>
            </div>
          )}

          {/* EvalBar + Touch-Drag ChessBoard */}
          <div className="flex items-stretch gap-2 sm:gap-3">
            {trainingMode && (
              <EvalBar evalCp={evalWhiteCp} mate={mateWhite} flipped={flipped} />
            )}
            <div className="flex-1 min-w-0 max-w-[600px] mx-auto">
              <ChessBoard
                fen={fen}
                flipped={flipped}
                theme={boardTheme}
                lastMove={lastMove ? { from: lastMove.from, to: lastMove.to } : null}
                classification={trainingMode ? lastMove?.classification ?? null : null}
                arrows={hintArrows}
                interactive={isPlayerTurn && !botThinking}
                onMove={handlePlayerMove}
              />
            </div>
          </div>

          {/* Bottom Player Strip */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-xs shrink-0 border ${
                  playerColor === 'w'
                    ? 'bg-[#EFECE5] border-white/40'
                    : 'bg-[#2C2925] border-white/30'
                }`}
              />
              <span className="font-semibold text-xs sm:text-sm text-[#F3F1EC]">
                Tú ({playerColor === 'w' ? 'Blancas' : 'Negras'})
              </span>
              {isPlayerTurn && !botThinking && (
                <span className="text-xs font-mono text-[#95C662]">Tu turno</span>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums text-xs text-[#95C662]">
              {((playerColor === 'w' && materialDiff > 0) ||
                (playerColor === 'b' && materialDiff < 0)) && (
                <span>+{Math.abs(materialDiff)}</span>
              )}
            </div>
          </div>

          {/* Match Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => launchMatch()}
                className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#2C2925] hover:bg-[#38342F] text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reiniciar</span>
              </button>

              {trainingMode && (
                <button
                  type="button"
                  disabled={botThinking || history.length === 0}
                  onClick={handleUndoPair}
                  className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#2C2925] hover:bg-[#38342F] disabled:opacity-40 text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Deshacer</span>
                </button>
              )}
            </div>

            <select
              value={boardTheme}
              onChange={(e) => setBoardTheme(e.target.value as BoardTheme)}
              aria-label="Tema del tablero"
              className="min-h-[40px] sm:min-h-[36px] bg-[#161512] text-xs text-[#F3F1EC] border border-white/10 rounded-lg px-2.5 focus:outline-none focus:border-[#81B64C] cursor-pointer"
            >
              <option value="emerald">Torneo Clásico</option>
              <option value="walnut">Nogal Maestro</option>
              <option value="graphite">Grafito</option>
              <option value="slate">Pizarra Azul</option>
            </select>
          </div>
        </div>

        {/* RIGHT COLUMN: AMENADIEL OPENING TRAINER + LIVE COACH + MOVES */}
        <div className="lg:col-span-5 space-y-4">
          {/* Opening Trainer Progress Card (when Amenadiel trains an opening) */}
          {selectedBot === 'amenadiel' && selectedOpening && theoryStatus && (
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#D9A441] shrink-0" />
                  <span className="font-display font-bold text-xs sm:text-sm text-[#F3F1EC] truncate">
                    {selectedOpening.eco} · {selectedOpening.name}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-xs text-[#95C662] shrink-0">
                  {theoryStatus.matchedCount}/{theoryStatus.totalCount}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[#161512] overflow-hidden">
                <div
                  className="h-full bg-[#81B64C] transition-all duration-200"
                  style={{
                    width: `${Math.round((theoryStatus.matchedCount / theoryStatus.totalCount) * 100)}%`,
                  }}
                />
              </div>

              <p className="text-xs text-[#B4B0A8] leading-relaxed">{selectedOpening.summary}</p>

              {theoryDeviation && (
                <div className="p-3 rounded-lg bg-[#2A2218] border border-[#D9A441]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#F3DFB4]">
                    Desviación: jugaste <strong>{theoryDeviation.playedSan}</strong> en lugar de{' '}
                    <strong className="font-mono">{theoryDeviation.expectedSan}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={handleUndoPair}
                    className="min-h-[34px] px-3 rounded-md bg-[#D9A441] text-[#161512] font-semibold cursor-pointer"
                  >
                    Reintentar línea
                  </button>
                </div>
              )}

              {theoryStatus.completedBook && (
                <div className="flex items-center gap-2 text-xs text-[#95C662] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>¡Línea principal completada! Ahora jugamos el medio juego con plan táctico.</span>
                </div>
              )}
            </div>
          )}

          {/* Amenadiel Live Tactical Coach & Attack Plan */}
          {trainingMode && coachReport && (
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#95C662]" />
                  <h3 className="font-display font-bold text-sm text-[#F3F1EC]">
                    Entrenador Amenadiel · Plan de Ataque
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded bg-[#161512] border border-white/10 text-[#95C662]">
                  {coachReport.evalLabel}
                </span>
              </div>

              {/* Instant Move Feedback */}
              {lastFeedback && (
                <div className="p-3 rounded-lg bg-[#161512] border border-white/[0.07] space-y-1.5">
                  <div className="flex items-center gap-2">
                    <ClassificationBadge classification={lastFeedback.classification} size="sm" />
                    <span
                      className="text-xs font-bold"
                      style={{
                        color: CLASSIFICATION_META[lastFeedback.classification].color,
                      }}
                    >
                      Tu jugada {lastFeedback.san} ·{' '}
                      {CLASSIFICATION_META[lastFeedback.classification].label}
                    </span>
                  </div>
                  <p className="text-xs text-[#B4B0A8] leading-relaxed">{lastFeedback.note}</p>
                </div>
              )}

              {/* Threats & Hanging Piece Alerts */}
              {coachReport.threatsAndAlerts.length > 0 && (
                <div className="p-3 rounded-lg bg-[#2B1B1A] border border-[#CA3431]/40 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4A5A3]">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Alertas Tácticas Inmediatas</span>
                  </div>
                  <ul className="space-y-1 text-xs text-[#F4D0CE]">
                    {coachReport.threatsAndAlerts.map((alert, i) => (
                      <li key={i} className="leading-relaxed">
                        • {alert}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Attack Plan */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#95C662]">
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>{coachReport.attackPlanTitle}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#D5D1C8]">
                  {coachReport.attackPlanSteps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed flex gap-2">
                      <span className="font-mono text-[#D9A441] shrink-0">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Positional Tips */}
              {coachReport.positionalTips.length > 0 && (
                <div className="pt-2 border-t border-white/[0.07] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#B4B0A8]">
                    Consejos Posicionales
                  </div>
                  {coachReport.positionalTips.map((tip, i) => (
                    <p key={i} className="text-xs text-[#D5D1C8] leading-relaxed">
                      • {tip}
                    </p>
                  ))}
                </div>
              )}

              {/* Progressive 2-Tier Hint Buttons */}
              {isPlayerTurn && !botThinking && (
                <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHintTier((t) => (t < 1 ? 1 : t))}
                      className="min-h-[42px] px-3 rounded-lg bg-[#2A2823] hover:bg-[#35322C] border border-white/10 text-xs font-semibold text-[#D9A441] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Pista de Idea</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHintTier(2)}
                      className="min-h-[42px] px-3 rounded-lg bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/45 text-xs font-semibold text-[#95C662] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Mejor Jugada</span>
                    </button>
                  </div>

                  {hintTier >= 1 && (
                    <div className="p-3 rounded-lg bg-[#161512] border border-[#D9A441]/35 text-xs text-[#F3DFB4] space-y-1">
                      <p>
                        {selectedBot === 'amenadiel' &&
                        theoryStatus?.stillInBook &&
                        theoryStatus.expectedNextSan
                          ? `Teoría de ${selectedOpening?.name}: busca la continuación clásica del esquema.`
                          : coachReport.hintLevel1}
                      </p>
                      {hintTier >= 2 && (
                        <div className="pt-1.5 border-t border-white/10 text-[#95C662] space-y-1">
                          <div>
                            Jugada recomendada:{' '}
                            <strong className="font-mono text-sm">
                              {selectedBot === 'amenadiel' &&
                              theoryStatus?.stillInBook &&
                              theoryStatus.expectedNextSan
                                ? theoryStatus.expectedNextSan
                                : coachReport.hintBestMoveSan}
                            </strong>
                          </div>
                          {coachReport.hintContinuation && !theoryStatus?.stillInBook && (
                            <div className="font-mono text-[11px] text-[#B4B0A8]">
                              Línea: {coachReport.hintContinuation}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!trainingMode && (
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 flex items-center gap-3 text-xs text-[#B4B0A8]">
              <AlertTriangle className="w-4 h-4 text-[#D9A441] shrink-0" />
              <span>
                Modo Torneo Puro activo: las pistas y barra de evaluación están ocultas. Puedes activar el Asistente desde la barra superior en cualquier momento.
              </span>
            </div>
          )}

          {/* Moves List & Analyzer Export */}
          <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] bg-[#1B1A17] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F3F1EC]">
                Jugadas de la Partida ({history.length})
              </span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportToAnalyzer}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Analizar / PDF</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="p-5 text-center text-xs text-[#B4B0A8]">
                Mueve o arrastra una pieza en el tablero para comenzar.
              </div>
            ) : (
              <div className="p-3 max-h-52 overflow-y-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                {Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => {
                  const w = history[i * 2];
                  const b = history[i * 2 + 1];
                  return (
                    <React.Fragment key={i}>
                      <div className="flex items-center gap-1.5 py-0.5 text-[#F3F1EC]">
                        <span className="text-[#7D7970] w-6">{w.moveNumber}.</span>
                        {w.classification && (
                          <ClassificationBadge classification={w.classification} size="xs" />
                        )}
                        <span>{w.san}</span>
                      </div>
                      <div className="flex items-center gap-1.5 py-0.5 text-[#F3F1EC]">
                        {b && (
                          <>
                            {b.classification && (
                              <ClassificationBadge classification={b.classification} size="xs" />
                            )}
                            <span>{b.san}</span>
                          </>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
