package com.tao.fenuasmash.registration;

import java.time.Clock;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tao.fenuasmash.club.ClubService;
import com.tao.fenuasmash.common.error.ConflictException;
import com.tao.fenuasmash.common.error.FieldValidationException;
import com.tao.fenuasmash.common.error.InvalidRequestException;
import com.tao.fenuasmash.common.error.NotFoundException;
import com.tao.fenuasmash.common.text.TextKeys;
import com.tao.fenuasmash.draw.DrawLock;
import com.tao.fenuasmash.event.BirthYearBounds;
import com.tao.fenuasmash.event.EventResponse;
import com.tao.fenuasmash.event.EventService;
import com.tao.fenuasmash.player.PlayerService;
import com.tao.fenuasmash.player.PlayerSummary;
import com.tao.fenuasmash.team.TeamService;
import com.tao.fenuasmash.tournament.CompetitionType;
import com.tao.fenuasmash.tournament.TournamentService;

/**
 * Online registrations: anyone sends the form of an event, the organizer accepts it (which
 * creates the players when needed, then the registration or the team, with every rule of a
 * registration) or rejects it with a reason.
 */
@Service
@Transactional(readOnly = true)
public class RegistrationRequestService {

	private final RegistrationRequestRepository repository;

	private final RegistrationService registrationService;

	private final EventService eventService;

	private final TournamentService tournamentService;

	private final PlayerService playerService;

	private final ClubService clubService;

	private final TeamService teamService;

	private final DrawLock drawLock;

	private final RegistrationRequestLimiter limiter;

	private final Clock clock = Clock.systemUTC();

	RegistrationRequestService(RegistrationRequestRepository repository, RegistrationService registrationService,
			EventService eventService, TournamentService tournamentService, PlayerService playerService,
			ClubService clubService, TeamService teamService, DrawLock drawLock, RegistrationRequestLimiter limiter) {
		this.repository = repository;
		this.registrationService = registrationService;
		this.eventService = eventService;
		this.tournamentService = tournamentService;
		this.playerService = playerService;
		this.clubService = clubService;
		this.teamService = teamService;
		this.drawLock = drawLock;
		this.limiter = limiter;
	}

	/**
	 * Records the form of an event. What can be checked without a profile is checked at once
	 * (gender of the discipline, birth years, draw not published); the rest when accepted.
	 */
	@Transactional
	RegistrationRequestResponse submit(UUID eventId, RegistrationRequestBodies.Submit form, String clientIp) {
		limiter.acquire(clientIp);
		EventResponse event = eventService.findById(eventId);
		drawLock.beforeRegistrationsChange(eventId);
		boolean teams = tournamentService.findById(event.tournamentId()).competitionType() == CompetitionType.TEAM;
		RegistrationRequest request = teams ? teamRequest(event, form) : playerRequest(event, form);
		return toResponse(repository.save(request), List.of());
	}

	private RegistrationRequest teamRequest(EventResponse event, RegistrationRequestBodies.Submit form) {
		if (form.team() == null) {
			throw new FieldValidationException("team", "must not be null in a team tournament");
		}
		if (form.player() != null || form.partner() != null) {
			throw new FieldValidationException("player", "must be absent in a team tournament: players join the team later");
		}
		checkClub(form.team().clubId());
		String key = TextKeys.of(form.team().name());
		boolean pending = repository.findAllByEventIdAndStatus(event.id(), RequestStatus.PENDING)
			.stream()
			.anyMatch((other) -> other.getTeamName() != null && TextKeys.of(other.getTeamName()).equals(key));
		if (pending) {
			throw new ConflictException("REQUEST_ALREADY_PENDING", "Team " + form.team().name()
					+ " already waits for the organizer in this event");
		}
		return RegistrationRequest.ofTeam(event.tournamentId(), event.id(), form.email(), form.team().name(),
				form.team().clubId(), clock.instant());
	}

	private RegistrationRequest playerRequest(EventResponse event, RegistrationRequestBodies.Submit form) {
		if (form.player() == null) {
			throw new FieldValidationException("player", "must not be null");
		}
		if (form.team() != null) {
			throw new FieldValidationException("team", "must be absent in an individual tournament");
		}
		if (form.partner() != null && DisciplineRules.isSingles(event.discipline())) {
			throw new FieldValidationException("partner", "must be absent for singles");
		}
		RegistrationRequest.Identity player = identity(form.player());
		RegistrationRequest.Identity partner = (form.partner() != null) ? identity(form.partner()) : null;
		BirthYearBounds bounds = new BirthYearBounds(event.minBirthYear(), event.maxBirthYear());
		checkClub(player.clubId());
		if (!DisciplineRules.playerGenders(event.discipline()).contains(player.gender())) {
			throw notEligible("PLAYER_NOT_ELIGIBLE", "gender does not match " + event.discipline());
		}
		if (!bounds.allows(player.birthDate())) {
			throw notEligible("PLAYER_NOT_ELIGIBLE", "birth year is outside the bounds of the event");
		}
		if (partner != null) {
			checkClub(partner.clubId());
			if (sameIdentity(player, partner)) {
				throw new FieldValidationException("partner", "must be another player");
			}
			if (!DisciplineRules.partnerGenders(event.discipline(), player.gender()).contains(partner.gender())) {
				throw notEligible("PARTNER_NOT_ELIGIBLE", "gender does not match " + event.discipline());
			}
			if (!bounds.allows(partner.birthDate())) {
				throw notEligible("PARTNER_NOT_ELIGIBLE", "birth year is outside the bounds of the event");
			}
		}
		boolean pending = repository.findAllByEventIdAndStatus(event.id(), RequestStatus.PENDING)
			.stream()
			.anyMatch((other) -> other.getPlayer() != null && (sameIdentity(other.getPlayer(), player)
					|| (other.getPartner() != null && sameIdentity(other.getPartner(), player))));
		if (pending) {
			throw new ConflictException("REQUEST_ALREADY_PENDING",
					player.firstName() + " " + player.lastName() + " already waits for the organizer in this event");
		}
		return RegistrationRequest.ofPlayers(event.tournamentId(), event.id(), form.email(), player, form.phone(),
				partner, clock.instant());
	}

	/** The online registrations of a tournament, oldest first; all of them without a status. */
	List<RegistrationRequestResponse> findAll(UUID tournamentId, RequestStatus status) {
		if (!tournamentService.exists(tournamentId)) {
			throw new NotFoundException("Tournament", tournamentId);
		}
		List<RegistrationRequest> requests = (status != null)
				? repository.findAllByTournamentIdAndStatusOrderBySubmittedAt(tournamentId, status)
				: repository.findAllByTournamentIdOrderBySubmittedAt(tournamentId);
		List<PlayerSummary> players = playerService.findAllSummaries();
		return requests.stream().map((request) -> toResponse(request, players)).toList();
	}

	RegistrationRequestResponse findById(UUID id) {
		return toResponse(getRequest(id), playerService.findAllSummaries());
	}

	/**
	 * Accepts a pending request: a team is created, or the players are found (the profile
	 * given by the organizer, else the one with the same name and birth date) or created, then
	 * registered with every rule of a registration. Nothing is kept when a rule fails.
	 */
	@Transactional
	RegistrationRequestResponse accept(UUID id, RegistrationRequestBodies.Accept choice) {
		RegistrationRequest request = pending(id);
		if (request.getKind() == RequestKind.TEAM) {
			UUID team = teamService.createAccepted(request.getEventId(), request.getTeamName(), request.getClubId());
			request.acceptedAsTeam(team, clock.instant());
			return toResponse(request, List.of());
		}
		List<PlayerSummary> players = playerService.findAllSummaries();
		UUID player = profile(request.getPlayer(), choice.playerId(), players, "playerId", request.getEmail(),
				request.getPhone());
		UUID partner = (request.getPartner() != null)
				? profile(request.getPartner(), choice.partnerId(), players, "partnerId", null, null) : null;
		RegistrationResponse registration = registrationService.create(request.getEventId(),
				new CreateRegistrationRequest(player, partner));
		request.acceptedAsRegistration(registration.id(), clock.instant());
		return toResponse(request, playerService.findAllSummaries());
	}

	@Transactional
	RegistrationRequestResponse reject(UUID id, String reason) {
		RegistrationRequest request = pending(id);
		request.reject(reason.strip(), clock.instant());
		return toResponse(request, List.of());
	}

	private UUID profile(RegistrationRequest.Identity identity, UUID chosen, List<PlayerSummary> players, String field,
			String email, String phone) {
		if (chosen != null) {
			if (playerService.findSummary(chosen).isEmpty()) {
				throw new InvalidRequestException("INVALID_PLAYER", "Player " + chosen + " does not exist");
			}
			return chosen;
		}
		List<PlayerSummary> same = sameProfiles(identity, players);
		if (same.size() > 1) {
			throw new FieldValidationException(field, "several players are called " + identity.firstName() + " "
					+ identity.lastName() + " and born the same day: pick one");
		}
		if (same.size() == 1) {
			return same.get(0).id();
		}
		return playerService.createImported(identity.firstName(), identity.lastName(), identity.gender(),
				identity.birthDate(), identity.clubId(), email, phone).id();
	}

	/** Profiles with the same name (case and accent insensitive) and birth date. */
	private static List<PlayerSummary> sameProfiles(RegistrationRequest.Identity identity, List<PlayerSummary> players) {
		String first = TextKeys.of(identity.firstName());
		String last = TextKeys.of(identity.lastName());
		return players.stream()
			.filter((player) -> identity.birthDate().equals(player.birthDate())
					&& TextKeys.of(player.firstName()).equals(first) && TextKeys.of(player.lastName()).equals(last))
			.toList();
	}

	private static boolean sameIdentity(RegistrationRequest.Identity a, RegistrationRequest.Identity b) {
		return Objects.equals(a.birthDate(), b.birthDate()) && TextKeys.of(a.firstName()).equals(TextKeys.of(b.firstName()))
				&& TextKeys.of(a.lastName()).equals(TextKeys.of(b.lastName()));
	}

	private RegistrationRequest pending(UUID id) {
		RegistrationRequest request = getRequest(id);
		if (request.getStatus() != RequestStatus.PENDING) {
			throw new ConflictException("REQUEST_ALREADY_REVIEWED", "Registration request " + id + " is already "
					+ request.getStatus());
		}
		return request;
	}

	private RegistrationRequest getRequest(UUID id) {
		return repository.findById(id).orElseThrow(() -> new NotFoundException("Registration request", id));
	}

	private void checkClub(UUID clubId) {
		if (clubId != null && clubService.findSummary(clubId).isEmpty()) {
			throw new InvalidRequestException("INVALID_CLUB", "Club " + clubId + " does not exist");
		}
	}

	private static RegistrationRequest.Identity identity(RegistrationRequestBodies.PlayerForm form) {
		return new RegistrationRequest.Identity(form.firstName().strip(), form.lastName().strip(), form.gender(),
				form.birthDate(), form.clubId());
	}

	private static InvalidRequestException notEligible(String code, String reason) {
		return new InvalidRequestException(code, "Not eligible for this event: " + reason);
	}

	private static RegistrationRequestResponse toResponse(RegistrationRequest request, List<PlayerSummary> players) {
		return new RegistrationRequestResponse(request.getId(), request.getTournamentId(), request.getEventId(),
				request.getKind(), request.getStatus(), request.getEmail(), requested(request.getPlayer(), players),
				requested(request.getPartner(), players), request.getPhone(), request.getTeamName(),
				(request.getKind() == RequestKind.TEAM) ? request.getClubId() : null, request.getSubmittedAt(),
				request.getReviewedAt(), request.getRejectionReason(), request.getRegistrationId(), request.getTeamId());
	}

	private static RegistrationRequestResponse.RequestedPlayer requested(RegistrationRequest.Identity identity,
			List<PlayerSummary> players) {
		if (identity == null) {
			return null;
		}
		List<PlayerSummary> same = sameProfiles(identity, players);
		return new RegistrationRequestResponse.RequestedPlayer(identity.firstName(), identity.lastName(),
				identity.gender(), identity.birthDate(), identity.clubId(), (same.size() == 1) ? same.get(0).id() : null);
	}

}
