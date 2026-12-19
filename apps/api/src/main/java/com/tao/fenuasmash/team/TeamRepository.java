package com.tao.fenuasmash.team;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface TeamRepository extends JpaRepository<Team, UUID> {

	List<Team> findAllByEventIdOrderByName(UUID eventId);

	List<Team> findAllByManagerAccountIdOrderByName(UUID managerAccountId);

	@Query("SELECT count(t) > 0 FROM Team t WHERE t.eventId = :eventId AND lower(t.name) = lower(:name) AND t.id <> :exceptId")
	boolean existsByEventIdAndName(UUID eventId, String name, UUID exceptId);

	/** The team of the tournament the player plays for, if any. */
	@Query("SELECT t FROM Team t JOIN t.members m WHERE t.tournamentId = :tournamentId AND m.playerId = :playerId")
	Optional<Team> findByTournamentIdAndMember(UUID tournamentId, UUID playerId);

}
