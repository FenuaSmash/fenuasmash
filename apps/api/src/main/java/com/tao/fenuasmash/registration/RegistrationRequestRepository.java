package com.tao.fenuasmash.registration;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface RegistrationRequestRepository extends JpaRepository<RegistrationRequest, UUID> {

	List<RegistrationRequest> findAllByTournamentIdOrderBySubmittedAt(UUID tournamentId);

	List<RegistrationRequest> findAllByTournamentIdAndStatusOrderBySubmittedAt(UUID tournamentId,
			RequestStatus status);

	List<RegistrationRequest> findAllByEventIdAndStatus(UUID eventId, RequestStatus status);

}
