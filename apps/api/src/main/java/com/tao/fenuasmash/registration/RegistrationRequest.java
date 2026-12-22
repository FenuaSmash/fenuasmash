package com.tao.fenuasmash.registration;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.UUID;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.AttributeOverrides;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import com.tao.fenuasmash.player.Gender;

/**
 * An online registration, sent without an account: a player, a pair or a team asks to enter
 * an event. Nothing is registered until the organizer accepts it.
 */
@Entity
@Table(name = "registration_request")
class RegistrationRequest {

	@Id
	private UUID id;

	@Column(name = "tournament_id", nullable = false, updatable = false)
	private UUID tournamentId;

	@Column(name = "event_id", nullable = false, updatable = false)
	private UUID eventId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, updatable = false, length = 10)
	private RequestKind kind;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private RequestStatus status;

	/** Where the organizer answers: the player, or the manager of the team. */
	@Column(nullable = false, updatable = false, length = 254)
	private String email;

	@Embedded
	@AttributeOverrides({ @AttributeOverride(name = "firstName", column = @Column(name = "first_name")),
			@AttributeOverride(name = "lastName", column = @Column(name = "last_name")),
			@AttributeOverride(name = "gender", column = @Column(name = "gender")),
			@AttributeOverride(name = "birthDate", column = @Column(name = "birth_date")),
			@AttributeOverride(name = "clubId", column = @Column(name = "club_id")) })
	private Identity player;

	@Column(length = 30, updatable = false)
	private String phone;

	@Embedded
	@AttributeOverrides({ @AttributeOverride(name = "firstName", column = @Column(name = "partner_first_name")),
			@AttributeOverride(name = "lastName", column = @Column(name = "partner_last_name")),
			@AttributeOverride(name = "gender", column = @Column(name = "partner_gender")),
			@AttributeOverride(name = "birthDate", column = @Column(name = "partner_birth_date")),
			@AttributeOverride(name = "clubId", column = @Column(name = "partner_club_id")) })
	private Identity partner;

	@Column(name = "team_name", length = 100, updatable = false)
	private String teamName;

	@Column(name = "submitted_at", nullable = false, updatable = false)
	private Instant submittedAt;

	@Column(name = "reviewed_at")
	private Instant reviewedAt;

	@Column(name = "rejection_reason", length = 500)
	private String rejectionReason;

	@Column(name = "registration_id")
	private UUID registrationId;

	@Column(name = "team_id")
	private UUID teamId;

	/** A player as typed in the form. */
	@Embeddable
	record Identity(@Column(length = 100) String firstName, @Column(length = 100) String lastName,
			@Enumerated(EnumType.STRING) @Column(length = 10) Gender gender, LocalDate birthDate, UUID clubId) {
	}

	protected RegistrationRequest() {
	}

	private RegistrationRequest(UUID tournamentId, UUID eventId, RequestKind kind, String email, Instant now) {
		this.id = UUID.randomUUID();
		this.tournamentId = tournamentId;
		this.eventId = eventId;
		this.kind = kind;
		this.status = RequestStatus.PENDING;
		this.email = email.strip().toLowerCase(Locale.ROOT);
		this.submittedAt = now.truncatedTo(ChronoUnit.MICROS);
	}

	static RegistrationRequest ofPlayers(UUID tournamentId, UUID eventId, String email, Identity player, String phone,
			Identity partner, Instant now) {
		RegistrationRequest request = new RegistrationRequest(tournamentId, eventId,
				(partner != null) ? RequestKind.PAIR : RequestKind.PLAYER, email, now);
		request.player = player;
		request.phone = phone;
		request.partner = partner;
		return request;
	}

	static RegistrationRequest ofTeam(UUID tournamentId, UUID eventId, String email, String teamName, UUID clubId,
			Instant now) {
		RegistrationRequest request = new RegistrationRequest(tournamentId, eventId, RequestKind.TEAM, email, now);
		request.teamName = teamName.strip();
		// A team has no player yet: only the club column is used
		request.player = (clubId != null) ? new Identity(null, null, null, null, clubId) : null;
		return request;
	}

	void acceptedAsRegistration(UUID registration, Instant now) {
		this.status = RequestStatus.ACCEPTED;
		this.registrationId = registration;
		this.reviewedAt = now.truncatedTo(ChronoUnit.MICROS);
	}

	void acceptedAsTeam(UUID team, Instant now) {
		this.status = RequestStatus.ACCEPTED;
		this.teamId = team;
		this.reviewedAt = now.truncatedTo(ChronoUnit.MICROS);
	}

	void reject(String reason, Instant now) {
		this.status = RequestStatus.REJECTED;
		this.rejectionReason = reason;
		this.reviewedAt = now.truncatedTo(ChronoUnit.MICROS);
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

	RequestKind getKind() {
		return kind;
	}

	RequestStatus getStatus() {
		return status;
	}

	String getEmail() {
		return email;
	}

	/** The player, or the first player of the pair; null for a team. */
	Identity getPlayer() {
		return (kind == RequestKind.TEAM) ? null : player;
	}

	UUID getClubId() {
		return (player != null) ? player.clubId() : null;
	}

	String getPhone() {
		return phone;
	}

	Identity getPartner() {
		return partner;
	}

	String getTeamName() {
		return teamName;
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

	UUID getRegistrationId() {
		return registrationId;
	}

	UUID getTeamId() {
		return teamId;
	}

}
