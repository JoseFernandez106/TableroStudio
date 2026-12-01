import { Chess } from 'chess.js';
import type { AnalyzedMove, EngineLine, ParsedMove, PieceColor } from '../types/chess';
import {
  buildCoachNote,
  classifyMove,
  detectGamePhase,
  detectOpeningFromMoves,
  normalizeScoreToWhiteCp,
  uciListToSan,
} from '../utils/chessHelpers';

interface PositionEvalResult {
  lines: EngineLine[];
  bestMoveUci: string;
  evalWhiteCp: number;
  mateWhite: number | null;
}

const MAX_CACHE_ENTRIES = 600;

class StockfishService {
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private listeners: Set<(line: string) => void> = new Set();
  private currentMultiPv = 1;
  private activeQueue: Promise<unknown> = Promise.resolve();
  private evalCache: Map<string, { depth: number; multiPv: number; result: PositionEvalResult }> =
    new Map();

  private ensureWorker(): Promise<void> {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = worker;

        let uciReady = false;
        const onInitMsg = (e: MessageEvent<string>) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data);
          this.listeners.forEach((cb) => cb(line));

          if (line === 'uciok' && !uciReady) {
            uciReady = true;
            // Allocate 32 MB transposition table for significantly faster repeated search
            worker.postMessage('setoption name Hash value 32');
            worker.postMessage('isready');
          } else if (line === 'readyok' && uciReady) {
            worker.removeEventListener('message', onInitMsg);
            worker.addEventListener('message', (ev: MessageEvent<string>) => {
              const msg = typeof ev.data === 'string' ? ev.data : String(ev.data);
              this.listeners.forEach((cb) => cb(msg));
            });
            resolve();
          }
        };

        worker.addEventListener('message', onInitMsg);
        worker.addEventListener('error', (err) => {
          this.initPromise = null;
          reject(new Error(`Error iniciando Stockfish 19 WASM: ${err.message}`));
        });

        worker.postMessage('uci');
      } catch (err) {
        this.initPromise = null;
        reject(err);
      }
    });

    return this.initPromise;
  }

  public stopCurrent(): void {
    if (this.worker) {
      this.worker.postMessage('stop');
    }
  }

  private getCached(fen: string, depth: number, multiPv: number): PositionEvalResult | null {
    const entry = this.evalCache.get(fen);
    if (!entry) return null;
    if (entry.depth >= depth && entry.multiPv >= multiPv) {
      return {
        ...entry.result,
        lines: entry.result.lines.slice(0, multiPv),
      };
    }
    return null;
  }

  private setCached(
    fen: string,
    depth: number,
    multiPv: number,
    result: PositionEvalResult
  ): void {
    const existing = this.evalCache.get(fen);
    if (existing && existing.depth > depth && existing.multiPv >= multiPv) {
      return;
    }
    if (this.evalCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.evalCache.keys().next().value;
      if (oldestKey) this.evalCache.delete(oldestKey);
    }
    this.evalCache.set(fen, { depth, multiPv, result });
  }

  private sendAndWaitReady(multiPv: number): Promise<void> {
    return new Promise((resolve) => {
      if (!this.worker) {
        resolve();
        return;
      }

      if (this.currentMultiPv !== multiPv) {
        this.worker.postMessage(`setoption name MultiPV value ${multiPv}`);
        this.currentMultiPv = multiPv;
      }

      const onMsg = (line: string) => {
        if (line === 'readyok') {
          this.listeners.delete(onMsg);
          resolve();
        }
      };
      this.listeners.add(onMsg);
      this.worker.postMessage('isready');
    });
  }

  /**
   * Evaluate a single FEN position sequentially with caching & transposition reuse.
   */
  public evaluatePosition(
    fen: string,
    depth: number,
    multiPv = 3,
    onProgress?: (lines: EngineLine[]) => void,
    signal?: AbortSignal
  ): Promise<PositionEvalResult> {
    const chess = new Chess(fen);
    const turn = chess.turn() as PieceColor;
    if (chess.isCheckmate()) {
      const winnerIsWhite = turn === 'b';
      return Promise.resolve({
        lines: [],
        bestMoveUci: '',
        evalWhiteCp: winnerIsWhite ? 10000 : -10000,
        mateWhite: winnerIsWhite ? 0 : -0,
      });
    }
    if (chess.isDraw()) {
      return Promise.resolve({
        lines: [],
        bestMoveUci: '',
        evalWhiteCp: 0,
        mateWhite: null,
      });
    }

    const cached = this.getCached(fen, depth, multiPv);
    if (cached) {
      if (onProgress && cached.lines.length > 0) {
        onProgress(cached.lines);
      }
      return Promise.resolve(cached);
    }

    const runTask = async (): Promise<PositionEvalResult> => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const recheck = this.getCached(fen, depth, multiPv);
      if (recheck) {
        if (onProgress && recheck.lines.length > 0) onProgress(recheck.lines);
        return recheck;
      }

      await this.ensureWorker();
      if (!this.worker) throw new Error('Stockfish worker no disponible');

      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      await this.sendAndWaitReady(multiPv);

      return new Promise<PositionEvalResult>((resolve, reject) => {
        if (!this.worker) return reject(new Error('Worker perdido'));
        if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));

        const linesMap = new Map<number, EngineLine>();
        let settled = false;

        const cleanup = () => {
          this.listeners.delete(onLine);
          if (signal) signal.removeEventListener('abort', onAbort);
        };

        const buildResult = (bestMoveUci: string): PositionEvalResult => {
          const sortedLines = Array.from(linesMap.values()).sort((a, b) => a.multipv - b.multipv);
          const top = sortedLines[0];
          const evalWhiteCp = top
            ? normalizeScoreToWhiteCp(top.scoreCp, top.mate, turn)
            : 0;
          const mateWhite =
            top && top.mate !== null ? (turn === 'w' ? top.mate : -top.mate) : null;

          return {
            lines: sortedLines,
            bestMoveUci: bestMoveUci || (top?.pvUci[0] ?? ''),
            evalWhiteCp,
            mateWhite,
          };
        };

        const onAbort = () => {
          if (settled) return;
          settled = true;
          this.worker?.postMessage('stop');
          cleanup();
          reject(new DOMException('Aborted', 'AbortError'));
        };

        if (signal) {
          signal.addEventListener('abort', onAbort);
        }

        const onLine = (line: string) => {
          if (settled) return;

          if (line.startsWith('info ') && line.includes(' pv ')) {
            const depthMatch = line.match(/\bdepth\s+(\d+)/);
            const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
            const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
            const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
            const nodesMatch = line.match(/\bnodes\s+(\d+)/);
            const npsMatch = line.match(/\bnps\s+(\d+)/);
            const pvMatch = line.match(/\bpv\s+(.+)$/);

            if (!pvMatch) return;
            const parsedDepth = depthMatch ? parseInt(depthMatch[1], 10) : depth;
            const mpv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
            const scoreCp = cpMatch ? parseInt(cpMatch[1], 10) : null;
            const mate = mateMatch ? parseInt(mateMatch[1], 10) : null;
            const nodes = nodesMatch ? parseInt(nodesMatch[1], 10) : undefined;
            const nps = npsMatch ? parseInt(npsMatch[1], 10) : undefined;
            const pvUci = pvMatch[1].trim().split(/\s+/).slice(0, 8);
            const pvSan = uciListToSan(fen, pvUci);

            linesMap.set(mpv, {
              multipv: mpv,
              depth: parsedDepth,
              scoreCp,
              mate,
              pvUci,
              pvSan,
              nodes,
              nps,
            });

            if (onProgress && parsedDepth >= 4) {
              onProgress(Array.from(linesMap.values()).sort((a, b) => a.multipv - b.multipv));
            }
          } else if (line.startsWith('bestmove ')) {
            settled = true;
            cleanup();
            const bestMatch = line.match(/^bestmove\s+(\S+)/);
            const bestMoveUci = bestMatch && bestMatch[1] !== '(none)' ? bestMatch[1] : '';
            const res = buildResult(bestMoveUci);
            this.setCached(fen, depth, multiPv, res);
            resolve(res);
          }
        };

        this.listeners.add(onLine);
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(`go depth ${depth}`);
      });
    };

    const next = this.activeQueue.then(runTask, runTask);
    this.activeQueue = next.catch(() => {});
    return next;
  }

  /**
   * Fast & accurate Chess.com-style full-game review:
   * - Reuses post-move evaluations as pre-move evaluations
   * - Fast-tracks theoretical Book moves & Forced single-legal-move positions
   * - Captures opponent's exact refutation line after inaccuracies/mistakes/blunders
   */
  public async analyzeFullGame(
    moves: ParsedMove[],
    depth: number,
    onMoveAnalyzed: (move: AnalyzedMove, progressPct: number) => void,
    signal?: AbortSignal
  ): Promise<AnalyzedMove[]> {
    if (moves.length === 0) return [];

    await this.ensureWorker();
    if (this.worker) {
      this.worker.postMessage('ucinewgame');
    }

    const openingInfo = detectOpeningFromMoves(moves);
    const analyzed: AnalyzedMove[] = [];

    const firstDepth = openingInfo.bookDepthPly >= 1 ? Math.min(depth, 8) : depth;
    let prevEval = await this.evaluatePosition(moves[0].fenBefore, firstDepth, 2, undefined, signal);

    for (let i = 0; i < moves.length; i++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const move = moves[i];
      const isBookMove = move.ply <= openingInfo.bookDepthPly;
      const nextIsBook = i + 1 < moves.length && moves[i + 1].ply <= openingInfo.bookDepthPly;

      let nextLegalCount = 2;
      try {
        nextLegalCount = new Chess(move.fenAfter).moves().length;
      } catch {
        nextLegalCount = 2;
      }

      // Fast-track pure book positions & forced single-move positions for ~2x faster review
      const evalDepth =
        nextIsBook || nextLegalCount === 1 ? Math.min(depth, 8) : depth;
      const evalMultiPv = nextIsBook || nextLegalCount <= 1 ? 1 : 2;

      const nextEval = await this.evaluatePosition(
        move.fenAfter,
        evalDepth,
        evalMultiPv,
        undefined,
        signal
      );

      const bestMoveUci = prevEval.bestMoveUci || prevEval.lines[0]?.pvUci[0] || move.uci;
      const bestMoveSan = prevEval.lines[0]?.pvSan[0] || move.san;

      let secondBestGapCp = 0;
      if (prevEval.lines.length >= 2) {
        const turn = move.color;
        const topCp = normalizeScoreToWhiteCp(
          prevEval.lines[0].scoreCp,
          prevEval.lines[0].mate,
          turn
        );
        const secCp = normalizeScoreToWhiteCp(
          prevEval.lines[1].scoreCp,
          prevEval.lines[1].mate,
          turn
        );
        secondBestGapCp = Math.abs(topCp - secCp);
      }

      const { classification, cpLoss, winBeforeMover, winAfterMover } = classifyMove({
        move,
        isBookMove,
        evalBeforeWhiteCp: prevEval.evalWhiteCp,
        evalAfterWhiteCp: nextEval.evalWhiteCp,
        mateBeforeWhite: prevEval.mateWhite,
        mateAfterWhite: nextEval.mateWhite,
        bestMoveUci,
        secondBestGapCp,
      });

      const phase = detectGamePhase(move.ply, move.fenBefore);
      const refutationSan =
        ['inaccuracy', 'mistake', 'blunder'].includes(classification) &&
        nextEval.lines[0]?.pvSan.length
          ? nextEval.lines[0].pvSan.slice(0, 5)
          : undefined;
      const refutationUci =
        ['inaccuracy', 'mistake', 'blunder'].includes(classification) &&
        nextEval.lines[0]?.pvUci.length
          ? nextEval.lines[0].pvUci.slice(0, 5)
          : undefined;

      const coachNote = buildCoachNote({
        move,
        classification,
        bestMoveSan,
        cpLoss,
        mateBeforeWhite: prevEval.mateWhite,
        mateAfterWhite: nextEval.mateWhite,
        evalAfterWhiteCp: nextEval.evalWhiteCp,
        openingName: openingInfo.name,
        refutationSan,
      });

      const item: AnalyzedMove = {
        ...move,
        evalBeforeCp: prevEval.evalWhiteCp,
        evalAfterCp: nextEval.evalWhiteCp,
        mateBefore: prevEval.mateWhite,
        mateAfter: nextEval.mateWhite,
        bestMoveUci,
        bestMoveSan,
        cpLoss,
        winPercentBefore: winBeforeMover,
        winPercentAfter: winAfterMover,
        classification,
        phase,
        topLines: prevEval.lines,
        refutationSan,
        refutationUci,
        coachNote,
      };

      analyzed.push(item);
      const pct = Math.round(((i + 1) / moves.length) * 100);
      onMoveAnalyzed(item, pct);

      prevEval = nextEval;
    }

    return analyzed;
  }
}

export const stockfishEngine = new StockfishService();
