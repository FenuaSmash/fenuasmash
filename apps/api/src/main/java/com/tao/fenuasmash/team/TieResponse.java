package com.tao.fenuasmash.team;

import java.time.Instant;
import java.util.UUID;

/**
 * A tie between two teams.
 *
 * @param lineupDeadline the team managers enter their line-ups before this moment
 * @param lineupA status of the line-up of team A, null when not entered yet
 */
public record TieResponse(UUID id, UUID tournamentId, UUID eventId, TeamRef teamA, TeamRef teamB, Instant startsAt,
		Instant lineupDeadline, LineupStatus lineupA, LineupStatus lineupB, Instant createdAt) {

	public record TeamRef(UUID id, String name) {
	}

}
