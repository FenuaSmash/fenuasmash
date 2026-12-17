package com.tao.fenuasmash.match;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface ScoreCorrectionRepository extends JpaRepository<ScoreCorrection, UUID> {

	List<ScoreCorrection> findAllByMatchIdOrderByCorrectedAt(UUID matchId);

	boolean existsByMatchId(UUID matchId);

}
