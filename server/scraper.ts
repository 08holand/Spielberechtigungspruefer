import * as cheerio from 'cheerio';
import { CLUBS } from '../shared/clubs';
import { LEAGUES, type League, type Player, type RankingData, type Team } from '../shared/types';

export const DEFAULT_SEASON = 2026;
const SOURCE_ROOT = 'https://www.hamburger-schachverband.de';
const ARCHIVE_SEASON_THRESHOLD = 2025;

export function getRankingSourceUrl(season = DEFAULT_SEASON): string {
  if (season <= ARCHIVE_SEASON_THRESHOLD) {
    return `${SOURCE_ROOT}/Archiv/hmm/hmm${season}/hmm${season}_ranglisten.htm`;
  }
  return `${SOURCE_ROOT}/hmm${season}/hmm${season}_ranglisten.htm`;
}

export const SOURCE_URL = getRankingSourceUrl();

const leaguePattern = new RegExp(`(${LEAGUES.join('|')})`, 'i');

export function parseRankingPage(html: string, fetchedAt = new Date().toISOString(), season = DEFAULT_SEASON): RankingData {
  const $ = cheerio.load(html);
  const players: Player[] = [];
  const teams: Team[] = [];
  const knownCodes = new Set(CLUBS.map(({ code }) => code));
  const sectionStates = new Map<unknown, {
    currentClubCode: string | null;
    currentTeam: Team | null;
    reserveList: boolean;
  }>();

  // Archive markup varies: some years use club anchors, others put data in
  // plain preformatted blocks. Team headers themselves carry the club code.
  $('pre').each((_, pre) => {
    const sectionElement = $(pre).closest('div').get(0) ?? $(pre).parent().get(0);
    if (!sectionElement) return;
    let state = sectionStates.get(sectionElement);
    if (!state) {
      state = { currentClubCode: null, currentTeam: null, reserveList: false };
      sectionStates.set(sectionElement, state);
    }
    const lines = $(pre).text().split(/\r?\n/).map((line) => line.replace(/\u00a0/g, ' '));
    for (const line of lines) {
      if (/Reserveliste/i.test(line)) {
        state.reserveList = true;
        state.currentTeam = null;
        continue;
      }

      const teamMatch = line.match(/^\s*([A-Z]{3})\s+(\d+)\s+(.+)$/);
      const foundLeague = line.match(leaguePattern);
      if (teamMatch && knownCodes.has(teamMatch[1]) && foundLeague) {
        state.currentClubCode = teamMatch[1];
        const league = LEAGUES.find((item) => item.toLowerCase() === foundLeague[1].toLowerCase()) as League;
        const leagueIndex = teamMatch[3].toLowerCase().indexOf(foundLeague[1].toLowerCase());
        state.currentTeam = {
          clubCode: state.currentClubCode,
          number: Number(teamMatch[2]),
          league,
          division: teamMatch[3].slice(leagueIndex + foundLeague[1].length).trim(),
        };
        teams.push(state.currentTeam);
        state.reserveList = false;
        continue;
      }

      const playerMatch = line.match(/^\s*(\d{1,3})(a?)\s*(.+?)\s*$/);
      if (!playerMatch || !state.currentClubCode) continue;
      const ranking = `${playerMatch[1]}${playerMatch[2]}`;
      let nameAndRating = playerMatch[3].trim();
      const ratingMatch = nameAndRating.match(/\s{2,}(\d+)\s+-/);
      let rating: number | null = null;
      if (ratingMatch?.index !== undefined) {
        rating = Number(ratingMatch[1]);
        nameAndRating = nameAndRating.slice(0, ratingMatch.index).trim();
      }
      if (!nameAndRating || /^\d{4,}$/.test(nameAndRating)) continue;

      players.push({
        clubCode: state.currentClubCode,
        ranking,
        name: nameAndRating,
        teamNumber: state.currentTeam?.number ?? null,
        league: state.currentTeam?.league ?? null,
        reserve: state.reserveList || !state.currentTeam,
        lateRegistration: playerMatch[2] === 'a',
        inactive: false,
        rating,
      });
    }
  });

  const sourceDate = $('small').toArray()
    .map((el) => $(el).text().trim())
    .find((value) => /Stand:/i.test(value))
    ?.replace(/^Stand:\s*/i, '') ?? null;

  if (players.length === 0 || teams.length === 0) {
    throw new Error('Die HMM-Ranglistenseite konnte nicht gelesen werden. Das Format der Quelle könnte sich geändert haben.');
  }

  return {
    players,
    teams: teams.sort((a, b) => a.clubCode.localeCompare(b.clubCode) || a.number - b.number),
    fetchedAt,
    sourceDate,
    sourceUrl: getRankingSourceUrl(season),
    sourceClubCount: new Set(teams.map(({ clubCode }) => clubCode)).size,
  };
}

export async function fetchRankingData(season = DEFAULT_SEASON): Promise<RankingData> {
  const sourceUrl = getRankingSourceUrl(season);
  const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(12_000) });
  if (response.status === 404) throw new Error(`Für die HMM-Saison ${season} wurde keine Ranglistenseite gefunden.`);
  if (!response.ok) throw new Error(`Der HMM-Server antwortet für Saison ${season} mit HTTP ${response.status}.`);
  const bytes = await response.arrayBuffer();
  // The federation page is served in the legacy Windows-1252 encoding.
  const html = new TextDecoder('windows-1252').decode(bytes);
  return parseRankingPage(html, new Date().toISOString(), season);
}
