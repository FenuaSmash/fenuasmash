package com.tao.fenuasmash.team;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.tao.fenuasmash.player.Gender;
import com.tao.fenuasmash.tournament.Discipline;

/** The line-up of a team for a tie, slot by slot. */
public record LineupResponse(UUID tieId, UUID teamId, LineupStatus status, List<Slot> slots, Instant submittedAt,
		Instant reviewedAt, String rejectionReason) {

	public record Slot(int slot, Discipline discipline, String label, List<LineupPlayer> players) {
	}

	public record LineupPlayer(UUID id, String firstName, String lastName, Gender gender) {
	}

}
