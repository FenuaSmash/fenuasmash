package com.tao.fenuasmash.registration;

import java.util.List;
import java.util.UUID;

import com.tao.fenuasmash.player.PlayerSummary;

/** What an import did, or would do with {@code dryRun}, row by row. */
record ImportReport(boolean dryRun, Summary summary, List<RowReport> rows) {

	record Summary(int rows, int rowsWithIssues, int playersMatched, int playersToCreate, int playersToConfirm,
			int confirmed, int pendingPartner, int lookingForPartner) {
	}

	record RowReport(int rowNumber, boolean imported, PlayerMatch playerMatch, List<EntryReport> entries,
			List<Issue> issues) {
	}

	/** {@code status} is null when the entry is refused: see {@code issues}. */
	record EntryReport(UUID eventId, RegistrationStatus status, PlayerMatch partnerMatch, List<Issue> issues) {
	}

	record PlayerMatch(MatchResult result, UUID selectedPlayerId, List<Candidate> candidates) {

		PlayerMatch select(UUID playerId) {
			return new PlayerMatch(result, playerId, candidates);
		}

	}

	record Candidate(PlayerSummary player, double score, List<MatchReason> reasons) {
	}

	enum MatchResult {

		EXACT, PROBABLE, AMBIGUOUS, NONE

	}

	enum MatchReason {

		SAME_NAME, SIMILAR_NAME, SAME_BIRTH_DATE, DIFFERENT_BIRTH_DATE, SAME_CLUB, OTHER_ROW_OF_FILE

	}

	record Issue(String code, String message) {
	}

}
