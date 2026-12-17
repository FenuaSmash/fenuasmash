package com.tao.fenuasmash.match;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tao.fenuasmash.common.security.TokenClaims;

@RestController
@RequestMapping("/api/matches/{matchId}/score-corrections")
class ScoreCorrectionController {

	private final ScoreCorrectionService service;

	ScoreCorrectionController(ScoreCorrectionService service) {
		this.service = service;
	}

	@GetMapping
	List<ScoreCorrectionResponse> findAll(@PathVariable UUID matchId) {
		return service.findAllByMatch(matchId);
	}

	@PostMapping
	MatchResponse correct(@PathVariable UUID matchId, @Valid @RequestBody CorrectScoreRequest request,
			@AuthenticationPrincipal TokenClaims author) {
		return service.correct(matchId, request, author.userId());
	}

}
