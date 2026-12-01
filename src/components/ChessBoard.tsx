import React, { useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardTheme, MoveClassification } from '../types/chess';
import { ChessPiece } from './ChessPieces';
import { ClassificationBadge } from './ClassificationBadge';

export interface BoardArrow {
  from: string;
  to: string;
  color: 'emerald' | 'amber' | 'sky';
}

interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  theme?: BoardTheme;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  arrows?: BoardArrow[];
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
}

const THEME_CONFIG: Record<
  BoardTheme,
  {
    frameBg: string;
    frameBorder: string;
    light: string;
    dark: string;
    highlight: string;
    coordLight: string;
    coordDark: string;
  }
> = {
  emerald: {
    frameBg: '#22211D',
    frameBorder: 'rgba(129, 182, 76, 0.25)',
    light: '#EEEED2',
    dark: '#769656',
    highlight: 'rgba(246, 246, 105, 0.56)',
    coordLight: '#769656',
    coordDark: '#EEEED2',
  },
  walnut: {
    frameBg: '#261E17',
    frameBorder: 'rgba(181, 136, 99, 0.28)',
    light: '#F0D9B5',
    dark: '#B58863',
    highlight: 'rgba(245, 198, 70, 0.52)',
    coordLight: '#B58863',
    coordDark: '#F0D9B5',
  },
  graphite: {
    frameBg: '#1E1D1A',
    frameBorder: 'rgba(243, 241, 236, 0.14)',
    light: '#DFDFDC',
    dark: '#676661',
    highlight: 'rgba(129, 182, 76, 0.45)',
    coordLight: '#676661',
    coordDark: '#DFDFDC',
  },
  slate: {
    frameBg: '#1B2127',
    frameBorder: 'rgba(110, 140, 160, 0.25)',
    light: '#DEE3E6',
    dark: '#6D8A9E',
    highlight: 'rgba(217, 164, 65, 0.45)',
    coordLight: '#6D8A9E',
    coordDark: '#DEE3E6',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

interface ActiveDragState {
  from: string;
  pieceKey: string;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  isTouch: boolean;
  isDragging: boolean;
  hoverSquare: string | null;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped = false,
  theme = 'emerald',
  lastMove = null,
  classification = null,
  arrows = [],
  interactive = true,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [rightDragFrom, setRightDragFrom] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const boardMatrix = useMemo(() => chess.board(), [chess]);
  const inCheck = useMemo(() => chess.isCheck(), [chess]);
  const turn = chess.turn();

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !interactive) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured || m.isEnPassant()));
      }
    } catch {
      // ignore
    }
    return map;
  }, [chess, selectedSquare, interactive]);

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;
  const palette = THEME_CONFIG[theme];

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const el = gridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return `${displayFiles[col]}${displayRanks[row]}`;
  };

  const attemptMove = (from: string, to: string) => {
    if (!interactive || !onMove || from === to) return false;
    try {
      const moves = chess.moves({ square: from as Square, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      if (matching.some((m) => m.promotion)) {
        setPendingPromotion({ from, to, color: turn });
        setSelectedSquare(null);
        return true;
      }

      const ok = onMove(from, to);
      if (ok) {
        setSelectedSquare(null);
        setUserArrows([]);
      }
      return ok;
    } catch {
      return false;
    }
  };

  const handleSquareTap = (sqName: string) => {
    if (!interactive || pendingPromotion) return;
    setUserArrows([]);

    if (selectedSquare) {
      if (selectedSquare === sqName) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sqName)) {
        attemptMove(selectedSquare, sqName);
        return;
      }
    }

    const piece = chess.get(sqName as Square);
    if (piece && piece.color === turn) {
      setSelectedSquare(sqName);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPromotion) return;

    // Desktop right-click arrow drawing
    if (e.button === 2) {
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      if (sq) setRightDragFrom(sq);
      return;
    }
    if (e.button !== 0 || !interactive) return;

    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    const piece = chess.get(sq as Square);
    if (piece && piece.color === turn) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setSelectedSquare(sq);
      setUserArrows([]);
      setDragState({
        from: sq,
        pieceKey: `${piece.color}${piece.type}`,
        startX: e.clientX,
        startY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        isTouch: e.pointerType === 'touch',
        isDragging: false,
        hoverSquare: sq,
      });
    } else {
      handleSquareTap(sq);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    const isDragging = dragState.isDragging || dist > 6;
    const visualY = dragState.isTouch ? e.clientY - 26 : e.clientY;
    const hoverSq = getSquareFromPoint(e.clientX, visualY);

    setDragState((prev) =>
      prev
        ? {
            ...prev,
            clientX: e.clientX,
            clientY: e.clientY,
            isDragging,
            hoverSquare: hoverSq,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2 && rightDragFrom) {
      const toSq = getSquareFromPoint(e.clientX, e.clientY);
      if (toSq && toSq !== rightDragFrom) {
        setUserArrows((prev) => {
          const exists = prev.some((a) => a.from === rightDragFrom && a.to === toSq);
          if (exists) {
            return prev.filter((a) => !(a.from === rightDragFrom && a.to === toSq));
          }
          return [...prev, { from: rightDragFrom, to: toSq, color: 'amber' }];
        });
      }
      setRightDragFrom(null);
      return;
    }

    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (dragState.isDragging) {
      const visualY = dragState.isTouch ? e.clientY - 26 : e.clientY;
      const dropSq = getSquareFromPoint(e.clientX, visualY);
      if (dropSq && dropSq !== dragState.from) {
        attemptMove(dragState.from, dropSq);
      }
    }

    setDragState(null);
  };

  const handlePointerCancel = () => {
    setDragState(null);
  };

  const squareToSvgCoords = (sq: string): { x: number; y: number } | null => {
    const fIdx = FILES.indexOf(sq[0]);
    const rIdx = RANKS.indexOf(sq[1]);
    if (fIdx < 0 || rIdx < 0) return null;
    const visualCol = flipped ? 7 - fIdx : fIdx;
    const visualRow = flipped ? 7 - rIdx : rIdx;
    return {
      x: visualCol * 100 + 50,
      y: visualRow * 100 + 50,
    };
  };

  const combinedArrows = useMemo(() => [...arrows, ...userArrows], [arrows, userArrows]);
  const squareSizePx = gridRef.current ? gridRef.current.getBoundingClientRect().width / 8 : 56;

  return (
    <div
      className="relative w-full aspect-square select-none rounded-xl p-1.5 sm:p-2.5 shadow-2xl"
      style={{
        backgroundColor: palette.frameBg,
        border: `1px solid ${palette.frameBorder}`,
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Inner recessed tournament playing surface */}
      <div
        ref={gridRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={{ touchAction: interactive ? 'none' : 'auto' }}
        className="relative w-full h-full rounded-md overflow-hidden ring-1 ring-black/60 shadow-inner"
      >
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {displayRanks.map((rank, visualRowIdx) =>
            displayFiles.map((file, visualColIdx) => {
              const sqName = `${file}${rank}`;
              const boardRow = RANKS.indexOf(rank);
              const boardCol = FILES.indexOf(file);
              const isLight = (boardRow + boardCol) % 2 === 0;
              const piece = boardMatrix[boardRow]?.[boardCol];
              const isSelected = selectedSquare === sqName;
              const isLastMove = lastMove?.from === sqName || lastMove?.to === sqName;
              const isKingInCheck = inCheck && piece?.type === 'k' && piece.color === turn;
              const isLegalTarget = legalTargets.has(sqName);
              const isCaptureTarget = legalTargets.get(sqName) === true;
              const isBeingDragged = dragState?.isDragging && dragState.from === sqName;
              const isDragHover =
                dragState?.isDragging &&
                dragState.hoverSquare === sqName &&
                isLegalTarget;

              const showBadge =
                Boolean(classification) &&
                lastMove?.to === sqName &&
                classification !== 'forced';

              const squareBg = isLight
                ? `linear-gradient(135deg, ${palette.light} 0%, ${palette.light}f2 100%)`
                : `linear-gradient(135deg, ${palette.dark} 0%, ${palette.dark}eb 100%)`;

              return (
                <div
                  key={sqName}
                  role="button"
                  tabIndex={-1}
                  aria-label={`Casilla ${sqName}${piece ? ' con pieza' : ''}`}
                  className="relative flex items-center justify-center cursor-pointer group"
                  style={{
                    background: squareBg,
                  }}
                >
                  {/* Hover or drop target indicator */}
                  {isDragHover && (
                    <div className="absolute inset-0 ring-4 ring-inset ring-white/65 z-20 pointer-events-none" />
                  )}

                  {/* Last Move or Selected Highlight */}
                  {(isLastMove || isSelected) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: isSelected
                          ? 'rgba(129, 182, 76, 0.50)'
                          : palette.highlight,
                      }}
                    />
                  )}

                  {/* King in Check Radial Glow */}
                  {isKingInCheck && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(202,52,49,0.92) 0%, rgba(202,52,49,0.45) 55%, transparent 80%)',
                      }}
                    />
                  )}

                  {/* Rank Coordinate */}
                  {visualColIdx === 0 && (
                    <span
                      className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none pointer-events-none opacity-85"
                      style={{ color: isLight ? palette.coordLight : palette.coordDark }}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File Coordinate */}
                  {visualRowIdx === 7 && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none pointer-events-none opacity-85"
                      style={{ color: isLight ? palette.coordLight : palette.coordDark }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Chess Piece */}
                  {piece && !isBeingDragged && (
                    <div
                      className={`relative z-10 w-[88%] h-[88%] transition-transform duration-100 pointer-events-none ${
                        interactive && piece.color === turn
                          ? 'sm:group-hover:scale-[1.04]'
                          : ''
                      }`}
                    >
                      <ChessPiece pieceKey={`${piece.color}${piece.type}`} />
                    </div>
                  )}

                  {/* Legal Move Indicators */}
                  {isLegalTarget && !isCaptureTarget && (
                    <div className="absolute z-20 w-[28%] h-[28%] rounded-full bg-black/28 pointer-events-none" />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <div className="absolute z-20 inset-[6%] rounded-full border-[4px] sm:border-[5px] border-black/28 pointer-events-none" />
                  )}

                  {/* Move Classification Badge */}
                  {showBadge && classification && (
                    <div className="absolute top-0.5 right-0.5 z-30 pointer-events-none">
                      <ClassificationBadge classification={classification} size="sm" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* SVG Arrows Overlay */}
        {combinedArrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
          >
            <defs>
              <marker
                id="arrow-emerald"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(129, 182, 76, 0.92)" />
              </marker>
              <marker
                id="arrow-amber"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(217, 164, 65, 0.90)" />
              </marker>
              <marker
                id="arrow-sky"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(92, 139, 176, 0.90)" />
              </marker>
            </defs>
            {combinedArrows.map((arrow, idx) => {
              const p1 = squareToSvgCoords(arrow.from);
              const p2 = squareToSvgCoords(arrow.to);
              if (!p1 || !p2) return null;

              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const len = Math.hypot(dx, dy);
              if (len < 1) return null;

              const shorten = 22;
              const endX = p2.x - (dx / len) * shorten;
              const endY = p2.y - (dy / len) * shorten;

              const strokeMap = {
                emerald: 'rgba(129, 182, 76, 0.92)',
                amber: 'rgba(217, 164, 65, 0.90)',
                sky: 'rgba(92, 139, 176, 0.90)',
              };

              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={endX}
                  y2={endY}
                  stroke={strokeMap[arrow.color]}
                  strokeWidth="15"
                  strokeLinecap="round"
                  markerEnd={`url(#arrow-${arrow.color})`}
                />
              );
            })}
          </svg>
        )}

        {/* Pawn Promotion Picker Modal */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-40 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-[#211F1C] border border-white/15 rounded-xl p-4 shadow-2xl space-y-3">
              <p className="text-xs font-semibold text-[#F3F1EC] text-center">
                Elige pieza de coronación
              </p>
              <div className="flex items-center gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                      setPendingPromotion(null);
                    }}
                    className="w-12 h-12 sm:w-14 sm:h-14 p-1.5 rounded-lg bg-[#2C2925] hover:bg-[#81B64C]/25 border border-white/10 hover:border-[#81B64C]/60 transition-colors cursor-pointer"
                  >
                    <ChessPiece pieceKey={`${pendingPromotion.color}${promo}`} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="w-full min-h-[40px] py-1.5 text-xs text-[#B4B0A8] hover:text-white transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Dragged Piece (Touch + Desktop Pointer Drag) */}
      {dragState && dragState.isDragging && (
        <div
          className="fixed pointer-events-none z-50 drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
          style={{
            width: `${squareSizePx * 1.12}px`,
            height: `${squareSizePx * 1.12}px`,
            left: dragState.clientX,
            top: dragState.isTouch ? dragState.clientY - 26 : dragState.clientY,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <ChessPiece pieceKey={dragState.pieceKey} />
        </div>
      )}
    </div>
  );
};
