package com.tao.fenuasmash.team;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tao.fenuasmash.common.error.ConflictException;
import com.tao.fenuasmash.common.error.ForbiddenException;
import com.tao.fenuasmash.common.error.InvalidRequestException;
import com.tao.fenuasmash.common.error.NotFoundException;
import com.tao.fenuasmash.common.security.TokenClaims;
import com.tao.fenuasmash.event.EventResponse;
import com.tao.fenuasmash.event.EventService;
import com.tao.fenuasmash.match.MatchResponse;
import com.tao.fenuasmash.match.MatchService;
import com.tao.fenuasmash.match.MatchSide;
import com.tao.fenuasmash.match.MatchStatus;
import com.tao.fenuasmash.match.TieMatchPlayers;
import com.tao.fenuasmash.player.PlayerSummary;
import com.tao.fenuasmash.tournament.Discipline;
import com.tao.fenuasmash.tournament.TournamentResponse;

/**
 * The ties of a team event, and the line-up each team enters for a tie: by its manager before
 * the deadline, checked against the team rules, then validated by the organizer.
 */
@Service
@Transactional(readOnly = true)
public class TieService {

	private final TieRepository repository;

	private final TieLineupRepository lineupRepository;

	private final TeamRepository teamRepository;

	private final TeamService teamService;

	private final EventService eventService;

	private final MatchService matchService;

	private final Clock clock = Clock.systemUTC();

	TieService(TieRepository repository, TieLineupRepository lineupRepository, TeamRepository teamRepository,
			TeamService teamService, EventService eventService, MatchService matchService) {
		this.repository = repository;
		this.lineupRepository = lineupRepository;
		this.teamRepository = teamRepository;
		this.teamService = teamService;
		this.eventService = eventService;
		this.matchService = matchService;
	}

	List<TieResponse> findAllByEvent(UUID eventId) {
		eventService.findById(eventId);
		return toResponses(repository.findAllByEventIdOrderByStartsAt(eventId));
	}

	TieResponse findById(UUID id) {
		return toResponses(List.of(getTie(id))).get(0);
	}

	@Transactional
	TieResponse create(UUID eventId, TeamRequests.CreateTie request) {
		EventResponse event = eventService.findById(eventId);
		teamService.teamTournament(event.tournamentId());
		teamService.getRules(event.tournamentId());
		if (request.teamAId().equals(request.teamBId())) {
			throw new InvalidRequestException("SAME_TEAM", "A team cannot play against itself");
		}
		for (UUID teamId : List.of(request.teamAId(), request.teamBId())) {
			Team team = teamRepository.findById(teamId)
				.orElseThrow(() -> new InvalidRequestException("INVALID_TEAM", "Team " + teamId + " does not exist"));
			if (!team.getEventId().equals(eventId)) {
				throw new InvalidRequestException("INVALID_TEAM", "Team " + teamId + " is not in event " + eventId);
			}
		}
		Tie tie = new Tie(event.tournamentId(), eventId, request.teamAId(), request.teamBId(), request.startsAt());
		return findById(repository.save(tie).getId());
	}

	@Transactional
	TieResponse reschedule(UUID id, TeamRequests.RescheduleTie request) {
		Tie tie = getTie(id);
		tie.reschedule(request.startsAt());
		return findById(id);
	}

	/** Deletes a tie, its line-ups and its matches, unless one of them has started. */
	@Transactional
	void delete(UUID id) {
		Tie tie = getTie(id);
		matchService.checkTieNotStarted(id);
		repository.delete(tie);
	}

	/**
	 * The matches of a tie with the names of their players. Not public: player records are
	 * not; the umpire tablet reads it to show who plays.
	 */
	List<TieMatchResponse> findMatches(UUID id) {
		Tie tie = getTie(id);
		List<Discipline> disciplines = teamService.getRules(tie.getTournamentId()).getSlots();
		Map<Integer, TeamRulesResponse.Slot> slots = new LinkedHashMap<>();
		TeamRulesResponse.slots(disciplines).forEach((slot) -> slots.put(slot.slot(), slot));
		Map<UUID, PlayerSummary> players = new LinkedHashMap<>();
		players.putAll(teamService.members(teamService.getTeam(tie.getTeamAId())));
		players.putAll(teamService.members(teamService.getTeam(tie.getTeamBId())));
		return matchService.findAllByTie(id).stream().map((match) -> {
			TeamRulesResponse.Slot slot = slots.get(match.tieSlot());
			return new TieMatchResponse(match.tieSlot(), (slot != null) ? slot.discipline() : null,
					(slot != null) ? slot.label() : null, match, names(match.playersA(), players),
					names(match.playersB(), players));
		}).toList();
	}

	private static List<LineupResponse.LineupPlayer> names(List<UUID> ids, Map<UUID, PlayerSummary> players) {
		return ids.stream().map((id) -> {
			PlayerSummary player = players.get(id);
			return (player != null) ? new LineupResponse.LineupPlayer(id, player.firstName(), player.lastName(),
					player.gender()) : new LineupResponse.LineupPlayer(id, null, null, null);
		}).toList();
	}

	/**
	 * The line-up of a team. Its manager and the organizer see it at once; the manager of the
	 * other team only after the deadline, so that nobody adapts to the line-up of the opponent.
	 */
	LineupResponse findLineup(UUID tieId, UUID teamId, TokenClaims claims) {
		Tie tie = getTie(tieId);
		Team team = teamOf(tie, teamId);
		if (!TeamAccess.canManage(team, claims)) {
			Team opponent = teamService.getTeam(tie.opponentOf(teamId));
			boolean deadlinePassed = !clock.instant().isBefore(deadline(tie));
			if (!opponent.isManagedBy(claims.userId()) || !deadlinePassed) {
				throw new ForbiddenException("LINEUP_HIDDEN",
						"The line-up of team " + team.getName() + " is shown to its opponent after the deadline");
			}
		}
		TieLineup lineup = lineupRepository.findByTieIdAndTeamId(tieId, teamId)
			.orElseThrow(() -> new NotFoundException("Lineup", teamId));
		return toResponse(lineup, teamService.getRules(tie.getTournamentId()).getSlots(), teamService.members(team));
	}

	/**
	 * Enters the line-up of a team, checked against the team rules. A team manager does it
	 * before the deadline, and not once the line-up is validated; the organizer may still fix
	 * it afterwards. The line-up then waits for the organizer again.
	 */
	@Transactional
	LineupResponse saveLineup(UUID tieId, UUID teamId, TeamRequests.SaveLineup request, TokenClaims claims) {
		Tie tie = getTie(tieId);
		Team team = teamOf(tie, teamId);
		TeamAccess.checkCanManage(team, claims);
		TieLineup lineup = lineupRepository.findByTieIdAndTeamId(tieId, teamId)
			.orElseGet(() -> new TieLineup(tieId, teamId));
		if (!TeamAccess.isOrganizer(claims)) {
			if (!clock.instant().isBefore(deadline(tie))) {
				throw new ConflictException("LINEUP_DEADLINE_PASSED",
						"Line-ups of this tie had to be entered before " + deadline(tie));
			}
			if (lineup.getStatus() == LineupStatus.VALIDATED) {
				throw new ConflictException("LINEUP_ALREADY_VALIDATED",
						"The line-up was validated by the organizer: ask the organizer to change it");
			}
		}
		Map<Integer, List<UUID>> playersBySlot = new LinkedHashMap<>();
		for (TeamRequests.SlotPlayers slot : request.slots()) {
			if (playersBySlot.put(slot.slot(), List.copyOf(slot.playerIds())) != null) {
				throw new InvalidRequestException("DUPLICATE_SLOT", "Match " + slot.slot() + " is given twice");
			}
		}
		Map<UUID, PlayerSummary> members = teamService.members(team);
		List<Discipline> slots = check(tie, members, playersBySlot);
		lineup.submit(sorted(playersBySlot), clock.instant());
		return toResponse(lineupRepository.save(lineup), slots, members);
	}

	/** The organizer accepts a submitted line-up, checked again: the team may have changed. */
	@Transactional
	LineupResponse validateLineup(UUID tieId, UUID teamId) {
		Tie tie = getTie(tieId);
		Team team = teamOf(tie, teamId);
		TieLineup lineup = submittedLineup(tieId, teamId);
		Map<UUID, PlayerSummary> members = teamService.members(team);
		List<Discipline> slots = check(tie, members, lineup.playersBySlot());
		lineup.validate(clock.instant());
		placePlayers(tie, lineup);
		return toResponse(lineup, slots, members);
	}

	@Transactional
	LineupResponse rejectLineup(UUID tieId, UUID teamId, String reason) {
		Tie tie = getTie(tieId);
		Team team = teamOf(tie, teamId);
		TieLineup lineup = submittedLineup(tieId, teamId);
		lineup.reject(reason.strip(), clock.instant());
		return toResponse(lineup, teamService.getRules(tie.getTournamentId()).getSlots(), teamService.members(team));
	}

	/**
	 * Once both line-ups are validated, puts their players in the matches of the tie: one
	 * match per slot, created the first time, then updated while not started.
	 */
	private void placePlayers(Tie tie, TieLineup validated) {
		UUID other = tie.opponentOf(validated.getTeamId());
		TieLineup otherLineup = lineupRepository.findByTieIdAndTeamId(tie.getId(), other)
			.filter((lineup) -> lineup.getStatus() == LineupStatus.VALIDATED)
			.orElse(null);
		if (otherLineup == null) {
			return;
		}
		TieLineup lineupA = tie.getTeamAId().equals(validated.getTeamId()) ? validated : otherLineup;
		TieLineup lineupB = (lineupA == validated) ? otherLineup : validated;
		Map<Integer, List<UUID>> playersA = lineupA.playersBySlot();
		Map<Integer, List<UUID>> playersB = lineupB.playersBySlot();
		List<TieMatchPlayers> slots = new ArrayList<>();
		for (Integer slot : playersA.keySet()) {
			slots.add(new TieMatchPlayers(slot, playersA.get(slot), playersB.getOrDefault(slot, List.of())));
		}
		matchService.placeTiePlayers(tie.getTournamentId(), tie.getEventId(), tie.getId(), tie.getTeamAId(),
				tie.getTeamBId(), slots);
	}

	private List<Discipline> check(Tie tie, Map<UUID, PlayerSummary> members, Map<Integer, List<UUID>> playersBySlot) {
		TeamRules rules = teamService.getRules(tie.getTournamentId());
		TournamentResponse tournament = teamService.teamTournament(tie.getTournamentId());
		List<LineupIssue> issues = LineupRules.check(rules, members, rules.getSlots(), playersBySlot,
				tournament.forbiddenCombinations());
		if (!issues.isEmpty()) {
			throw new InvalidLineupException(issues);
		}
		return rules.getSlots();
	}

	private TieLineup submittedLineup(UUID tieId, UUID teamId) {
		TieLineup lineup = lineupRepository.findByTieIdAndTeamId(tieId, teamId)
			.orElseThrow(() -> new NotFoundException("Lineup", teamId));
		if (lineup.getStatus() != LineupStatus.SUBMITTED) {
			throw new ConflictException("LINEUP_NOT_SUBMITTED", "The line-up is " + lineup.getStatus()
					+ ": only a submitted line-up can be reviewed");
		}
		return lineup;
	}

	private Instant deadline(Tie tie) {
		return tie.lineupDeadline(teamService.getRules(tie.getTournamentId()).getLineupDeadlineMinutes());
	}

	private Team teamOf(Tie tie, UUID teamId) {
		if (!tie.involves(teamId)) {
			throw new NotFoundException("Team", teamId);
		}
		return teamService.getTeam(teamId);
	}

	Tie getTie(UUID id) {
		return repository.findById(id).orElseThrow(() -> new NotFoundException("Tie", id));
	}

	private static Map<Integer, List<UUID>> sorted(Map<Integer, List<UUID>> playersBySlot) {
		Map<Integer, List<UUID>> sorted = new LinkedHashMap<>();
		playersBySlot.keySet().stream().sorted().forEach((slot) -> sorted.put(slot, playersBySlot.get(slot)));
		return sorted;
	}

	private List<TieResponse> toResponses(List<Tie> ties) {
		if (ties.isEmpty()) {
			return List.of();
		}
		Map<List<UUID>, LineupStatus> statuses = new LinkedHashMap<>();
		for (TieLineup lineup : lineupRepository.findAllByTieIdIn(ties.stream().map(Tie::getId).toList())) {
			statuses.put(key(lineup.getTieId(), lineup.getTeamId()), lineup.getStatus());
		}
		Map<UUID, Integer> deadlines = new LinkedHashMap<>();
		List<TieResponse> responses = new ArrayList<>();
		for (Tie tie : ties) {
			int minutes = deadlines.computeIfAbsent(tie.getTournamentId(),
					(id) -> teamService.getRules(id).getLineupDeadlineMinutes());
			List<MatchResponse> matches = matchService.findAllByTie(tie.getId());
			responses.add(new TieResponse(tie.getId(), tie.getTournamentId(), tie.getEventId(),
					ref(tie.getTeamAId()), ref(tie.getTeamBId()), tie.getStartsAt(), tie.lineupDeadline(minutes),
					statuses.get(key(tie.getId(), tie.getTeamAId())), statuses.get(key(tie.getId(), tie.getTeamBId())),
					matches.size(), won(matches, MatchSide.A), won(matches, MatchSide.B), tie.getCreatedAt()));
		}
		return responses;
	}

	/** 1 match won = 1 point for the team. */
	private static int won(List<MatchResponse> matches, MatchSide side) {
		return (int) matches.stream()
			.filter((match) -> (match.status() == MatchStatus.FINISHED || match.status() == MatchStatus.WALKOVER)
					&& match.winner() == side)
			.count();
	}

	private static List<UUID> key(UUID tieId, UUID teamId) {
		return List.of(tieId, teamId);
	}

	private TieResponse.TeamRef ref(UUID teamId) {
		Team team = teamService.getTeam(teamId);
		return new TieResponse.TeamRef(team.getId(), team.getName());
	}

	private static LineupResponse toResponse(TieLineup lineup, List<Discipline> disciplines,
			Map<UUID, PlayerSummary> members) {
		Map<Integer, List<UUID>> playersBySlot = lineup.playersBySlot();
		List<LineupResponse.Slot> slots = new ArrayList<>();
		for (TeamRulesResponse.Slot slot : TeamRulesResponse.slots(disciplines)) {
			List<LineupResponse.LineupPlayer> players = playersBySlot.getOrDefault(slot.slot(), List.of())
				.stream()
				.map((id) -> {
					PlayerSummary player = members.get(id);
					return (player != null)
							? new LineupResponse.LineupPlayer(id, player.firstName(), player.lastName(), player.gender())
							: new LineupResponse.LineupPlayer(id, null, null, null);
				})
				.toList();
			slots.add(new LineupResponse.Slot(slot.slot(), slot.discipline(), slot.label(), players));
		}
		return new LineupResponse(lineup.getTieId(), lineup.getTeamId(), lineup.getStatus(), slots,
				lineup.getSubmittedAt(), lineup.getReviewedAt(), lineup.getRejectionReason());
	}

}
