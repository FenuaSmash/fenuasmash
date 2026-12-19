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
class TieController {

	private final TieService service;

	TieController(TieService service) {
		this.service = service;
	}

	@GetMapping("/events/{eventId}/ties")
	List<TieResponse> findAllByEvent(@PathVariable UUID eventId) {
		return service.findAllByEvent(eventId);
	}

	@PostMapping("/events/{eventId}/ties")
	ResponseEntity<TieResponse> create(@PathVariable UUID eventId, @Valid @RequestBody TeamRequests.CreateTie request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.create(eventId, request));
	}

	@GetMapping("/ties/{id}")
	TieResponse findById(@PathVariable UUID id) {
		return service.findById(id);
	}

	@PatchMapping("/ties/{id}")
	TieResponse reschedule(@PathVariable UUID id, @Valid @RequestBody TeamRequests.RescheduleTie request) {
		return service.reschedule(id, request);
	}

	@DeleteMapping("/ties/{id}")
	ResponseEntity<Void> delete(@PathVariable UUID id) {
		service.delete(id);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/ties/{id}/matches")
	List<TieMatchResponse> findMatches(@PathVariable UUID id) {
		return service.findMatches(id);
	}

	@GetMapping("/ties/{id}/lineups/{teamId}")
	LineupResponse findLineup(@PathVariable UUID id, @PathVariable UUID teamId,
			@AuthenticationPrincipal TokenClaims claims) {
		return service.findLineup(id, teamId, claims);
	}

	@PutMapping("/ties/{id}/lineups/{teamId}")
	LineupResponse saveLineup(@PathVariable UUID id, @PathVariable UUID teamId,
			@Valid @RequestBody TeamRequests.SaveLineup request, @AuthenticationPrincipal TokenClaims claims) {
		return service.saveLineup(id, teamId, request, claims);
	}

	@PostMapping("/ties/{id}/lineups/{teamId}/validate")
	LineupResponse validateLineup(@PathVariable UUID id, @PathVariable UUID teamId) {
		return service.validateLineup(id, teamId);
	}

	@PostMapping("/ties/{id}/lineups/{teamId}/reject")
	LineupResponse rejectLineup(@PathVariable UUID id, @PathVariable UUID teamId,
			@Valid @RequestBody TeamRequests.RejectLineup request) {
		return service.rejectLineup(id, teamId, request.reason());
	}

}
