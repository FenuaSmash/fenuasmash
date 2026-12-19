package com.tao.fenuasmash.team;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.tao.fenuasmash.player.PlayerSummary;

/**
 * A team.
 *
 * @param issues the team conditions it does not meet yet (size, women, men): a line-up needs none
 * @param players the players, only for organizers, clubs and its manager; null otherwise
 */
public record TeamResponse(UUID id, UUID tournamentId, UUID eventId, String name, UUID clubId, String clubName,
		UUID managerAccountId, int playerCount, List<LineupIssue> issues, List<PlayerSummary> players,
		Instant createdAt) {
}
