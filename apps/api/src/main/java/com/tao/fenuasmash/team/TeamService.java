package com.tao.fenuasmash.team;

import java.time.Year;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tao.fenuasmash.account.AccountService;
import com.tao.fenuasmash.account.UserRole;
import com.tao.fenuasmash.club.ClubService;
import com.tao.fenuasmash.club.ClubSummary;
import com.tao.fenuasmash.common.error.ConflictException;
import com.tao.fenuasmash.common.error.FieldValidationException;
import com.tao.fenuasmash.common.error.InvalidRequestException;
import com.tao.fenuasmash.common.error.NotFoundException;
import com.tao.fenuasmash.common.security.TokenClaims;
import com.tao.fenuasmash.event.EventResponse;
import com.tao.fenuasmash.event.EventService;
import com.tao.fenuasmash.player.PlayerService;
import com.tao.fenuasmash.player.PlayerSummary;
import com.tao.fenuasmash.tournament.CompetitionType;
import com.tao.fenuasmash.tournament.Discipline;
import com.tao.fenuasmash.tournament.TournamentResponse;
import com.tao.fenuasmash.tournament.TournamentService;

/**
 * The team rules of a team tournament, its teams and their players.
 */
@Service
@Transactional(readOnly = true)
public class TeamService {

	private static final Comparator<PlayerSummary> BY_NAME = Comparator.comparing(PlayerSummary::lastName)
		.thenComparing(PlayerSummary::firstName);

	private final TeamRulesRepository rulesRepository;

	private final TeamRepository repository;

	private final TieRepository tieRepository;

	private final TieLineupRepository lineupRepository;

	private final TournamentService tournamentService;

	private final EventService eventService;

	private final PlayerService playerService;

	private final ClubService clubService;

	private final AccountService accountService;

	TeamService(TeamRulesRepository rulesRepository, TeamRepository repository, TieRepository tieRepository,
			TieLineupRepository lineupRepository, TournamentService tournamentService, EventService eventService,
			PlayerService playerService, ClubService clubService, AccountService accountService) {
		this.rulesRepository = rulesRepository;
		this.repository = repository;
		this.tieRepository = tieRepository;
		this.lineupRepository = lineupRepository;
		this.tournamentService = tournamentService;
		this.eventService = eventService;
		this.playerService = playerService;
		this.clubService = clubService;
		this.accountService = accountService;
	}

	TeamRulesResponse findRules(UUID tournamentId) {
		return TeamRulesResponse.from(getRules(tournamentId));
	}

	/**
	 * Sets the team rules. Locked once a line-up was entered: changing the matches of a tie
	 * would break it.
	 */
	@Transactional
	TeamRulesResponse saveRules(UUID tournamentId, TeamRulesRequest request) {
		TournamentResponse tournament = teamTournament(tournamentId);
		if (request.minPlayers() > request.maxPlayers()) {
			throw new FieldValidationException("minPlayers", "must not be greater than maxPlayers");
		}
		int minWomen = (request.minWomen() != null) ? request.minWomen() : 0;
		int minMen = (request.minMen() != null) ? request.minMen() : 0;
		if (minWomen + minMen > request.maxPlayers()) {
			throw new FieldValidationException("minWomen", "minWomen + minMen must not be greater than maxPlayers");
		}
		for (Discipline discipline : request.slots()) {
			if (!tournament.disciplines().contains(discipline)) {
				throw new FieldValidationException("slots", discipline + " is not a discipline of the tournament");
			}
		}
		if (lineupRepository.existsByTournament(tournamentId)) {
			throw new ConflictException("TEAM_RULES_LOCKED", "Line-ups were entered: the team rules are locked");
		}
		TeamRules rules = rulesRepository.findById(tournamentId).orElseGet(() -> new TeamRules(tournamentId));
		rules.update(request);
		return TeamRulesResponse.from(rulesRepository.save(rules));
	}

	List<TeamResponse> findAllByEvent(UUID eventId, TokenClaims claims) {
		eventService.findById(eventId);
		return repository.findAllByEventIdOrderByName(eventId).stream().map((team) -> toResponse(team, claims)).toList();
	}

	TeamResponse findById(UUID id, TokenClaims claims) {
		return toResponse(getTeam(id), claims);
	}

	/** The teams of the signed-in team manager. */
	List<TeamResponse> findMine(TokenClaims claims) {
		return repository.findAllByManagerAccountIdOrderByName(claims.userId())
			.stream()
			.map((team) -> toResponse(team, claims))
			.toList();
	}

	@Transactional
	TeamResponse create(UUID eventId, TeamRequests.SaveTeam request, TokenClaims claims) {
		EventResponse event = eventService.findById(eventId);
		teamTournament(event.tournamentId());
		checkTeam(eventId, null, request);
		Team team = new Team(event.tournamentId(), eventId, request.name(), request.clubId(), request.managerAccountId());
		return toResponse(repository.save(team), claims);
	}

	/**
	 * Creates a team accepted from an online registration, with the same checks as
	 * {@link #create}.
	 */
	@Transactional
	public UUID createAccepted(UUID eventId, String name, UUID clubId) {
		return create(eventId, new TeamRequests.SaveTeam(name, clubId, null), null).id();
	}

	@Transactional
	TeamResponse update(UUID id, TeamRequests.SaveTeam request, TokenClaims claims) {
		Team team = getTeam(id);
		checkTeam(team.getEventId(), id, request);
		team.update(request.name(), request.clubId(), request.managerAccountId());
		return toResponse(team, claims);
	}

	@Transactional
	void delete(UUID id) {
		Team team = getTeam(id);
		if (tieRepository.existsByTeam(id)) {
			throw new ConflictException("TEAM_IN_TIE", "Team " + id + " plays ties: delete them first");
		}
		repository.delete(team);
	}

	/**
	 * Adds a player to the team: a player plays for one team of the tournament, within the
	 * birth years of the event, and the team cannot exceed its maximum size.
	 */
	@Transactional
	TeamResponse addMember(UUID id, UUID playerId, TokenClaims claims) {
		Team team = getTeam(id);
		TeamAccess.checkCanManage(team, claims);
		PlayerSummary player = playerService.findSummary(playerId)
			.orElseThrow(() -> new InvalidRequestException("INVALID_PLAYER", "Player " + playerId + " does not exist"));
		if (team.hasMember(playerId)) {
			return toResponse(team, claims);
		}
		repository.findByTournamentIdAndMember(team.getTournamentId(), playerId).ifPresent((other) -> {
			throw new ConflictException("PLAYER_IN_ANOTHER_TEAM",
					"Player " + playerId + " already plays for team " + other.getName());
		});
		EventResponse event = eventService.findById(team.getEventId());
		int birthYear = player.birthDate().getYear();
		if ((event.minBirthYear() != null && birthYear < event.minBirthYear())
				|| (event.maxBirthYear() != null && birthYear > event.maxBirthYear())) {
			throw new ConflictException("PLAYER_NOT_ELIGIBLE",
					"Player " + playerId + " (born in " + Year.of(birthYear) + ") cannot play in " + event.name());
		}
		rulesRepository.findById(team.getTournamentId()).ifPresent((rules) -> {
			if (team.size() >= rules.getMaxPlayers()) {
				throw new ConflictException("TEAM_FULL", "Team " + team.getName() + " already has "
						+ rules.getMaxPlayers() + " players");
			}
		});
		team.addMember(playerId);
		return toResponse(repository.saveAndFlush(team), claims);
	}

	/** Removes a player, unless a validated line-up of the team counts on them. */
	@Transactional
	TeamResponse removeMember(UUID id, UUID playerId, TokenClaims claims) {
		Team team = getTeam(id);
		TeamAccess.checkCanManage(team, claims);
		if (lineupRepository.existsValidatedWithPlayer(id, playerId)) {
			throw new ConflictException("PLAYER_IN_VALIDATED_LINEUP",
					"Player " + playerId + " is in a validated line-up of the team");
		}
		if (!team.removeMember(playerId)) {
			throw new NotFoundException("Team member", playerId);
		}
		return toResponse(team, claims);
	}

	private void checkTeam(UUID eventId, UUID teamId, TeamRequests.SaveTeam request) {
		if (repository.existsByEventIdAndName(eventId, request.name().strip(),
				(teamId != null) ? teamId : new UUID(0, 0))) {
			throw new ConflictException("TEAM_NAME_ALREADY_USED", "Another team of the event is called "
					+ request.name().strip());
		}
		if (request.clubId() != null && clubService.findSummary(request.clubId()).isEmpty()) {
			throw new InvalidRequestException("INVALID_CLUB", "Club " + request.clubId() + " does not exist");
		}
		if (request.managerAccountId() != null
				&& !accountService.hasRole(request.managerAccountId(), UserRole.TEAM_MANAGER)) {
			throw new InvalidRequestException("INVALID_TEAM_MANAGER",
					"Account " + request.managerAccountId() + " is not a TEAM_MANAGER account");
		}
	}

	TournamentResponse teamTournament(UUID tournamentId) {
		TournamentResponse tournament = tournamentService.findById(tournamentId);
		if (tournament.competitionType() != CompetitionType.TEAM) {
			throw new ConflictException("NOT_A_TEAM_COMPETITION",
					"Tournament " + tournamentId + " is not a team competition");
		}
		return tournament;
	}

	TeamRules getRules(UUID tournamentId) {
		return rulesRepository.findById(tournamentId).orElseThrow(() -> new NotFoundException("Team rules",
				tournamentId));
	}

	Team getTeam(UUID id) {
		return repository.findById(id).orElseThrow(() -> new NotFoundException("Team", id));
	}

	/** The players of the team, by identifier. */
	Map<UUID, PlayerSummary> members(Team team) {
		return playerService.findSummaries(team.getMemberIds());
	}

	private TeamResponse toResponse(Team team, TokenClaims claims) {
		Map<UUID, PlayerSummary> members = members(team);
		List<LineupIssue> issues = rulesRepository.findById(team.getTournamentId())
			.map((rules) -> LineupRules.checkTeam(rules, members.values()))
			.orElse(List.of());
		String clubName = (team.getClubId() != null)
				? clubService.findSummary(team.getClubId()).map(ClubSummary::name).orElse(null) : null;
		List<PlayerSummary> players = TeamAccess.canSeePlayers(team, claims)
				? members.values().stream().sorted(BY_NAME).toList() : null;
		return new TeamResponse(team.getId(), team.getTournamentId(), team.getEventId(), team.getName(),
				team.getClubId(), clubName, team.getManagerAccountId(), team.size(), issues, players,
				team.getCreatedAt());
	}

}
