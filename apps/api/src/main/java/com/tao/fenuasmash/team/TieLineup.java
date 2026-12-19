package com.tao.fenuasmash.team;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

/**
 * The line-up of a team for a tie: who plays each match (slot) of the tie.
 */
@Entity
@Table(name = "tie_lineup")
class TieLineup {

	@Id
	private UUID id;

	@Column(name = "tie_id", nullable = false, updatable = false)
	private UUID tieId;

	@Column(name = "team_id", nullable = false, updatable = false)
	private UUID teamId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private LineupStatus status;

	@Column(name = "submitted_at", nullable = false)
	private Instant submittedAt;

	@Column(name = "reviewed_at")
	private Instant reviewedAt;

	@Column(name = "rejection_reason", length = 500)
	private String rejectionReason;

	/** In slot order, then player order within the slot. */
	@ElementCollection
	@CollectionTable(name = "tie_lineup_entry", joinColumns = @JoinColumn(name = "lineup_id"))
	@OrderColumn(name = "sort_order")
	private List<Entry> entries = new ArrayList<>();

	@Embeddable
	record Entry(@Column(name = "slot", nullable = false) int slot,
			@Column(name = "player_id", nullable = false) UUID playerId) {
	}

	protected TieLineup() {
	}

	TieLineup(UUID tieId, UUID teamId) {
		this.id = UUID.randomUUID();
		this.tieId = tieId;
		this.teamId = teamId;
	}

	/** Replaces the players; the line-up waits for the organizer again. */
	void submit(Map<Integer, List<UUID>> playersBySlot, Instant now) {
		entries.clear();
		playersBySlot.forEach((slot, players) -> players.forEach((player) -> entries.add(new Entry(slot, player))));
		status = LineupStatus.SUBMITTED;
		submittedAt = now.truncatedTo(ChronoUnit.MICROS);
		reviewedAt = null;
		rejectionReason = null;
	}

	void validate(Instant now) {
		status = LineupStatus.VALIDATED;
		reviewedAt = now.truncatedTo(ChronoUnit.MICROS);
		rejectionReason = null;
	}

	void reject(String reason, Instant now) {
		status = LineupStatus.REJECTED;
		reviewedAt = now.truncatedTo(ChronoUnit.MICROS);
		rejectionReason = reason;
	}

	/** The players of each slot, in slot order. */
	Map<Integer, List<UUID>> playersBySlot() {
		Map<Integer, List<UUID>> players = new LinkedHashMap<>();
		for (Entry entry : entries) {
			players.computeIfAbsent(entry.slot(), (slot) -> new ArrayList<>()).add(entry.playerId());
		}
		return players;
	}

	boolean includes(UUID playerId) {
		return entries.stream().anyMatch((entry) -> entry.playerId().equals(playerId));
	}

	UUID getId() {
		return id;
	}

	UUID getTieId() {
		return tieId;
	}

	UUID getTeamId() {
		return teamId;
	}

	LineupStatus getStatus() {
		return status;
	}

	Instant getSubmittedAt() {
		return submittedAt;
	}

	Instant getReviewedAt() {
		return reviewedAt;
	}

	String getRejectionReason() {
		return rejectionReason;
	}

}
