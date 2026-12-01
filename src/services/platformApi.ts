import type { ExplorerResponse, RemoteGameItem, RemotePlayerProfile } from '../types/chess';

const CHESSCOM_BASE = 'https://api.chess.com/pub';
const LICHESS_BASE = 'https://lichess.org/api';

function extractEcoFromPgn(pgn: string): { eco?: string; opening?: string } {
  const ecoMatch = pgn.match(/\[ECO\s+"([^"]+)"\]/);
  const openingMatch = pgn.match(/\[ECOUrl\s+"https:\/\/www\.chess\.com\/openings\/([^"]+)"\]/) ||
    pgn.match(/\[Opening\s+"([^"]+)"\]/);
  let opening = openingMatch?.[1];
  if (opening && opening.includes('-')) {
    opening = opening.replace(/-/g, ' ').replace(/\d+\.\.\./g, '').trim();
  }
  return { eco: ecoMatch?.[1], opening };
}

function formatChessComResult(result: string | undefined): string {
  if (!result) return '';
  const map: Record<string, string> = {
    win: 'Victoria',
    checkmated: 'Jaque mate',
    agreed: 'Tablas (acuerdo)',
    repetition: 'Tablas (repetición)',
    timeout: 'Tiempo agotado',
    resigned: 'Abandono',
    stalemate: 'Ahogado',
    insufficient: 'Material insuficiente',
    '50move': 'Regla 50 jugadas',
    abandoned: 'Abandonada',
  };
  return map[result] || result;
}

/**
 * Fetch Chess.com player profile, stats, and monthly archive URLs.
 */
export async function fetchChessComProfile(username: string): Promise<RemotePlayerProfile> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) throw new Error('Ingresa un nombre de usuario válido.');

  const [profileRes, statsRes, archivesRes] = await Promise.all([
    fetch(`${CHESSCOM_BASE}/player/${encodeURIComponent(cleanUser)}`),
    fetch(`${CHESSCOM_BASE}/player/${encodeURIComponent(cleanUser)}/stats`),
    fetch(`${CHESSCOM_BASE}/player/${encodeURIComponent(cleanUser)}/games/archives`),
  ]);

  if (profileRes.status === 404) {
    throw new Error(`No se encontró el usuario "${username}" en Chess.com.`);
  }
  if (!profileRes.ok) {
    throw new Error(`Error al consultar Chess.com (${profileRes.status}).`);
  }

  const profile = await profileRes.json();
  const stats = statsRes.ok ? await statsRes.json() : {};
  const archivesData = archivesRes.ok ? await archivesRes.json() : { archives: [] };

  const archives: string[] = Array.isArray(archivesData.archives)
    ? [...archivesData.archives].reverse()
    : [];

  return {
    platform: 'chesscom',
    username: profile.username || cleanUser,
    name: profile.name,
    title: profile.title,
    avatar: profile.avatar,
    country: profile.country ? profile.country.split('/').pop() : undefined,
    url: profile.url || `https://www.chess.com/member/${cleanUser}`,
    ratings: {
      rapid: stats.chess_rapid?.last?.rating,
      blitz: stats.chess_blitz?.last?.rating,
      bullet: stats.chess_bullet?.last?.rating,
      daily: stats.chess_daily?.last?.rating,
    },
    archives,
  };
}

/**
 * Fetch games from a specific Chess.com monthly archive URL.
 */
export async function fetchChessComArchiveGames(
  archiveUrl: string,
  targetUsername: string
): Promise<RemoteGameItem[]> {
  const res = await fetch(archiveUrl);
  if (!res.ok) {
    throw new Error(`No se pudieron cargar las partidas del archivo (${res.status}).`);
  }

  const data = await res.json();
  const rawGames = Array.isArray(data.games) ? data.games : [];
  const lowerTarget = targetUsername.trim().toLowerCase();

  return rawGames
    .filter((g: { pgn?: string; rules?: string }) => g.pgn && (!g.rules || g.rules === 'chess'))
    .reverse()
    .map((g: {
      uuid?: string;
      url: string;
      pgn: string;
      time_class: string;
      time_control: string;
      end_time: number;
      white: { username: string; rating?: number; result?: string };
      black: { username: string; rating?: number; result?: string };
    }, idx: number): RemoteGameItem => {
      const isWhite = g.white.username.toLowerCase() === lowerTarget;
      const myResult = isWhite ? g.white.result : g.black.result;
      const oppResult = isWhite ? g.black.result : g.white.result;

      let playerWon: boolean | null = null;
      if (myResult === 'win') playerWon = true;
      else if (oppResult === 'win') playerWon = false;

      const { eco, opening } = extractEcoFromPgn(g.pgn);

      return {
        id: g.uuid || `${g.end_time}-${idx}`,
        platform: 'chesscom',
        url: g.url,
        white: {
          username: g.white.username,
          rating: g.white.rating,
          result: formatChessComResult(g.white.result),
        },
        black: {
          username: g.black.username,
          rating: g.black.rating,
          result: formatChessComResult(g.black.result),
        },
        timeClass: g.time_class || 'standard',
        timeControl: g.time_control || '-',
        endTime: (g.end_time || 0) * 1000,
        opening,
        eco,
        pgn: g.pgn,
        resultLabel: playerWon === true ? 'Victoria' : playerWon === false ? 'Derrota' : 'Tablas',
        playerWon,
      };
    });
}

/**
 * Fetch Lichess player profile and ratings.
 */
export async function fetchLichessProfile(username: string): Promise<RemotePlayerProfile> {
  const cleanUser = username.trim();
  if (!cleanUser) throw new Error('Ingresa un nombre de usuario válido.');

  const res = await fetch(`${LICHESS_BASE}/user/${encodeURIComponent(cleanUser)}`);
  if (res.status === 404) {
    throw new Error(`No se encontró el usuario "${username}" en Lichess.`);
  }
  if (!res.ok) {
    throw new Error(`Error al consultar Lichess (${res.status}).`);
  }

  const user = await res.json();
  const perfs = user.perfs || {};

  return {
    platform: 'lichess',
    username: user.username || cleanUser,
    name: user.profile?.realName,
    title: user.title,
    country: user.profile?.country,
    url: user.url || `https://lichess.org/@/${cleanUser}`,
    ratings: {
      rapid: perfs.rapid?.rating,
      blitz: perfs.blitz?.rating,
      bullet: perfs.bullet?.rating,
      daily: perfs.correspondence?.rating,
    },
  };
}

/**
 * Fetch recent Lichess games in NDJSON format with embedded PGN.
 */
export async function fetchLichessGames(
  username: string,
  perfType = 'all',
  max = 25
): Promise<RemoteGameItem[]> {
  const cleanUser = username.trim();
  const params = new URLSearchParams({
    max: String(max),
    pgnInJson: 'true',
    opening: 'true',
    clocks: 'true',
    moves: 'true',
  });
  if (perfType !== 'all') {
    params.set('perfType', perfType);
  }

  const res = await fetch(
    `${LICHESS_BASE}/games/user/${encodeURIComponent(cleanUser)}?${params.toString()}`,
    {
      headers: {
        Accept: 'application/x-ndjson',
      },
    }
  );

  if (!res.ok) {
    throw new Error(`Error al descargar partidas de Lichess (${res.status}).`);
  }

  const text = await res.text();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const lowerTarget = cleanUser.toLowerCase();
  const items: RemoteGameItem[] = [];

  for (const line of lines) {
    try {
      const g = JSON.parse(line);
      if (!g.pgn || (g.variant && g.variant !== 'standard')) continue;

      const whiteName = g.players?.white?.user?.name || g.players?.white?.user?.id || 'Anónimo';
      const blackName = g.players?.black?.user?.name || g.players?.black?.user?.id || 'Anónimo';
      const isWhite = whiteName.toLowerCase() === lowerTarget;

      let playerWon: boolean | null = null;
      if (g.winner === 'white') playerWon = isWhite;
      else if (g.winner === 'black') playerWon = !isWhite;

      const tc = g.clock
        ? `${Math.round(g.clock.initial / 60)}+${g.clock.increment}`
        : g.perf || '-';

      items.push({
        id: g.id,
        platform: 'lichess',
        url: `https://lichess.org/${g.id}`,
        white: {
          username: whiteName,
          rating: g.players?.white?.rating,
        },
        black: {
          username: blackName,
          rating: g.players?.black?.rating,
        },
        timeClass: g.speed || g.perf || 'standard',
        timeControl: tc,
        endTime: g.lastMoveAt || g.createdAt || Date.now(),
        opening: g.opening?.name,
        eco: g.opening?.eco,
        pgn: g.pgn,
        resultLabel: playerWon === true ? 'Victoria' : playerWon === false ? 'Derrota' : 'Tablas',
        playerWon,
      });
    } catch {
      // skip malformed NDJSON line
    }
  }

  return items;
}

/**
 * Query Lichess Masters or Lichess Community Opening Explorer for a FEN position.
 */
export async function fetchOpeningExplorer(
  fen: string,
  database: 'masters' | 'lichess' = 'masters'
): Promise<ExplorerResponse> {
  const baseUrl =
    database === 'masters'
      ? 'https://explorer.lichess.ovh/masters'
      : 'https://explorer.lichess.ovh/lichess';

  const params = new URLSearchParams({
    fen,
    moves: '10',
  });
  if (database === 'lichess') {
    params.set('ratings', '1800,2000,2200,2500');
    params.set('speeds', 'blitz,rapid,classical');
  }

  const res = await fetch(`${baseUrl}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Explorador de aperturas no disponible (${res.status}).`);
  }
  return res.json();
}
