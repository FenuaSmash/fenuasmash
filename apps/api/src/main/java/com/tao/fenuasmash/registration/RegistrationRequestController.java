package com.tao.fenuasmash.registration;

import java.util.List;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class RegistrationRequestController {

	private final RegistrationRequestService service;

	RegistrationRequestController(RegistrationRequestService service) {
		this.service = service;
	}

	@PostMapping("/events/{eventId}/registration-requests")
	ResponseEntity<RegistrationRequestResponse> submit(@PathVariable UUID eventId,
			@Valid @RequestBody RegistrationRequestBodies.Submit form, HttpServletRequest httpRequest) {
		return ResponseEntity.status(HttpStatus.CREATED)
			.body(service.submit(eventId, form, httpRequest.getRemoteAddr()));
	}

	@GetMapping("/tournaments/{tournamentId}/registration-requests")
	List<RegistrationRequestResponse> findAll(@PathVariable UUID tournamentId,
			@RequestParam(required = false) RequestStatus status) {
		return service.findAll(tournamentId, status);
	}

	@GetMapping("/registration-requests/{id}")
	RegistrationRequestResponse findById(@PathVariable UUID id) {
		return service.findById(id);
	}

	@PostMapping("/registration-requests/{id}/accept")
	RegistrationRequestResponse accept(@PathVariable UUID id,
			@RequestBody(required = false) RegistrationRequestBodies.Accept choice) {
		return service.accept(id, (choice != null) ? choice : new RegistrationRequestBodies.Accept(null, null));
	}

	@PostMapping("/registration-requests/{id}/reject")
	RegistrationRequestResponse reject(@PathVariable UUID id,
			@Valid @RequestBody RegistrationRequestBodies.Reject request) {
		return service.reject(id, request.reason());
	}

}
