package com.tao.fenuasmash.team;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface TieRepository extends JpaRepository<Tie, UUID> {

	List<Tie> findAllByEventIdOrderByStartsAt(UUID eventId);

	@Query("SELECT count(t) > 0 FROM Tie t WHERE t.teamAId = :teamId OR t.teamBId = :teamId")
	boolean existsByTeam(UUID teamId);

}
