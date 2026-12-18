import express from 'express';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { CLUBS } from '../shared/clubs';
import { TARGET_LEAGUES, type DataStatus, type RankingData } from '../shared/types';
import { evaluateEligibility } from './eligibility';
import { DEFAULT_SEASON, fetchRankingData, getRankingSourceUrl } from './scraper';
import { fetchClubAppearanceHistory } from './team-appearances';

const app = express();
const port = Number(process.env.PORT) || 5000;
const production = process.env.NODE_ENV === 'production';
const leagueSchema = z.enum(TARGET_LEAGUES);
const seasonSchema = z.coerce.number().int().min(2000).max(2100);
const cancelledSeasons = new Map<number, string>([
  [2021, 'Die HMM-Saison 2021 wurde aufgrund der COVID-19-Pandemie abgesagt; es gibt keine Ranglistendaten.'],
]);
const seedData = JSON.parse(
  readFileSync(new URL('./data/hmm2026-seed.json', import.meta.url), 'utf8'),
) as RankingData;

interface SeasonCache {
  data: RankingData | null;
  sourceMode: DataStatus['sourceMode'];
  refreshError: string | null;
  refreshPromise: Promise<RankingData> | null;
  lastAttemptAt: number;
}

const seasonCache = new Map<number, SeasonCache>([[DEFAULT_SEASON, {
  data: seedData,
  sourceMode: 'bundled',
  refreshError: null,
  refreshPromise: null,
  lastAttemptAt: 0,
}]]);

app.use(express.json({ limit: '20kb' }));

function getSeasonCache(season: number): SeasonCache {
  let entry = seasonCache.get(season);
  if (!entry) {
    entry = { data: null, sourceMode: 'live', refreshError: null, refreshPromise: null, lastAttemptAt: 0 };
    seasonCache.set(season, entry);
  }
  return entry;
}

function status(season: number): DataStatus {
  const entry = getSeasonCache(season);
  const data = entry.data;
  const cancellationReason = cancelledSeasons.get(season);
  const sourceDescription = entry.sourceMode === 'bundled'
    ? `Offline-Kopie der HMM-${season}-Rangliste${data?.sourceDate ? `, Quellenstand ${data.sourceDate}` : ''}.`
    : data
      ? `Rangliste der HMM-Saison ${season}, Quellenstand ${data.sourceDate ?? 'nicht angegeben'}.`
      : cancellationReason ?? `Ranglistendaten für die HMM-Saison ${season} sind nicht verfügbar.`;
  return {
    season,
    available: data !== null,
    sourceMode: entry.sourceMode,
    fetchedAt: data?.fetchedAt ?? null,
    sourceDate: data?.sourceDate ?? null,
    playerCount: data?.players.length ?? 0,
    teamCount: data?.teams.length ?? 0,
    sourceClubCount: data?.sourceClubCount ?? 0,
    sourceUrl: cancellationReason ? '' : getRankingSourceUrl(season),
    warnings: [
      sourceDescription,
      ...(entry.refreshError ? [entry.refreshError] : []),
      'Einsatzhistorien werden für den ausgewählten Verein aus den offiziellen Einzelergebnissen geladen.',
      'Einsätze in höheren Ligen sind nicht automatisch enthalten und müssen für §14 manuell angegeben werden.',
    ],
    error: cancellationReason ?? entry.refreshError,
  };
}

async function refresh(season: number): Promise<RankingData> {
  const cancellationReason = cancelledSeasons.get(season);
  if (cancellationReason) throw new Error(cancellationReason);
  const entry = getSeasonCache(season);
  if (entry.refreshPromise) return entry.refreshPromise;
  entry.lastAttemptAt = Date.now();
  entry.refreshPromise = fetchRankingData(season)
    .then((data) => {
      entry.data = data;
      entry.sourceMode = 'live';
      entry.refreshError = null;
      return data;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : '';
      entry.refreshError = message.includes('fetch failed') || message.includes('ECONNREFUSED')
        ? `Der Live-Abruf für die HMM-Saison ${season} ist derzeit nicht erreichbar.`
        : message || `Die Ranglistendaten für Saison ${season} konnten nicht geladen werden.`;
      throw error;
    })
    .finally(() => {
      entry.refreshPromise = null;
    });
  return entry.refreshPromise;
}

async function ensureSeasonData(season: number): Promise<RankingData> {
  const cancellationReason = cancelledSeasons.get(season);
  if (cancellationReason) throw new Error(cancellationReason);
  const entry = getSeasonCache(season);
  if (entry.data) return entry.data;
  if (entry.refreshError && Date.now() - entry.lastAttemptAt < 60_000) {
    throw new Error(entry.refreshError);
  }
  return refresh(season);
}

function readSeason(value: unknown): number | null {
  const parsed = seasonSchema.safeParse(Number(value ?? DEFAULT_SEASON));
  return parsed.success ? parsed.data : null;
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/clubs', (_req, res) => res.json(CLUBS));
app.get('/api/data/status', async (req, res) => {
  const season = readSeason(req.query.season);
  if (season === null) {
    res.status(400).json({ error: 'Bitte wähle ein gültiges Saisonjahr zwischen 2000 und 2100.' });
    return;
  }
  try {
    await ensureSeasonData(season);
  } catch {
    // Status still returns the source URL and the season-specific load error.
  }
  res.json(status(season));
});
app.get('/api/data/teams', async (req, res) => {
  const clubCode = String(req.query.clubCode ?? '').toUpperCase();
  const season = readSeason(req.query.season);
  if (!CLUBS.some(({ code }) => code === clubCode)) {
    res.status(400).json({ error: 'Bitte wähle einen gültigen Verein aus.' });
    return;
  }
  if (season === null) {
    res.status(400).json({ error: 'Bitte wähle ein gültiges Saisonjahr zwischen 2000 und 2100.' });
    return;
  }
  try {
    const data = await ensureSeasonData(season);
    res.json(data.teams.filter((team) => team.clubCode === clubCode));
  } catch (error) {
    res.status(503).json({ error: error instanceof Error ? error.message : `Ranglistendaten für Saison ${season} nicht verfügbar.` });
  }
});

app.post('/api/data/refresh', async (req, res) => {
  const season = readSeason(req.query.season);
  if (season === null) {
    res.status(400).json({ error: 'Bitte wähle ein gültiges Saisonjahr zwischen 2000 und 2100.' });
    return;
  }
  try {
    await refresh(season);
    res.json(status(season));
  } catch {
    const current = status(season);
    res.status(current.available ? 200 : 502).json(current);
  }
});

const requestSchema = z.object({
  season: seasonSchema.default(DEFAULT_SEASON),
  clubCode: z.string().length(3),
  ranking: z.string().trim().min(1).max(6).regex(/^\d{1,3}\s*[aA]?$/),
  targetLeague: leagueSchema,
  targetTeam: z.number().int().positive(),
  context: z.object({
    externalLeagueAppearances: z.number().int().min(0).max(20),
    sameRoundHigher: z.boolean(),
    thirdAppearanceInHigherRound: z.boolean().default(false),
    parallelTeamUsed: z.boolean(),
    latePermitConfirmed: z.boolean(),
  }).optional(),
});

app.post('/api/check', async (req, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success || !CLUBS.some(({ code }) => code === parsed.data?.clubCode)) {
    res.status(400).json({ error: 'Bitte prüfe Ranglistennummer, Verein und Liga.' });
    return;
  }
  let data: RankingData;
  try {
    data = await ensureSeasonData(parsed.data.season);
  } catch (error) {
    const message = error instanceof Error ? error.message : `Ranglistendaten für Saison ${parsed.data.season} nicht verfügbar.`;
    res.status(503).json({ error: `Die Rangliste für HMM ${parsed.data.season} ist nicht verfügbar: ${message}` });
    return;
  }
  const targetTeamExists = data.teams.some((team) => team.clubCode === parsed.data.clubCode
    && team.number === parsed.data.targetTeam
    && team.league === parsed.data.targetLeague);
  if (!targetTeamExists) {
    res.status(400).json({ error: 'Bitte wähle eine verfügbare Zielmannschaft aus.' });
    return;
  }
  const initialResult = evaluateEligibility(data, parsed.data);
  if (!initialResult) {
    res.status(404).json({ error: `Ranglistennummer ${parsed.data.ranking} wurde beim gewählten Verein nicht gefunden.` });
    return;
  }
  const clubTeams = data.teams.filter((team) => team.clubCode === parsed.data.clubCode);
  const appearanceHistory = await fetchClubAppearanceHistory(clubTeams, initialResult.player.ranking, parsed.data.season);
  const result = evaluateEligibility(data, parsed.data, appearanceHistory);
  if (!result) {
    res.status(404).json({ error: `Ranglistennummer ${parsed.data.ranking} wurde beim gewählten Verein nicht gefunden.` });
    return;
  }
  const teamAppearances = result.targetTeam
    ? appearanceHistory.teams.find((team) => team.teamNumber === result.targetTeam?.number && team.league === result.targetTeam.league) ?? null
    : null;
  res.json({ ...result, teamAppearances });
});

if (!production) {
  const vite = await createViteServer({ server: { middlewareMode: true, allowedHosts: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  app.use(express.static('dist'));
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: 'dist' }));
}

app.listen(port, '0.0.0.0', () => {
  console.log(`HMM Check läuft auf Port ${port}.`);
  void refresh(DEFAULT_SEASON).catch((error) => console.error('Ranglisten-Refresh fehlgeschlagen:', error));
});
