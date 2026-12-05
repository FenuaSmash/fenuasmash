package com.tao.fenuasmash.registration;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import com.tao.fenuasmash.player.Gender;

/** The rows of a registration form export, already read and mapped by the web app. */
record ImportRequest(@NotEmpty List<@Valid @NotNull Row> rows) {

	/**
	 * One answer to the form: a player and the events they register in.
	 *
	 * @param clubCity the city of the club, needed only when the club is new
	 * @param playerDecision the organizer's choice when the player matched several profiles
	 * @param registeredAt the time of the answer, or null for now
	 */
	record Row(int rowNumber, @NotBlank String firstName, @NotBlank String lastName, @NotNull LocalDate birthDate,
			@NotNull Gender gender, @NotBlank String clubName, String clubCity, String email, String phone,
			@Valid Decision playerDecision, Instant registeredAt, @NotNull List<@Valid @NotNull Entry> entries) {
	}

	record Entry(@NotNull UUID eventId, @NotNull @Valid Partner partner, @Valid Decision partnerDecision) {
	}

	/** {@code name} is set for {@link PartnerKind#NAMED} only. */
	record Partner(@NotNull PartnerKind kind, String name) {
	}

	enum PartnerKind {

		/** Singles. */
		NONE,

		/** Doubles, looking for a partner. */
		LOOKING,

		/** Doubles with the partner named in the answer. */
		NAMED

	}

	/** {@code playerId} is set for {@link DecisionAction#USE_EXISTING} only. */
	record Decision(@NotNull DecisionAction action, UUID playerId) {
	}

	enum DecisionAction {

		USE_EXISTING, CREATE_NEW

	}

}
