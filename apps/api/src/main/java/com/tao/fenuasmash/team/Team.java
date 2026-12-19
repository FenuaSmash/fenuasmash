package com.tao.fenuasmash.team;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

/**
 * A team of an event of a team tournament, with its players and its manager.
 */
@Entity
@Table(name = "team")
class Team {

	@Id
	private UUID id;

	@Column(name = "tournament_id", nullable = false, updatable = false)
	private UUID tournamentId;

	@Column(name = "event_id", nullable = false, updatable = false)
	private UUID eventId;

	@Column(nullable = false, length = 100)
	private String name;

	@Column(name = "club_id")
	private UUID clubId;

	@Column(name = "manager_account_id")
	private UUID managerAccountId;

	@ElementCollection
	@CollectionTable(name = "team_member", joinColumns = @JoinColumn(name = "team_id"))
	private Set<Member> members = new HashSet<>();

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	/** A player of the team; the tournament makes a player unique across its teams. */
	@Embeddable
	record Member(@Column(name = "tournament_id", nullable = false) UUID tournamentId,
			@Column(name = "player_id", nullable = false) UUID playerId) {
	}

	protected Team() {
	}

	Team(UUID tournamentId, UUID eventId, String name, UUID clubId, UUID managerAccountId) {
		this.id = UUID.randomUUID();
		this.tournamentId = tournamentId;
		this.eventId = eventId;
		this.createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
		update(name, clubId, managerAccountId);
	}

	void update(String name, UUID clubId, UUID managerAccountId) {
		this.name = name.strip();
		this.clubId = clubId;
		this.managerAccountId = managerAccountId;
	}

	void addMember(UUID playerId) {
		members.add(new Member(tournamentId, playerId));
	}

	boolean removeMember(UUID playerId) {
		return members.remove(new Member(tournamentId, playerId));
	}

	boolean hasMember(UUID playerId) {
		return members.contains(new Member(tournamentId, playerId));
	}

	boolean isManagedBy(UUID accountId) {
		return accountId != null && accountId.equals(managerAccountId);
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

	String getName() {
		return name;
	}

	UUID getClubId() {
		return clubId;
	}

	UUID getManagerAccountId() {
		return managerAccountId;
	}

	List<UUID> getMemberIds() {
		return members.stream().map(Member::playerId).toList();
	}

	int size() {
		return members.size();
	}

	Instant getCreatedAt() {
		return createdAt;
	}

}
