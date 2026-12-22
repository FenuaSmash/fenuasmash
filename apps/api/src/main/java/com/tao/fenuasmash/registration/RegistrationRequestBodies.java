package com.tao.fenuasmash.registration;

import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Size;

import com.tao.fenuasmash.player.Gender;

/** The request bodies of online registrations. */
final class RegistrationRequestBodies {

	private RegistrationRequestBodies() {
	}

	/**
	 * The online registration form: a player (and a partner in doubles), or a team in a team
	 * tournament.
	 *
	 * @param email where the organizer answers
	 */
	record Submit(@NotBlank @Email @Size(max = 254) String email, @Valid PlayerForm player, @Valid PlayerForm partner,
			@Size(max = 30) String phone, @Valid TeamForm team) {
	}

	record PlayerForm(@NotBlank @Size(max = 100) String firstName, @NotBlank @Size(max = 100) String lastName,
			@NotNull Gender gender, @NotNull @Past LocalDate birthDate, @NotNull UUID clubId) {
	}

	record TeamForm(@NotBlank @Size(max = 100) String name, UUID clubId) {
	}

	/**
	 * @param playerId the existing profile of the player, when the organizer picks one; else
	 * the profile with the same name and birth date, or a new one
	 * @param partnerId the same for the partner
	 */
	record Accept(UUID playerId, UUID partnerId) {
	}

	record Reject(@NotBlank @Size(max = 500) String reason) {
	}

}
