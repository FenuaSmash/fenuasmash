package com.tao.fenuasmash.team;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The request bodies of teams, ties and line-ups. */
final class TeamRequests {

	private TeamRequests() {
	}

	/** @param managerAccountId a TEAM_MANAGER account, or null */
	record SaveTeam(@NotBlank @Size(max = 100) String name, UUID clubId, UUID managerAccountId) {
	}

	record AddMember(@NotNull UUID playerId) {
	}

	record CreateTie(@NotNull UUID teamAId, @NotNull UUID teamBId, @NotNull Instant startsAt) {
	}

	record RescheduleTie(@NotNull Instant startsAt) {
	}

	record SaveLineup(@NotNull @Size(max = 20) List<@Valid @NotNull SlotPlayers> slots) {
	}

	/** @param playerIds one player in singles, two in doubles */
	record SlotPlayers(@NotNull @Min(1) Integer slot, @NotNull @Size(min = 1, max = 2) List<@NotNull UUID> playerIds) {
	}

	record RejectLineup(@NotBlank @Size(max = 500) String reason) {
	}

}
