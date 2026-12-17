package com.tao.fenuasmash.draw;

import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class EventResultsController {

	private final DrawService service;

	EventResultsController(DrawService service) {
		this.service = service;
	}

	@GetMapping("/api/events/{eventId}/results")
	EventResultsResponse find(@PathVariable UUID eventId) {
		return service.publicResults(eventId);
	}

}
