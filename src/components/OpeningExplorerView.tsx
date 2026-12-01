import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { BookOpen, Cpu, FlipVertical2, RotateCcw } from 'lucide-react';
import { fetchOpeningExplorer } from '../services/platformApi';
import { stockfishEngine } from '../services/stockfishEngine';
import type { EngineLine, ExplorerResponse } from '../types/chess';
import {
  DEFAULT_FEN,
  formatEvalLabel,
  normalizeScoreToWhiteCp,
} from '../utils/chessHelpers';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { EvalBar } from './EvalBar';

export const OpeningExplorerView: React.FC = () => {
  const [fen, setFen] = useState<string>(DEFAULT_FEN);
  const [fenInput, setFenInput] = useState<string>(DEFAULT_FEN);
  const [fenError, setFenError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [historyFens, setHistoryFens] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);

  const [lines, setLines] = useState<EngineLine[]>([]);
  const [thinking, setThinking] = useState<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);

  const [database, setDatabase] = useState<'masters' | 'lichess'>('masters');
  const [explorerData, setExplorerData] = useState<ExplorerResponse | null>(null);
  const [explorerLoading, setExplorerLoading] = useState<boolean>(false);
  const [explorerError, setExplorerError] = useState<string | null>(null);

  useEffect(() => {
    setFenInput(fen);
  }, [fen]);

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setThinking(true);
      try {
        const res = await stockfishEngine.evaluatePosition(
          fen,
          15,
          3,
          (progressLines) => {
            if (!controller.signal.aborted) setLines(progressLines);
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setLines(res.lines);
          setThinking(false);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setThinking(false);
      }
    }, 100);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fen]);

  useEffect(() => {
    let cancelled = false;
    setExplorerLoading(true);
    setExplorerError(null);

    fetchOpeningExplorer(fen, database)
      .then((data) => {
        if (!cancelled) {
          setExplorerData(data);
          setExplorerLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setExplorerError((err as Error).message);
          setExplorerLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fen, database]);

  const handleBoardMove = (from: string, to: string, promotion?: string): boolean => {
    const chess = new Chess(fen);
    try {
      const m = chess.move({ from, to, promotion: promotion || 'q' });
      if (!m) return false;
      setHistoryFens((prev) => [...prev, fen]);
      setLastMove({ from, to });
      setFen(chess.fen());
      return true;
    } catch {
      return false;
    }
  };

  const handleExplorerMoveClick = (uci: string) => {
    if (uci.length < 4) return;
    handleBoardMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const test = new Chess(fenInput.trim());
      setFenError(null);
      setHistoryFens((prev) => [...prev, fen]);
      setLastMove(null);
      setFen(test.fen());
    } catch {
      setFenError('FEN inválido. Verifica las piezas, turno y enroques.');
    }
  };

  const { evalCp, mate } = useMemo(() => {
    const turn = new Chess(fen).turn();
    const top = lines[0];
    if (!top) return { evalCp: 18, mate: null };
    return {
      evalCp: normalizeScoreToWhiteCp(top.scoreCp, top.mate, turn),
      mate: top.mate !== null ? (turn === 'w' ? top.mate : -top.mate) : null,
    };
  }, [fen, lines]);

  const arrows = useMemo<BoardArrow[]>(() => {
    const uci = lines[0]?.pvUci[0];
    if (!uci || uci.length < 4) return [];
    return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'emerald' }];
  }, [lines]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
      <div className="lg:col-span-6 flex flex-col gap-3">
        <div className="flex items-stretch gap-2 sm:gap-3">
          <EvalBar evalCp={evalCp} mate={mate} flipped={flipped} />
          <div className="flex-1 max-w-[560px] mx-auto">
            <ChessBoard
              fen={fen}
              flipped={flipped}
              theme="graphite"
              lastMove={lastMove}
              arrows={arrows}
              interactive={true}
              onMove={handleBoardMove}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#211F1C] border border-white/[0.08]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={historyFens.length === 0}
              onClick={() => {
                if (historyFens.length === 0) return;
                const prev = historyFens[historyFens.length - 1];
                setHistoryFens((h) => h.slice(0, -1));
                setLastMove(null);
                setFen(prev);
              }}
              className="min-h-[42px] sm:min-h-[36px] px-3.5 rounded-md bg-[#2C2925] hover:bg-[#38342F] disabled:opacity-40 text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
            >
              Retroceder
            </button>
            <button
              type="button"
              onClick={() => {
                setHistoryFens([]);
                setLastMove(null);
                setFen(DEFAULT_FEN);
              }}
              className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-md bg-[#2C2925] hover:bg-[#38342F] text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Inicial</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-md bg-[#2C2925] hover:bg-[#38342F] text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
            <span>Voltear</span>
          </button>
        </div>
      </div>

      <div className="lg:col-span-6 space-y-4">
        <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-3">
          <h2 className="font-display font-bold text-base text-[#F3F1EC]">
            Editor y Explorador de Posición (FEN)
          </h2>
          <form onSubmit={handleLoadFen} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              aria-label="Cadena FEN"
              className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-[#161512] border border-white/12 font-mono text-xs text-[#F3F1EC] focus:outline-none focus:border-[#81B64C]"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Cargar FEN
            </button>
          </form>
          {fenError && <p className="text-xs text-[#F4A5A3]">{fenError}</p>}
        </div>

        <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#F3F1EC]">
              <Cpu className="w-4 h-4 text-[#95C662]" />
              <span>Stockfish 19 · Análisis MultiPV (3 Líneas)</span>
            </div>
            {thinking && <span className="text-[#95C662]">Calculando…</span>}
          </div>

          <div className="divide-y divide-white/[0.06]">
            {lines.map((line) => {
              const turn = new Chess(fen).turn();
              const cpW = normalizeScoreToWhiteCp(line.scoreCp, line.mate, turn);
              const mateW = line.mate !== null ? (turn === 'w' ? line.mate : -line.mate) : null;
              return (
                <div key={line.multipv} className="py-2 flex items-center gap-3 text-xs">
                  <span className="font-mono tabular-nums font-bold w-14 text-center py-0.5 rounded bg-[#161512] border border-white/10 text-[#95C662] shrink-0">
                    {formatEvalLabel(cpW, mateW)}
                  </span>
                  <span className="font-mono text-[#F3F1EC] truncate flex-1">
                    {line.pvSan.slice(0, 7).join(' ')}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[#7D7970]">
                    p.{line.depth}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] overflow-hidden">
          <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#1B1A17]">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 text-[#D9A441] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-[#F3F1EC] truncate">
                  Base de Aperturas ({explorerData?.opening?.eco || 'ECO'})
                </h3>
                <p className="text-[11px] text-[#B4B0A8] truncate">
                  {explorerData?.opening?.name || 'Mueve piezas en el tablero para explorar teoría'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-md bg-[#161512] border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setDatabase('masters')}
                className={`min-h-[34px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                  database === 'masters'
                    ? 'bg-[#2B2823] text-[#95C662]'
                    : 'text-[#B4B0A8] hover:text-[#F3F1EC]'
                }`}
              >
                Maestros
              </button>
              <button
                type="button"
                onClick={() => setDatabase('lichess')}
                className={`min-h-[34px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                  database === 'lichess'
                    ? 'bg-[#2B2823] text-[#95C662]'
                    : 'text-[#B4B0A8] hover:text-[#F3F1EC]'
                }`}
              >
                Comunidad
              </button>
            </div>
          </div>

          {explorerLoading ? (
            <div className="p-6 text-center text-xs text-[#B4B0A8]">
              Consultando estadísticas de aperturas…
            </div>
          ) : explorerError ? (
            <div className="p-6 text-center text-xs text-[#B4B0A8]">{explorerError}</div>
          ) : !explorerData || explorerData.moves.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#B4B0A8]">
              Sin partidas registradas en esta posición de apertura.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {explorerData.moves.map((m) => {
                const total = m.white + m.draws + m.black;
                const wPct = total > 0 ? Math.round((m.white / total) * 100) : 0;
                const dPct = total > 0 ? Math.round((m.draws / total) * 100) : 0;
                const bPct = Math.max(0, 100 - wPct - dPct);

                return (
                  <button
                    key={m.uci}
                    type="button"
                    onClick={() => handleExplorerMoveClick(m.uci)}
                    className="w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                  >
                    <span className="font-mono font-semibold text-xs text-[#F3F1EC] w-14 shrink-0">
                      {m.san}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#B4B0A8] w-20 shrink-0">
                      {total.toLocaleString('es-ES')} part.
                    </span>
                    <div className="flex-1 h-4 rounded overflow-hidden flex text-[10px] font-mono font-semibold">
                      {wPct > 0 && (
                        <div
                          className="bg-[#EFECE5] text-[#1E1D1A] flex items-center justify-center"
                          style={{ width: `${wPct}%` }}
                        >
                          {wPct >= 14 ? `${wPct}%` : ''}
                        </div>
                      )}
                      {dPct > 0 && (
                        <div
                          className="bg-[#7D7970] text-white flex items-center justify-center"
                          style={{ width: `${dPct}%` }}
                        >
                          {dPct >= 14 ? `${dPct}%` : ''}
                        </div>
                      )}
                      {bPct > 0 && (
                        <div
                          className="bg-[#2C2925] text-[#F3F1EC] flex items-center justify-center border-l border-white/10"
                          style={{ width: `${bPct}%` }}
                        >
                          {bPct >= 14 ? `${bPct}%` : ''}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
