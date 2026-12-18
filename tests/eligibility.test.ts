import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEligibility } from '../server/eligibility';
import { getRankingSourceUrl, parseRankingPage } from '../server/scraper';
import { TARGET_LEAGUES, type RankingData, type TeamAppearanceHistory } from '../shared/types';

const fixture: RankingData = {
  fetchedAt: '2026-10-23T10:00:00.000Z',
  sourceDate: '19. Juni 2026',
  sourceUrl: 'https://example.test',
  sourceClubCount: 1,
  teams: [
    { clubCode: 'STP', number: 2, league: 'Kreisliga', division: 'ADi' },
    { clubCode: 'STP', number: 3, league: 'Kreisklasse', division: 'BMi' },
  ],
  players: [
    { clubCode: 'STP', ranking: '11', name: 'Mara Test', teamNumber: 2, league: 'Kreisliga', reserve: false, lateRegistration: false, inactive: false, rating: 1500 },
    { clubCode: 'STP', ranking: '21', name: 'Timo Reserve', teamNumber: 3, league: 'Kreisklasse', reserve: false, lateRegistration: false, inactive: false, rating: null },
    { clubCode: 'STP', ranking: '31', name: 'Rita Reserve', teamNumber: null, league: null, reserve: true, lateRegistration: false, inactive: false, rating: null },
    { clubCode: 'STP', ranking: '12a', name: 'Anna Nachmeldung', teamNumber: 2, league: 'Kreisliga', reserve: false, lateRegistration: true, inactive: false, rating: null },
  ],
};

test('does not require confirmation for the default zero external appearances', () => {
  const result = evaluateEligibility(fixture, { clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 2 });
  assert.ok(result?.checks.some((item) => item.paragraph === '§14' && item.status === 'pass'));
  assert.ok(result?.checks.some((item) => item.paragraph === '§13' && item.status === 'pass'));
});

test('keeps substitute eligibility unknown when HMM appearance history is missing', () => {
  const result = evaluateEligibility(fixture, { clubCode: 'STP', ranking: '21', targetLeague: 'Kreisliga', targetTeam: 2 });
  assert.equal(result?.verdict, 'conditional');
  assert.ok(result?.checks.some((item) => item.paragraph === '§15' && item.status === 'unknown'));
});

test('blocks a fourth reported substitute appearance', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP', ranking: '21', targetLeague: 'Kreisliga', targetTeam: 2,
  }, appearanceHistory([1, 2, 3]));
  assert.equal(result?.verdict, 'ineligible');
  assert.ok(result?.checks.some((item) => item.paragraph === '§15' && item.status === 'fail'));
});

test('marks one remaining substitute appearance as restricted', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP', ranking: '21', targetLeague: 'Kreisliga', targetTeam: 2,
  }, appearanceHistory([1, 2]));
  assert.equal(result?.verdict, 'conditional');
  assert.equal(result?.remainingSubstitutions, 1);
  assert.match(result?.explanation ?? '', /höchstens einmal/);
});

test('blocks a player who already appeared for a parallel team in the same league', () => {
  const history = appearanceHistory([]);
  history.assignments.push({
    round: 1,
    teamNumber: 4,
    teamName: 'FC St. Pauli IV',
    league: 'Kreisliga',
  });
  const data: RankingData = {
    ...fixture,
    teams: [...fixture.teams, { clubCode: 'STP', number: 4, league: 'Kreisliga', division: 'BDi' }],
  };

  const result = evaluateEligibility(data, {
    clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 2,
  }, history);

  assert.equal(result?.verdict, 'ineligible');
  assert.ok(result?.checks.some((item) => item.paragraph === '§15' && item.status === 'fail'));
  assert.match(result?.checks.find((item) => item.paragraph === '§15' && item.status === 'fail')?.detail ?? '', /andere Mannschaft derselben oder parallelen Klasse/);
});

test('blocks a rostered player from another team in the same league without prior appearances', () => {
  const data: RankingData = {
    ...fixture,
    teams: [...fixture.teams, { clubCode: 'STP', number: 4, league: 'Kreisliga', division: 'BDi' }],
  };

  const result = evaluateEligibility(data, {
    clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 4,
  }, appearanceHistory([]));

  assert.equal(result?.verdict, 'ineligible');
  assert.ok(result?.checks.some((item) => item.paragraph === '§15' && item.status === 'fail'));
  assert.equal(result?.remainingSubstitutions, null);
});

test('allows a rostered player to play for their assigned team in the same league', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 2,
  }, appearanceHistory([]));

  assert.ok(result?.checks.some((item) => item.paragraph === '§13' && item.status === 'pass'));
  assert.equal(result?.checks.some((item) => item.paragraph === '§15' && item.status === 'fail'), false);
});

test('allows Bezirksliga round 1 when the third higher-league appearance happened in a later round', () => {
  const data: RankingData = {
    ...fixture,
    teams: [
      { clubCode: 'STP', number: 2, league: 'Bezirksliga', division: 'A' },
    ],
    players: [{
      ...fixture.players[0],
      teamNumber: 2,
      league: 'Bezirksliga',
    }],
  };

  const result = evaluateEligibility(data, {
    clubCode: 'STP',
    ranking: '11',
    targetLeague: 'Bezirksliga',
    targetTeam: 2,
    context: {
      externalLeagueAppearances: 3,
      sameRoundHigher: false,
      thirdAppearanceInHigherRound: true,
      parallelTeamUsed: false,
      latePermitConfirmed: false,
    },
  }, appearanceHistory([]));

  assert.equal(result?.verdict, 'eligible');
  assert.ok(result?.checks.some((item) => item.paragraph === '§14' && item.status === 'pass'));
});

test('still blocks when the third higher-league appearance is later but another happened in the same round', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP',
    ranking: '11',
    targetLeague: 'Kreisliga',
    targetTeam: 2,
    context: {
      externalLeagueAppearances: 3,
      sameRoundHigher: true,
      thirdAppearanceInHigherRound: true,
      parallelTeamUsed: false,
      latePermitConfirmed: false,
    },
  }, appearanceHistory([]));

  assert.equal(result?.verdict, 'ineligible');
  assert.ok(result?.checks.some((item) => item.paragraph === '§14' && item.status === 'fail'));
});

test('omits Landesliga from target options but keeps it in HMM roster parsing', () => {
  assert.deepEqual(TARGET_LEAGUES, ['Stadtliga', 'Bezirksliga', 'Kreisliga', 'Kreisklasse', 'Basisklasse']);
});

test('blocks three reported external-league appearances under §14', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 2,
    context: { externalLeagueAppearances: 3, sameRoundHigher: false, parallelTeamUsed: false, latePermitConfirmed: false },
  }, appearanceHistory([]));
  assert.ok(result?.checks.some((item) => item.paragraph === '§14' && item.status === 'fail'));
});

test('blocks a reported appearance in a higher league during the same round', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 2,
    context: { externalLeagueAppearances: 1, sameRoundHigher: true, parallelTeamUsed: false, latePermitConfirmed: false },
  }, appearanceHistory([]));
  assert.ok(result?.checks.some((item) => item.paragraph === '§14' && item.status === 'fail'));
});

test('passes §14 for fewer than three reported external appearances without confirmation', () => {
  const result = evaluateEligibility(fixture, {
    clubCode: 'STP', ranking: '11', targetLeague: 'Kreisliga', targetTeam: 2,
    context: { externalLeagueAppearances: 2, sameRoundHigher: false, parallelTeamUsed: false, latePermitConfirmed: false },
  }, appearanceHistory([]));
  assert.ok(result?.checks.some((item) => item.paragraph === '§14' && item.status === 'pass'));
});

test('returns null when a roster number is missing', () => {
  assert.equal(evaluateEligibility(fixture, { clubCode: 'STP', ranking: '999', targetLeague: 'Kreisliga', targetTeam: 2 }), null);
});

function appearanceHistory(rounds: number[], complete = true): TeamAppearanceHistory {
  return {
    assignments: rounds.map((round) => ({
      round,
      teamNumber: 2,
      teamName: 'FC St. Pauli II',
      league: 'Kreisliga',
    })),
    teams: [],
    checkedTeams: 2,
    availableTeams: complete ? 2 : 1,
    complete,
    unavailableTeams: complete ? [] : ['FC St. Pauli III'],
    sourceDate: '24.06.2026',
  };
}

test('parses team assignments and suffix ranks from legacy-encoded HMM HTML', () => {
  const html = `<html><body><p><small>Stand: 19. Juni 2026</small></p><div><a id="STP"></a><pre>
STP 1 Landesliga ADi
  1Müller, Anna                1800 - 100
</pre><pre>
STP 2 Kreisliga BDi
  11Meier, Jörg                 1500 - 10
  12aTest, Alex
</pre><pre>Reserveliste
  31Klein, Max
</pre></div></body></html>`;
  const parsed = parseRankingPage(html);
  assert.equal(parsed.teams.length, 2);
  assert.equal(parsed.teams[0].league, 'Landesliga');
  assert.equal(parsed.players.find((player) => player.ranking === '12a')?.lateRegistration, true);
  assert.equal(parsed.players.find((player) => player.ranking === '31')?.reserve, true);
  assert.equal(parsed.players[0].name, 'Müller, Anna');
});

test('parses archived ranking blocks with varying club locator markup', () => {
  const clubSections = [
    `<div id="STP"><h3>STP</h3><pre>
STP 1 Kreisliga - A
  1 Müller, Anna                1700 - 50
</pre></div>`,
    `<div><a name="STP"></a><h3>STP</h3><pre>
STP 1 Kreisliga - A
  1 Müller, Anna                1700 - 50
</pre></div>`,
    `<pre>
STP 1 Kreisliga - A
  1 Müller, Anna                1700 - 50
</pre>`,
  ];

  for (const section of clubSections) {
    const parsed = parseRankingPage(`<html><body>${section}</body></html>`);
    assert.equal(parsed.teams.length, 1);
    assert.equal(parsed.teams[0].clubCode, 'STP');
    assert.equal(parsed.teams[0].division, '- A');
    assert.equal(parsed.players[0].name, 'Müller, Anna');
  }
});

test('builds season-specific ranking URLs and records the selected season source', () => {
  assert.equal(getRankingSourceUrl(2026), 'https://www.hamburger-schachverband.de/hmm2026/hmm2026_ranglisten.htm');
  assert.equal(getRankingSourceUrl(2025), 'https://www.hamburger-schachverband.de/Archiv/hmm/hmm2025/hmm2025_ranglisten.htm');
  assert.equal(getRankingSourceUrl(2024), 'https://www.hamburger-schachverband.de/Archiv/hmm/hmm2024/hmm2024_ranglisten.htm');
  const html = `<html><body><small>Stand: 2025</small><div><a id="STP"></a><pre>
STP 2 Kreisliga ADi
  11Test, Player
</pre></div></body></html>`;
  const parsed = parseRankingPage(html, undefined, 2025);
  assert.equal(parsed.sourceUrl, getRankingSourceUrl(2025));
});
