package com.tao.fenuasmash.team;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface TieLineupRepository extends JpaRepository<TieLineup, UUID> {

	Optional<TieLineup> findByTieIdAndTeamId(UUID tieId, UUID teamId);

	List<TieLineup> findAllByTieIdIn(List<UUID> tieIds);

	@Query("SELECT count(l) > 0 FROM TieLineup l, Tie t WHERE l.tieId = t.id AND t.tournamentId = :tournamentId")
	boolean existsByTournament(UUID tournamentId);

	/** Whether the player is in a validated line-up of the team. */
	@Query("SELECT count(l) > 0 FROM TieLineup l JOIN l.entries e WHERE l.teamId = :teamId AND e.playerId = :playerId"
			+ " AND l.status = com.tao.fenuasmash.team.LineupStatus.VALIDATED")
	boolean existsValidatedWithPlayer(UUID teamId, UUID playerId);

}
