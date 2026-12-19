package com.tao.fenuasmash.team;

import java.time.Instant;
import java.util.UUID;

/**
 * A tie between two teams.
 *
 * @param lineupDeadline the team managers enter their line-ups before this moment
 * @param lineupA status of the line-up of team A, null when not entered yet
 * @param matchCount the matches of the tie, created once both line-ups are validated
 * @param pointsA the result of team A: 1 match won = 1 point
 */
public record TieResponse(UUID id, UUID tournamentId, UUID eventId, TeamRef teamA, TeamRef teamB, Instant startsAt,
		Instant lineupDeadline, LineupStatus lineupA, LineupStatus lineupB, int matchCount, int pointsA, int pointsB,
		Instant createdAt) {

	public record TeamRef(UUID id, String name) {
	}

}
