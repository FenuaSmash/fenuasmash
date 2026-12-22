package com.tao.fenuasmash.registration;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import com.tao.fenuasmash.player.Gender;

/**
 * An online registration.
 *
 * @param player the player, or the first player of the pair; null for a team
 * @param registrationId the registration created when accepted (players and pairs)
 * @param teamId the team created when accepted (teams)
 */
public record RegistrationRequestResponse(UUID id, UUID tournamentId, UUID eventId, RequestKind kind,
		RequestStatus status, String email, RequestedPlayer player, RequestedPlayer partner, String phone,
		String teamName, UUID teamClubId, Instant submittedAt, Instant reviewedAt, String rejectionReason,
		UUID registrationId, UUID teamId) {

	/**
	 * @param existingPlayerId the profile with the same name and birth date, used when the
	 * request is accepted; null when none (a profile is then created) or several
	 */
	public record RequestedPlayer(String firstName, String lastName, Gender gender, LocalDate birthDate, UUID clubId,
			UUID existingPlayerId) {
	}

}
