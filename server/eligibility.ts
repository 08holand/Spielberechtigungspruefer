import { LEAGUES, type AppearanceContext, type CheckInput, type EligibilityResult, type League, type RankingData, type RuleCheck, type Team, type TeamAppearanceHistory } from '../shared/types';

function rankingKey(value: string): string {
  const match = value.trim().match(/^(\d+)\s*([aA]?)$/);
  return match ? `${Number(match[1])}${match[2].toLowerCase()}` : value.trim().toLowerCase();
}

function leagueIndex(league: League | null): number {
  return league ? LEAGUES.indexOf(league) : -1;
}

function check(paragraph: string, title: string, detail: string, status: RuleCheck['status']): RuleCheck {
  return { paragraph, title, detail, status };
}

const unknownContext: AppearanceContext = {
  externalLeagueAppearances: 0,
  sameRoundHigher: false,
  thirdAppearanceInHigherRound: false,
  parallelTeamUsed: false,
  latePermitConfirmed: false,
};

export function evaluateEligibility(
  data: RankingData,
  input: CheckInput,
  appearanceHistory: TeamAppearanceHistory | null = null,
): EligibilityResult | null {
  const player = data.players.find(
    (entry) => entry.clubCode === input.clubCode && rankingKey(entry.ranking) === rankingKey(input.ranking),
  );
  if (!player) return null;

  const context = input.context ?? unknownContext;
  const targetTeam: Team | null = data.teams.find(
    (team) => team.clubCode === input.clubCode
      && team.number === input.targetTeam
      && team.league === input.targetLeague,
  ) ?? null;
  const clubTeams = data.teams.filter((team) => team.clubCode === input.clubCode);
  const lowestTeamNumber = clubTeams.length ? Math.max(...clubTeams.map(({ number }) => number)) : null;
  const assignments = appearanceHistory?.assignments ?? [];
  const historyComplete = appearanceHistory?.complete ?? false;
  const recordedSubstituteAppearances = assignments.filter((appearance) => player.reserve
    ? appearance.teamNumber !== lowestTeamNumber
    : player.teamNumber !== null && appearance.teamNumber < player.teamNumber).length;
  const recordedParallelTeamUse = Boolean(targetTeam && assignments.some(
    (appearance) => appearance.teamNumber !== targetTeam.number && appearance.league === targetTeam.league,
  ));
  const substituteAppearances = recordedSubstituteAppearances;
  const hasSubstituteLimitReached = recordedSubstituteAppearances >= 3;
  const parallelTeamUsed = recordedParallelTeamUse || context.parallelTeamUsed;
  const rules: RuleCheck[] = [];
  const warnings: string[] = appearanceHistory
    ? [
      historyComplete
        ? `Die Saison-Einsatzhistorie wurde für alle ${appearanceHistory.checkedTeams} HMM-Mannschaften dieses Vereins geladen.`
        : `Die Saison-Einsatzhistorie ist unvollständig (${appearanceHistory.availableTeams} von ${appearanceHistory.checkedTeams} Mannschaftsseiten geladen).`,
      ...(appearanceHistory.unavailableTeams.length
        ? [`Nicht abrufbar: ${appearanceHistory.unavailableTeams.join(', ')}.`]
        : []),
      'Höhere Wettbewerbe wie Oberliga und Bundesliga sind nicht in den HMM-Ergebnissen enthalten und müssen für §14 manuell angegeben werden.',
    ]
    : [
      'Die Rangliste enthält keine vereinsweite Einsatzhistorie. Ohne HMM-Ergebnisdaten bleibt die Einsatzprüfung offen.',
      'Höhere Wettbewerbe wie Oberliga und Bundesliga sind nicht in den HMM-Ergebnissen enthalten und müssen für §14 manuell angegeben werden.',
    ];

  if (player.lateRegistration && !context.latePermitConfirmed) {
    rules.push(check('§16', 'Nachmeldung und Spielberechtigung', 'Die a-Nummer ist in der Rangliste. Ob die erforderliche Spielgenehmigung vorliegt, muss noch bestätigt werden.', 'unknown'));
  } else if (player.lateRegistration) {
    rules.push(check('§16', 'Nachmeldung und Spielberechtigung', 'Die notwendige Spielgenehmigung wurde als vorhanden angegeben.', 'pass'));
  } else {
    rules.push(check('§16', 'Nachmeldung', 'Keine a-Nummer erkannt; für diesen Spieler ist die Nachmelderegel nicht einschlägig.', 'pass'));
  }

  if (context.sameRoundHigher) {
    rules.push(check('§14', 'Einsatz in derselben Runde', 'Ein Einsatz in einer höheren Spielklasse in derselben Runde schließt die Aufstellung in einer HMM-Liga aus.', 'fail'));
  } else if (context.externalLeagueAppearances >= 3 && !context.thirdAppearanceInHigherRound) {
    rules.push(check('§14', 'Einsätze in höheren Spielklassen', 'Mindestens drei Einsätze in höheren, nicht zur HMM gehörenden Ligen angegeben; ein Einsatz in einer niedrigeren HMM-Liga ist nicht zulässig.', 'fail'));
  } else if (context.externalLeagueAppearances >= 3 && context.thirdAppearanceInHigherRound) {
    rules.push(check('§14', 'Einsätze in höheren Spielklassen', 'Der dritte Einsatz in einer höheren Spielklasse erfolgte erst in einer späteren Runde und kein Einsatz fand in derselben Runde statt; der Einsatz ist nach §14 zulässig.', 'pass'));
  } else {
    rules.push(check('§14', 'Einsätze in höheren Spielklassen', `Die angegebenen ${context.externalLeagueAppearances} Einsätze und der Rundeneinsatz begründen keine Sperre nach §14.`, 'pass'));
  }

  if (!targetTeam) {
    rules.push(check('§13', 'Mannschaft und Brettfolge', 'Für diese Klasse ist keine Zielmannschaft in der veröffentlichten Rangliste verfügbar. Die Mannschaftszuordnung und Brettfolge lassen sich deshalb nicht bestätigen.', 'unknown'));
  } else if (player.reserve && lowestTeamNumber === targetTeam.number) {
    rules.push(check('§13', 'Reserveliste und Zielmannschaft', 'Die Reserveliste darf laut Regelung unbegrenzt in der niedrigsten Mannschaft eingesetzt werden.', 'pass'));
  } else if (player.reserve) {
    if (hasSubstituteLimitReached) {
      rules.push(check('§15', 'Ersatzeinsätze', `Bereits ${recordedSubstituteAppearances} Ersatzeinsätze erfasst; ein weiterer Einsatz in einer höheren Mannschaft ist nicht zulässig.`, 'fail'));
    } else if (!historyComplete) {
      rules.push(check('§15', 'Ersatzeinsätze', 'Die Einsatzhistorie ist nicht vollständig genug, um die bisherigen Ersatzeinsätze sicher zu zählen.', 'unknown'));
    } else {
      rules.push(check('§15', 'Ersatzeinsätze', `Noch ${Math.max(0, 3 - substituteAppearances)} von 3 Ersatzeinsätzen verfügbar.`, 'pass'));
    }
  } else if (!player.teamNumber || !player.league) {
    rules.push(check('§13', 'Mannschaftszuordnung', 'Für diesen Eintrag ist keine reguläre Mannschaftszuordnung in der Quelle erkennbar.', 'unknown'));
  } else if (targetTeam.number === player.teamNumber && targetTeam.league === player.league) {
    rules.push(check('§13', 'Mannschaftszuordnung', `Spieler ist für Mannschaft ${player.teamNumber} gemeldet; die Ranglistennummer ist maßgeblich für die Brettfolge.`, 'pass'));
  } else if (leagueIndex(targetTeam.league) > leagueIndex(player.league)) {
    rules.push(check('§13', 'Spiel in einer niedrigeren Mannschaft', `Die Meldung für Mannschaft ${player.teamNumber} belegt keine Spielberechtigung für die niedrigere Mannschaft ${targetTeam.number}.`, 'fail'));
  } else {
    const parallelClass = targetTeam.league === player.league;
    if (parallelClass) {
      rules.push(check('§15', 'Parallele Mannschaften', `Der Spieler ist für Mannschaft ${player.teamNumber} gemeldet und darf nicht für eine andere Mannschaft derselben oder parallelen Liga spielen.`, 'fail'));
    } else if (hasSubstituteLimitReached) {
      rules.push(check('§15', 'Ersatzeinsätze', `Bereits ${recordedSubstituteAppearances} Ersatzeinsätze aus einer niedrigeren Mannschaft erfasst.`, 'fail'));
    } else if (!historyComplete) {
      rules.push(check('§15', 'Ersatzeinsätze', 'Die Einsatzhistorie ist nicht vollständig genug, um die bisherigen Ersatzeinsätze sicher zu zählen.', 'unknown'));
    } else {
      rules.push(check('§15', 'Ersatzeinsätze', `Ersatz aus Mannschaft ${player.teamNumber}; noch ${Math.max(0, 3 - substituteAppearances)} von 3 Ersatzeinsätzen verfügbar.`, 'pass'));
    }
  }

  if (parallelTeamUsed && !rules.some((rule) => rule.paragraph === '§15' && rule.status === 'fail')) {
    rules.push(check('§15', 'Mehrfachaufstellung', 'Ein Einsatz für eine andere Mannschaft derselben oder parallelen Klasse wurde festgestellt oder angegeben.', 'fail'));
  } else if (historyComplete && targetTeam && !parallelTeamUsed) {
    rules.push(check('§15', 'Mehrfachaufstellung', 'Kein Einsatz für eine weitere Mannschaft derselben oder parallelen Klasse angegeben.', 'pass'));
  }

  const hasFailure = rules.some((rule) => rule.status === 'fail');
  const hasUnknown = rules.some((rule) => rule.status === 'unknown');
  const isSubstitute = player.reserve || Boolean(
    targetTeam && player.teamNumber !== targetTeam.number && targetTeam.league !== player.league,
  );
  const substituteHistoryConfirmed = historyComplete || recordedSubstituteAppearances >= 3;
  const remainingSubstitutions = substituteHistoryConfirmed && isSubstitute && !(player.reserve && lowestTeamNumber === targetTeam?.number)
    ? Math.max(0, 3 - substituteAppearances)
    : null;
  const restricted = remainingSubstitutions === 1;
  const verdict: EligibilityResult['verdict'] = hasFailure ? 'ineligible' : hasUnknown || restricted ? 'conditional' : 'eligible';
  return {
    verdict,
    title: verdict === 'eligible' ? 'Spielberechtigt' : verdict === 'ineligible' ? 'Nicht spielberechtigt' : 'Noch nicht abschließend prüfbar',
    explanation: restricted
      ? 'Der Einsatz ist laut den angegebenen bisherigen Einsätzen noch höchstens einmal als Ersatzspieler möglich (§15).'
      : verdict === 'eligible'
      ? 'Die geprüften Angaben zeigen keine Sperre. Bitte gleiche die Einsatzhistorie vor dem Aufstellen mit den offiziellen Spielberichten ab.'
      : verdict === 'ineligible'
        ? 'Mindestens eine angegebene oder aus der Rangliste erkennbare Regel steht dem Einsatz entgegen.'
        : 'Die Rangliste allein reicht für eine sichere Entscheidung nicht aus. Ergänze die Einsatzhistorie und gleiche sie mit den offiziellen Spielberichten ab.',
    player,
    targetTeam,
    teamAppearances: null,
    appearanceHistory,
    remainingSubstitutions,
    checks: rules,
    warnings,
    fetchedAt: data.fetchedAt,
  };
}
