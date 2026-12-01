import { Chess } from 'chess.js';
import { jsPDF } from 'jspdf';
import type { AnalyzedMove, GameAnalysisSummary, GameHeaders } from '../types/chess';
import { CLASSIFICATION_META, cpToWinPercent, formatEvalLabel } from './chessHelpers';

const PIECE_UNICODE: Record<string, string> = {
  wp: '♙',
  wn: '♘',
  wb: '♗',
  wr: '♖',
  wq: '♕',
  wk: '♔',
  bp: '♟',
  bn: '♞',
  bb: '♝',
  br: '♜',
  bq: '♛',
  bk: '♚',
};

function drawArrowOnCanvas(
  ctx: CanvasRenderingContext2D,
  fromSq: string,
  toSq: string,
  sqSize: number,
  color: string
) {
  const files = 'abcdefgh';
  const f1 = files.indexOf(fromSq[0]);
  const r1 = 8 - parseInt(fromSq[1], 10);
  const f2 = files.indexOf(toSq[0]);
  const r2 = 8 - parseInt(toSq[1], 10);
  if (f1 < 0 || f2 < 0 || r1 < 0 || r2 < 0) return;

  const x1 = (f1 + 0.5) * sqSize;
  const y1 = (r1 + 0.5) * sqSize;
  const x2 = (f2 + 0.5) * sqSize;
  const y2 = (r2 + 0.5) * sqSize;

  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = sqSize * 0.32;
  const shorten = sqSize * 0.16;
  const endX = x2 - Math.cos(angle) * shorten;
  const endY = y2 - Math.sin(angle) * shorten;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(3, sqSize * 0.12);
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(endX - Math.cos(angle) * (headLen * 0.45), endY - Math.sin(angle) * (headLen * 0.45));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(endX - headLen * Math.cos(angle - Math.PI / 6), endY - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(endX - headLen * Math.cos(angle + Math.PI / 6), endY - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderBoardDiagramDataUrl(move: AnalyzedMove): string {
  const size = 360;
  const sq = size / 8;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const files = 'abcdefgh';
  const chess = new Chess(move.fenBefore);
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const isLight = (r + f) % 2 === 0;
      const sqName = `${files[f]}${8 - r}`;
      ctx.fillStyle = isLight ? '#EEEED2' : '#769656';
      ctx.fillRect(f * sq, r * sq, sq, sq);

      if (sqName === move.from || sqName === move.to) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
        ctx.fillRect(f * sq, r * sq, sq, sq);
      }

      // Coordinates
      if (f === 0) {
        ctx.fillStyle = isLight ? '#769656' : '#EEEED2';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(String(8 - r), f * sq + 3, r * sq + 2);
      }
      if (r === 7) {
        ctx.fillStyle = isLight ? '#769656' : '#EEEED2';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(files[f], (f + 1) * sq - 3, (r + 1) * sq - 2);
      }

      const piece = board[r][f];
      if (piece) {
        const key = `${piece.color}${piece.type}`;
        const symbol = PIECE_UNICODE[key] || '';
        ctx.font = `${Math.round(sq * 0.74)}px "Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (piece.color === 'w') {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#1E293B';
          ctx.strokeText(symbol, (f + 0.5) * sq, (r + 0.53) * sq);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(symbol, (f + 0.5) * sq, (r + 0.53) * sq);
        } else {
          ctx.fillStyle = '#111827';
          ctx.fillText(symbol, (f + 0.5) * sq, (r + 0.53) * sq);
        }
      }
    }
  }

  // Draw played move arrow in amber if different from best move
  if (move.bestMoveUci && move.bestMoveUci !== move.uci) {
    drawArrowOnCanvas(ctx, move.from, move.to, sq, 'rgba(234, 88, 12, 0.85)');
  }
  // Draw Stockfish best move arrow in emerald
  if (move.bestMoveUci && move.bestMoveUci.length >= 4) {
    drawArrowOnCanvas(
      ctx,
      move.bestMoveUci.slice(0, 2),
      move.bestMoveUci.slice(2, 4),
      sq,
      'rgba(16, 185, 129, 0.92)'
    );
  }

  return canvas.toDataURL('image/png');
}

function renderEvalChartDataUrl(moves: AnalyzedMove[]): string {
  const w = 960;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = '#141922';
  ctx.fillRect(0, 0, w, h);

  // Midline (50% win)
  const midY = h / 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(w, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  if (moves.length === 0) return canvas.toDataURL('image/png');

  const points = [
    50,
    ...moves.map((m) => cpToWinPercent(m.evalAfterCp)),
  ];

  // Fill white advantage area (top)
  ctx.beginPath();
  ctx.moveTo(0, h);
  points.forEach((winPct, idx) => {
    const x = (idx / Math.max(1, points.length - 1)) * w;
    const y = h - (winPct / 100) * h;
    ctx.lineTo(x, y);
  });
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.fill();

  // Outline stroke
  ctx.beginPath();
  points.forEach((winPct, idx) => {
    const x = (idx / Math.max(1, points.length - 1)) * w;
    const y = h - (winPct / 100) * h;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Critical move dots
  moves.forEach((m, idx) => {
    if (!['blunder', 'mistake', 'brilliant'].includes(m.classification)) return;
    const x = ((idx + 1) / Math.max(1, points.length - 1)) * w;
    const y = h - (cpToWinPercent(m.evalAfterCp) / 100) * h;
    const rgb = CLASSIFICATION_META[m.classification].pdfRgb;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    ctx.fill();
    ctx.strokeStyle = '#0E1116';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  return canvas.toDataURL('image/png');
}

export function exportGameAnalysisToPdf(
  headers: GameHeaders,
  analyzedMoves: AnalyzedMove[],
  summary: GameAnalysisSummary
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const drawFooter = (pageNum: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 145);
    doc.text(
      `Tablero Studio · Análisis táctico generado con Stockfish 19 WASM`,
      margin,
      pageH - 8
    );
    doc.text(`Página ${pageNum}`, pageW - margin, pageH - 8, { align: 'right' });
  };

  // --- PAGE 1: HEADER & EXECUTIVE SCORECARD ---
  doc.setFillColor(14, 17, 22);
  doc.rect(0, 0, pageW, 38, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('INFORME DE ANÁLISIS DE PARTIDA', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(16, 185, 129);
  const titlePlayers = `${headers.White} (${headers.WhiteElo || '—'})  vs.  ${headers.Black} (${headers.BlackElo || '—'})`;
  doc.text(titlePlayers, margin, 22);

  doc.setFontSize(8.5);
  doc.setTextColor(180, 190, 205);
  const metaLine = [
    headers.Event || 'Partida Analizada',
    headers.Date || '',
    `Resultado: ${headers.Result || '*'}`,
    `${summary.eco} · ${summary.openingName}`,
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.text(doc.splitTextToSize(metaLine, contentW)[0], margin, 30);

  let y = 46;

  // Player Accuracy & Elo Cards
  const cardW = (contentW - 6) / 2;
  const drawPlayerBox = (
    x: number,
    side: string,
    playerName: string,
    acc: number,
    acpl: number,
    estElo: number,
    isWhite: boolean
  ) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(215, 222, 232);
    doc.roundedRect(x, y, cardW, 30, 2, 2, 'FD');

    doc.setFillColor(isWhite ? 255 : 25, isWhite ? 255 : 30, isWhite ? 255 : 40);
    doc.setDrawColor(148, 163, 184);
    doc.circle(x + 6, y + 7, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`${side}: ${playerName}`, x + 11, y + 8.5, { maxWidth: cardW - 14 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(5, 150, 105);
    doc.text(`${acc.toFixed(1)}%`, x + 5, y + 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Precisión global', x + 5, y + 25.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`Elo est.: ${estElo}`, x + cardW - 5, y + 17, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`ACPL: ${acpl} cp`, x + cardW - 5, y + 23.5, { align: 'right' });
  };

  drawPlayerBox(margin, 'Blancas', headers.White, summary.whiteAccuracy, summary.whiteAcpl, summary.whiteEstElo, true);
  drawPlayerBox(margin + cardW + 6, 'Negras', headers.Black, summary.blackAccuracy, summary.blackAcpl, summary.blackEstElo, false);

  y += 37;

  // Classification Breakdown Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Resumen de Clasificación Táctica y Fases', margin, y);
  y += 4;

  const classKeys: Array<keyof typeof summary.whiteCounts> = [
    'brilliant',
    'great',
    'best',
    'excellent',
    'good',
    'book',
    'inaccuracy',
    'mistake',
    'blunder',
  ];

  const halfTableW = (contentW - 6) / 2;
  // Left table: Classifications
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, halfTableW, 7, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Clasificación', margin + 3, y + 4.8);
  doc.text('Blancas', margin + halfTableW - 24, y + 4.8, { align: 'right' });
  doc.text('Negras', margin + halfTableW - 4, y + 4.8, { align: 'right' });

  let rowY = y + 7;
  classKeys.forEach((key, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, rowY, halfTableW, 5.8, 'F');
    }
    const meta = CLASSIFICATION_META[key];
    doc.setFillColor(meta.pdfRgb[0], meta.pdfRgb[1], meta.pdfRgb[2]);
    doc.circle(margin + 4.5, rowY + 3, 1.4, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(`${meta.label} (${meta.short})`, margin + 8, rowY + 4);
    doc.text(String(summary.whiteCounts[key]), margin + halfTableW - 24, rowY + 4, { align: 'right' });
    doc.text(String(summary.blackCounts[key]), margin + halfTableW - 4, rowY + 4, { align: 'right' });
    rowY += 5.8;
  });

  // Right table: Phases + Summary stats
  const rightX = margin + halfTableW + 6;
  doc.setFillColor(241, 245, 249);
  doc.rect(rightX, y, halfTableW, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Fase de la Partida', rightX + 3, y + 4.8);
  doc.text('Blancas', rightX + halfTableW - 24, y + 4.8, { align: 'right' });
  doc.text('Negras', rightX + halfTableW - 4, y + 4.8, { align: 'right' });

  const phaseRows = [
    { label: `Apertura (${summary.phases.opening.moves} med.)`, data: summary.phases.opening },
    { label: `Medio Juego (${summary.phases.middlegame.moves} med.)`, data: summary.phases.middlegame },
    { label: `Final (${summary.phases.endgame.moves} med.)`, data: summary.phases.endgame },
  ];

  let pRowY = y + 7;
  phaseRows.forEach((pr, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(rightX, pRowY, halfTableW, 7.5, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(pr.label, rightX + 3, pRowY + 5);
    doc.text(pr.data.whiteAcc !== null ? `${pr.data.whiteAcc}%` : '—', rightX + halfTableW - 24, pRowY + 5, {
      align: 'right',
    });
    doc.text(pr.data.blackAcc !== null ? `${pr.data.blackAcc}%` : '—', rightX + halfTableW - 4, pRowY + 5, {
      align: 'right',
    });
    pRowY += 7.5;
  });

  // Opening Box inside right column
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rightX, pRowY + 4, halfTableW, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Apertura Detectada (${summary.eco})`, rightX + 3, pRowY + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const openingLines = doc.splitTextToSize(summary.openingName, halfTableW - 6);
  doc.text(openingLines.slice(0, 2), rightX + 3, pRowY + 16);

  y = Math.max(rowY, pRowY + 28) + 6;

  // Evaluation Graph
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Gráfica de Ventaja (Probabilidad de Victoria)', margin, y);
  y += 3;

  const evalImg = renderEvalChartDataUrl(analyzedMoves);
  doc.addImage(evalImg, 'PNG', margin, y, contentW, 40);
  y += 46;

  // Critical Moments Section (if any)
  if (summary.criticalMoments.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Momentos Críticos de la Partida (Verde: Mejor Jugada · Naranja: Jugada Realizada)', margin, y);
    y += 4;

    for (const cm of summary.criticalMoments.slice(0, 2)) {
      if (y + 42 > pageH - 14) break;
      const diagImg = renderBoardDiagramDataUrl(cm);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentW, 38, 2, 2, 'FD');
      doc.addImage(diagImg, 'PNG', margin + 2, y + 2, 34, 34);

      const meta = CLASSIFICATION_META[cm.classification];
      const textX = margin + 40;
      const maxTextW = contentW - 44;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(meta.pdfRgb[0], meta.pdfRgb[1], meta.pdfRgb[2]);
      const moveLabel = `${cm.moveNumber}.${cm.color === 'b' ? '..' : ''} ${cm.san}  —  ${meta.label} (${meta.short})`;
      doc.text(moveLabel, textX, y + 8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      const evalChange = `Evaluación: ${formatEvalLabel(cm.evalBeforeCp, cm.mateBefore)} → ${formatEvalLabel(cm.evalAfterCp, cm.mateAfter)}   |   Mejor jugada: ${cm.bestMoveSan}`;
      doc.text(evalChange, textX, y + 14);

      doc.setTextColor(15, 23, 42);
      const noteLines = doc.splitTextToSize(cm.coachNote, maxTextW);
      doc.text(noteLines.slice(0, 3), textX, y + 21);

      y += 41;
    }
  }

  let pageNumber = 1;
  drawFooter(pageNumber);

  // Additional critical moments if > 2
  if (summary.criticalMoments.length > 2) {
    doc.addPage();
    pageNumber += 1;
    y = 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Momentos Críticos Adicionales', margin, y);
    y += 6;

    for (const cm of summary.criticalMoments.slice(2)) {
      const diagImg = renderBoardDiagramDataUrl(cm);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentW, 42, 2, 2, 'FD');
      doc.addImage(diagImg, 'PNG', margin + 2, y + 2, 38, 38);

      const meta = CLASSIFICATION_META[cm.classification];
      const textX = margin + 44;
      const maxTextW = contentW - 48;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(meta.pdfRgb[0], meta.pdfRgb[1], meta.pdfRgb[2]);
      doc.text(`${cm.moveNumber}.${cm.color === 'b' ? '..' : ''} ${cm.san}  —  ${meta.label} (${meta.short})`, textX, y + 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(
        `Evaluación: ${formatEvalLabel(cm.evalBeforeCp, cm.mateBefore)} → ${formatEvalLabel(cm.evalAfterCp, cm.mateAfter)}   |   Mejor jugada: ${cm.bestMoveSan}`,
        textX,
        y + 15
      );

      doc.setTextColor(15, 23, 42);
      const noteLines = doc.splitTextToSize(cm.coachNote, maxTextW);
      doc.text(noteLines.slice(0, 4), textX, y + 22);

      y += 46;
    }
    drawFooter(pageNumber);
  }

  // --- MOVE-BY-MOVE TABLE PAGES ---
  doc.addPage();
  pageNumber += 1;
  y = 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Registro Completo de Jugadas y Evaluaciones (Stockfish 19)', margin, y);
  y += 6;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(14, 17, 22);
    doc.rect(margin, topY, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('#', margin + 3, topY + 4.8);
    doc.text('Blancas', margin + 14, topY + 4.8);
    doc.text('Eval', margin + 48, topY + 4.8);
    doc.text('Clasif.', margin + 65, topY + 4.8);
    doc.text('Negras', margin + 100, topY + 4.8);
    doc.text('Eval', margin + 134, topY + 4.8);
    doc.text('Clasif.', margin + 151, topY + 4.8);
    return topY + 7;
  };

  y = drawTableHeader(y);

  for (let i = 0; i < analyzedMoves.length; i += 2) {
    if (y + 6.5 > pageH - 15) {
      drawFooter(pageNumber);
      doc.addPage();
      pageNumber += 1;
      y = drawTableHeader(16);
    }

    const wMove = analyzedMoves[i];
    const bMove = analyzedMoves[i + 1];

    if ((i / 2) % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, 6.2, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${wMove.moveNumber}.`, margin + 3, y + 4.3);

    // White move
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(wMove.san, margin + 14, y + 4.3);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(formatEvalLabel(wMove.evalAfterCp, wMove.mateAfter), margin + 48, y + 4.3);

    const wMeta = CLASSIFICATION_META[wMove.classification];
    doc.setTextColor(wMeta.pdfRgb[0], wMeta.pdfRgb[1], wMeta.pdfRgb[2]);
    doc.text(`${wMeta.label} (${wMeta.short})`, margin + 65, y + 4.3);

    // Black move
    if (bMove) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(bMove.san, margin + 100, y + 4.3);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(formatEvalLabel(bMove.evalAfterCp, bMove.mateAfter), margin + 134, y + 4.3);

      const bMeta = CLASSIFICATION_META[bMove.classification];
      doc.setTextColor(bMeta.pdfRgb[0], bMeta.pdfRgb[1], bMeta.pdfRgb[2]);
      doc.text(`${bMeta.label} (${bMeta.short})`, margin + 151, y + 4.3);
    }

    y += 6.2;
  }

  drawFooter(pageNumber);

  const safeWhite = headers.White.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeBlack = headers.Black.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Analisis_${safeWhite}_vs_${safeBlack}.pdf`);
}
