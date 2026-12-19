package com.tao.fenuasmash.team;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tao.fenuasmash.common.security.TokenClaims;

@RestController
@RequestMapping("/api")
class TeamController {

	private final TeamService service;

	TeamController(TeamService service) {
		this.service = service;
	}

	@GetMapping("/tournaments/{tournamentId}/team-rules")
	TeamRulesResponse findRules(@PathVariable UUID tournamentId) {
		return service.findRules(tournamentId);
	}

	@PutMapping("/tournaments/{tournamentId}/team-rules")
	TeamRulesResponse saveRules(@PathVariable UUID tournamentId, @Valid @RequestBody TeamRulesRequest request) {
		return service.saveRules(tournamentId, request);
	}

	@GetMapping("/events/{eventId}/teams")
	List<TeamResponse> findAllByEvent(@PathVariable UUID eventId, @AuthenticationPrincipal TokenClaims claims) {
		return service.findAllByEvent(eventId, claims);
	}

	@PostMapping("/events/{eventId}/teams")
	ResponseEntity<TeamResponse> create(@PathVariable UUID eventId, @Valid @RequestBody TeamRequests.SaveTeam request,
			@AuthenticationPrincipal TokenClaims claims) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.create(eventId, request, claims));
	}

	@GetMapping("/teams/mine")
	List<TeamResponse> findMine(@AuthenticationPrincipal TokenClaims claims) {
		return service.findMine(claims);
	}

	@GetMapping("/teams/{id}")
	TeamResponse findById(@PathVariable UUID id, @AuthenticationPrincipal TokenClaims claims) {
		return service.findById(id, claims);
	}

	@PatchMapping("/teams/{id}")
	TeamResponse update(@PathVariable UUID id, @Valid @RequestBody TeamRequests.SaveTeam request,
			@AuthenticationPrincipal TokenClaims claims) {
		return service.update(id, request, claims);
	}

	@DeleteMapping("/teams/{id}")
	ResponseEntity<Void> delete(@PathVariable UUID id) {
		service.delete(id);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/teams/{id}/members")
	TeamResponse addMember(@PathVariable UUID id, @Valid @RequestBody TeamRequests.AddMember request,
			@AuthenticationPrincipal TokenClaims claims) {
		return service.addMember(id, request.playerId(), claims);
	}

	@DeleteMapping("/teams/{id}/members/{playerId}")
	TeamResponse removeMember(@PathVariable UUID id, @PathVariable UUID playerId,
			@AuthenticationPrincipal TokenClaims claims) {
		return service.removeMember(id, playerId, claims);
	}

}
