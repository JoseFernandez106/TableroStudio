import { useMemo, useState } from 'react';
import { Compass, Download, LayoutGrid, Swords, Users } from 'lucide-react';
import { BotArenaView } from './components/BotArenaView';
import { OpeningExplorerView } from './components/OpeningExplorerView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PgnAnalyzerView } from './components/PgnAnalyzerView';
import { PlayerLookupView } from './components/PlayerLookupView';
import { SAMPLE_GAMES } from './data/openings';
import { stockfishEngine } from './services/stockfishEngine';
import type { AnalyzedMove, GameAnalysisSummary, ParsedGame } from './types/chess';
import {
  buildGameSummary,
  detectOpeningFromMoves,
  parsePgnGame,
} from './utils/chessHelpers';
import { exportGameAnalysisToPdf } from './utils/pdfExporter';

type WorkspaceView = 'analyzer' | 'bots' | 'players' | 'explorer';

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  desktopLabel: string;
  mobileLabel: string;
  icon: typeof LayoutGrid;
}> = [
  {
    id: 'analyzer',
    desktopLabel: 'Analizador PGN',
    mobileLabel: 'Analizador',
    icon: LayoutGrid,
  },
  {
    id: 'bots',
    desktopLabel: 'Bots & Amenadiel',
    mobileLabel: 'Bots',
    icon: Swords,
  },
  {
    id: 'players',
    desktopLabel: 'Chess.com / Lichess',
    mobileLabel: 'Jugadores',
    icon: Users,
  },
  {
    id: 'explorer',
    desktopLabel: 'Explorador FEN',
    mobileLabel: 'Explorador',
    icon: Compass,
  },
];

export default function App() {
  const initialParsed = useMemo(() => parsePgnGame(SAMPLE_GAMES[0].pgn), []);

  const [activeView, setActiveView] = useState<WorkspaceView>('analyzer');
  const [parsedGame, setParsedGame] = useState<ParsedGame>(initialParsed);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [summary, setSummary] = useState<GameAnalysisSummary | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);

  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [quickPdfLoading, setQuickPdfLoading] = useState<boolean>(false);

  const handleLoadPgn = (pgn: string, _autoAnalyze = false, flipBoard = false) => {
    try {
      const next = parsePgnGame(pgn);
      setParsedGame(next);
      setAnalyzedMoves([]);
      setSummary(null);
      setFlipped(flipBoard);
      setPdfNotice(null);
      setActiveView('analyzer');
    } catch (err) {
      setPdfNotice((err as Error).message || 'No se pudo cargar la partida PGN.');
    }
  };

  const handleExportPdf = () => {
    if (summary && analyzedMoves.length > 0) {
      setPdfNotice(null);
      exportGameAnalysisToPdf(parsedGame.headers, analyzedMoves, summary);
      return;
    }

    setActiveView('analyzer');
    setPdfNotice(
      'Para incluir precisión, errores y diagramas tácticos en el PDF, analiza primero la partida con Stockfish 19.'
    );
  };

  const handleQuickAnalyzeAndExport = async () => {
    if (quickPdfLoading) return;
    setQuickPdfLoading(true);
    setPdfNotice('Generando análisis rápido con Stockfish 19 para tu informe PDF…');

    try {
      const openingInfo = detectOpeningFromMoves(parsedGame.moves);
      const results = await stockfishEngine.analyzeFullGame(
        parsedGame.moves,
        10,
        () => {}
      );
      const finalSummary = buildGameSummary(results, parsedGame.headers, openingInfo);
      setAnalyzedMoves(results);
      setSummary(finalSummary);
      setPdfNotice(null);
      exportGameAnalysisToPdf(parsedGame.headers, results, finalSummary);
    } catch (err) {
      setPdfNotice((err as Error).message || 'Error al generar el informe PDF.');
    } finally {
      setQuickPdfLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#161512] text-[#F3F1EC]">
      {/* Top Bar Contract: 3 Zones separated by gap-8 */}
      <header className="md:sticky md:top-0 z-40 bg-[#1B1A17]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('analyzer');
            }}
            className="font-display font-bold text-lg tracking-tight text-[#F3F1EC] whitespace-nowrap shrink-0"
          >
            Tablero Studio
          </a>

          {/* Zone 2: Clean Separated Desktop Navigation Links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-2 lg:gap-4"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer rounded-md ${
                    active
                      ? 'text-[#F3F1EC] bg-white/[0.05]'
                      : 'text-[#B4B0A8] hover:text-[#F3F1EC] hover:bg-white/[0.03]'
                  }`}
                >
                  {item.desktopLabel}
                  {active && (
                    <span className="absolute inset-x-3 -bottom-[11px] h-0.5 bg-[#81B64C] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              className="min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* PDF Notice Banner */}
      {pdfNotice && (
        <div className="bg-[#211F1C] border-b border-[#81B64C]/35">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#F3F1EC]">{pdfNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={quickPdfLoading}
                onClick={handleQuickAnalyzeAndExport}
                className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-50 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {quickPdfLoading ? 'Analizando…' : 'Analizar y descargar PDF'}
              </button>
              <button
                type="button"
                onClick={() => setPdfNotice(null)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-md text-[#B4B0A8] hover:text-[#F3F1EC] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-6">
        {activeView === 'analyzer' && (
          <PgnAnalyzerView
            parsedGame={parsedGame}
            analyzedMoves={analyzedMoves}
            summary={summary}
            flipped={flipped}
            onFlipChange={setFlipped}
            onLoadPgn={(pgn, auto) => handleLoadPgn(pgn, auto, false)}
            onAnalysisComplete={(moves, sum) => {
              setAnalyzedMoves(moves);
              setSummary(sum);
              setPdfNotice(null);
            }}
          />
        )}

        {activeView === 'bots' && (
          <BotArenaView
            onSendGameToAnalyzer={(pgn, playedAsBlack) => {
              handleLoadPgn(pgn, false, playedAsBlack);
            }}
          />
        )}

        {activeView === 'players' && (
          <PlayerLookupView
            onSelectGame={(pgn, _player, playedAsBlack) => {
              handleLoadPgn(pgn, false, playedAsBlack);
            }}
          />
        )}

        {activeView === 'explorer' && <OpeningExplorerView />}
      </main>

      {/* Desktop Footer with optional In-App PWA Install Prompt */}
      <footer className="hidden md:block border-t border-white/[0.08] py-4 mt-6">
        <div className="max-w-[1380px] mx-auto px-6 flex items-center justify-between gap-4 text-xs text-[#7D7970]">
          <span>Tablero Studio · Entrenamiento, Análisis y Leyendas del Ajedrez</span>
          <div className="flex items-center gap-4">
            <PWAInstallButton />
            <span>Compatible con Vercel, Netlify y compilación Android APK en GitHub</span>
          </div>
        </div>
      </footer>

      {/* Floating Mobile PWA Install Prompt (above bottom nav, auto-hides when installed) */}
      <div className="md:hidden fixed bottom-18 right-3 z-30">
        <PWAInstallButton />
      </div>

      <OfflineIndicator />

      {/* Android / Mobile Fixed Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#1B1A17]/95 backdrop-blur-md border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-4 h-15">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                  active ? 'text-[#95C662]' : 'text-[#B4B0A8] active:text-[#F3F1EC]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium tracking-tight leading-none">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
