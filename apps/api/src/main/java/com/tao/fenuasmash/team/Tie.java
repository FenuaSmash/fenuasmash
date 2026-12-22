package com.tao.fenuasmash.team;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A tie (rencontre): two teams of an event meet, in the matches set by the team rules.
 */
@Entity
@Table(name = "tie")
class Tie {

	@Id
	private UUID id;

	@Column(name = "tournament_id", nullable = false, updatable = false)
	private UUID tournamentId;

	@Column(name = "event_id", nullable = false, updatable = false)
	private UUID eventId;

	@Column(name = "team_a_id", nullable = false, updatable = false)
	private UUID teamAId;

	@Column(name = "team_b_id", nullable = false, updatable = false)
	private UUID teamBId;

	@Column(name = "starts_at", nullable = false)
	private Instant startsAt;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	protected Tie() {
	}

	Tie(UUID tournamentId, UUID eventId, UUID teamAId, UUID teamBId, Instant startsAt) {
		this.id = UUID.randomUUID();
		this.tournamentId = tournamentId;
		this.eventId = eventId;
		this.teamAId = teamAId;
		this.teamBId = teamBId;
		this.createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
		reschedule(startsAt);
	}

	void reschedule(Instant startsAt) {
		this.startsAt = startsAt.truncatedTo(ChronoUnit.MICROS);
	}

	boolean involves(UUID teamId) {
		return teamAId.equals(teamId) || teamBId.equals(teamId);
	}

	UUID opponentOf(UUID teamId) {
		return teamAId.equals(teamId) ? teamBId : teamAId;
	}

	/** The line-ups must be entered before this moment. */
	Instant lineupDeadline(int deadlineMinutes) {
		return startsAt.minus(deadlineMinutes, ChronoUnit.MINUTES);
	}

	UUID getId() {
		return id;
	}

	UUID getTournamentId() {
		return tournamentId;
	}

	UUID getEventId() {
		return eventId;
	}

	UUID getTeamAId() {
		return teamAId;
	}

	UUID getTeamBId() {
		return teamBId;
	}

	Instant getStartsAt() {
		return startsAt;
	}

	Instant getCreatedAt() {
		return createdAt;
	}

}
