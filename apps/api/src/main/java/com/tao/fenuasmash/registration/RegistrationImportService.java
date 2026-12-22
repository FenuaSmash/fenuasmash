package com.tao.fenuasmash.registration;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tao.fenuasmash.club.ClubService;
import com.tao.fenuasmash.common.error.FieldValidationException;
import com.tao.fenuasmash.common.error.NotFoundException;
import com.tao.fenuasmash.common.text.TextKeys;
import com.tao.fenuasmash.draw.DrawLock;
import com.tao.fenuasmash.event.BirthYearBounds;
import com.tao.fenuasmash.event.EventResponse;
import com.tao.fenuasmash.event.EventService;
import com.tao.fenuasmash.player.Gender;
import com.tao.fenuasmash.player.PlayerService;
import com.tao.fenuasmash.player.PlayerSummary;
import com.tao.fenuasmash.registration.ImportReport.Candidate;
import com.tao.fenuasmash.registration.ImportReport.EntryReport;
import com.tao.fenuasmash.registration.ImportReport.Issue;
import com.tao.fenuasmash.registration.ImportReport.MatchReason;
import com.tao.fenuasmash.registration.ImportReport.MatchResult;
import com.tao.fenuasmash.registration.ImportReport.PlayerMatch;
import com.tao.fenuasmash.registration.ImportReport.RowReport;
import com.tao.fenuasmash.registration.ImportRequest.DecisionAction;
import com.tao.fenuasmash.registration.ImportRequest.Entry;
import com.tao.fenuasmash.registration.ImportRequest.PartnerKind;
import com.tao.fenuasmash.registration.ImportRequest.Row;
import com.tao.fenuasmash.tournament.Discipline;
import com.tao.fenuasmash.tournament.TournamentService;

/**
 * Import of the answers to a registration form: each row is matched to a known player (or a new
 * one), each entry is checked with the rules of {@link RegistrationService}, and partners named
 * in the answers are matched to other rows or known players. With {@code dryRun}, nothing is
 * written: the report tells what the import would do.
 */
@Service
class RegistrationImportService {

	private static final int MAX_CANDIDATES = 5;

	private final RegistrationRepository repository;

	private final EventService eventService;

	private final TournamentService tournamentService;

	private final PlayerService playerService;

	private final ClubService clubService;

	private final DrawLock drawLock;

	private final Clock clock;

	RegistrationImportService(RegistrationRepository repository, EventService eventService,
			TournamentService tournamentService, PlayerService playerService, ClubService clubService,
			DrawLock drawLock) {
		this.repository = repository;
		this.eventService = eventService;
		this.tournamentService = tournamentService;
		this.playerService = playerService;
		this.clubService = clubService;
		this.drawLock = drawLock;
		this.clock = Clock.systemUTC();
	}

	@Transactional
	ImportReport importRows(UUID tournamentId, ImportRequest request, boolean dryRun) {
		if (!tournamentService.exists(tournamentId)) {
			throw new NotFoundException("Tournament", tournamentId);
		}
		Set<Integer> numbers = new HashSet<>();
		for (Row row : request.rows()) {
			if (!numbers.add(row.rowNumber())) {
				throw new FieldValidationException("rows", "row numbers must be unique");
			}
		}
		Analysis analysis = new Analysis(tournamentId, request.rows());
		analysis.run();
		if (!dryRun) {
			analysis.write();
		}
		return analysis.report(dryRun);
	}

	private static Issue issue(String code, String message) {
		return new Issue(code, message);
	}

	private static List<String> nameKeys(String firstName, String lastName) {
		return List.of(TextKeys.of(firstName + " " + lastName), TextKeys.of(lastName + " " + firstName));
	}

	static int levenshtein(String a, String b) {
		int[] row = new int[b.length() + 1];
		for (int j = 0; j <= b.length(); j++) {
			row[j] = j;
		}
		for (int i = 1; i <= a.length(); i++) {
			int previous = row[0];
			row[0] = i;
			for (int j = 1; j <= b.length(); j++) {
				int current = row[j];
				row[j] = Math.min(Math.min(row[j] + 1, row[j - 1] + 1),
						previous + ((a.charAt(i - 1) == b.charAt(j - 1)) ? 0 : 1));
				previous = current;
			}
		}
		return row[b.length()];
	}

	/** EXACT or PROBABLE select the player; AMBIGUOUS leaves the choice to the organizer. */
	static PlayerMatch classify(List<Candidate> candidates, boolean withBirthDate) {
		List<Candidate> exact = candidates.stream()
			.filter((c) -> c.reasons().contains(MatchReason.SAME_NAME)
					&& (!withBirthDate || c.reasons().contains(MatchReason.SAME_BIRTH_DATE)))
			.toList();
		List<Candidate> probable = candidates.stream()
			.filter((c) -> c.reasons().contains(MatchReason.SIMILAR_NAME)
					&& (!withBirthDate || c.reasons().contains(MatchReason.SAME_BIRTH_DATE)))
			.toList();
		if (exact.size() == 1 && (candidates.size() == 1 || withBirthDate)) {
			return new PlayerMatch(MatchResult.EXACT, exact.getFirst().player().id(), candidates);
		}
		if (exact.isEmpty() && probable.size() == 1 && candidates.size() == 1) {
			return new PlayerMatch(MatchResult.PROBABLE, probable.getFirst().player().id(), candidates);
		}
		return new PlayerMatch(candidates.isEmpty() ? MatchResult.NONE : MatchResult.AMBIGUOUS, null, candidates);
	}

	private static final class RowState {

		final Row row;

		PlayerMatch match;

		/** The known player of the row, or null for a new player. */
		UUID playerId;

		final List<Issue> issues = new ArrayList<>();

		RowState(Row row) {
			this.row = row;
		}

		boolean blocked() {
			return !issues.isEmpty();
		}

	}

	private static final class EntryState {

		final UUID eventId;

		RegistrationStatus status;

		PlayerMatch partnerMatch;

		final List<Issue> issues = new ArrayList<>();

		/** The row whose registration already holds this pair: no registration of its own. */
		Integer coveredByRow;

		/** The partner when named in another row of the file. */
		Integer partnerRow;

		/** The partner when a known player. */
		UUID partnerId;

		EntryState(UUID eventId) {
			this.eventId = eventId;
		}

		EntryReport report() {
			return new EntryReport(eventId, status, partnerMatch, List.copyOf(issues));
		}

	}

	/** One import: the state of the database it reads, and what it plans row by row. */
	private final class Analysis {

		private final UUID tournamentId;

		private final List<Row> rows;

		private final Map<UUID, EventResponse> events = new HashMap<>();

		private final List<List<Discipline>> forbiddenCombinations;

		private final List<PlayerSummary> players;

		private final Map<UUID, PlayerSummary> playersById = new HashMap<>();

		private final List<Registration> registrations;

		private final Map<String, Optional<UUID>> clubIds = new HashMap<>();

		private final Map<Integer, RowState> states = new LinkedHashMap<>();

		private final Map<Integer, List<EntryState>> entries = new LinkedHashMap<>();

		private final Map<UUID, Integer> planned = new HashMap<>();

		Analysis(UUID tournamentId, List<Row> rows) {
			this.tournamentId = tournamentId;
			this.rows = rows;
			for (EventResponse event : eventService.findAllByTournament(tournamentId)) {
				events.put(event.id(), event);
			}
			this.forbiddenCombinations = tournamentService.findById(tournamentId).forbiddenCombinations();
			this.players = playerService.findAllSummaries();
			for (PlayerSummary player : players) {
				playersById.put(player.id(), player);
			}
			this.registrations = repository.findByTournamentId(tournamentId);
		}

		void run() {
			for (Row row : rows) {
				states.put(row.rowNumber(), matchPlayer(row));
			}
			for (RowState state : states.values()) {
				List<Discipline> accepted = new ArrayList<>();
				List<EntryState> rowEntries = new ArrayList<>();
				for (Entry entry : state.row.entries()) {
					rowEntries.add(checkEntry(state, entry, accepted));
				}
				entries.put(state.row.rowNumber(), rowEntries);
			}
		}

		private RowState matchPlayer(Row row) {
			RowState state = new RowState(row);
			PlayerMatch match = classify(
					candidatesFor(row.firstName() + " " + row.lastName(), row.birthDate(), row.clubName()), true);
			ImportRequest.Decision decision = row.playerDecision();
			if (decision != null && decision.action() == DecisionAction.USE_EXISTING) {
				if (decision.playerId() == null || !playersById.containsKey(decision.playerId())) {
					state.issues.add(issue("PLAYER_NOT_FOUND", "The chosen player does not exist"));
				}
				match = match.select(decision.playerId());
			}
			else if (decision != null) {
				match = match.select(null);
			}
			else if (match.result() == MatchResult.AMBIGUOUS) {
				state.issues.add(issue("PLAYER_UNRESOLVED", "Several possible profiles: choose one"));
			}
			if (clubId(row.clubName()).isEmpty() && (row.clubCity() == null || row.clubCity().isBlank())) {
				state.issues.add(issue("CLUB_CITY_REQUIRED", "New club without city"));
			}
			state.match = match;
			state.playerId = match.selectedPlayerId();
			return state;
		}

		private EntryState checkEntry(RowState state, Entry entry, List<Discipline> accepted) {
			Row row = state.row;
			EntryState result = new EntryState(entry.eventId());
			EventResponse event = events.get(entry.eventId());
			if (event == null) {
				result.issues.add(issue("EVENT_NOT_FOUND", "Unknown event"));
				return result;
			}
			if (state.blocked()) {
				return result;
			}
			Gender partnerGender = null;
			LocalDate partnerBirthDate = null;
			if (DisciplineRules.isSingles(event.discipline())) {
				result.status = RegistrationStatus.CONFIRMED;
			}
			else if (entry.partner().kind() != PartnerKind.NAMED || isBlank(entry.partner().name())) {
				result.status = RegistrationStatus.LOOKING_FOR_PARTNER;
			}
			else {
				String name = entry.partner().name();
				ImportRequest.Decision decision = entry.partnerDecision();
				Row other = (decision != null) ? null : rowNamed(name, row.rowNumber());
				if (other != null && !states.get(other.rowNumber()).blocked()) {
					result.partnerRow = other.rowNumber();
					result.partnerId = states.get(other.rowNumber()).playerId;
					result.partnerMatch = new PlayerMatch(MatchResult.EXACT, result.partnerId, List.of());
					partnerGender = other.gender();
					partnerBirthDate = other.birthDate();
					boolean namesBack = other.entries()
						.stream()
						.anyMatch((e) -> e.eventId().equals(event.id()) && e.partner().kind() == PartnerKind.NAMED
								&& !isBlank(e.partner().name())
								&& rowNamed(e.partner().name(), other.rowNumber()) == row);
					boolean otherInEvent = other.entries().stream().anyMatch((e) -> e.eventId().equals(event.id()));
					EntryState otherEntry = Optional.ofNullable(entries.get(other.rowNumber()))
						.flatMap((list) -> list.stream().filter((e) -> e.eventId.equals(event.id())).findFirst())
						.orElse(null);
					if (namesBack && otherEntry != null && otherEntry.status == null) {
						clearPartner(result);
						partnerGender = null;
						partnerBirthDate = null;
						result.status = RegistrationStatus.LOOKING_FOR_PARTNER;
						result.issues.add(issue("PARTNER_UNRESOLVED", "\"" + name + "\" cannot play this event"));
					}
					else if (namesBack) {
						result.status = RegistrationStatus.CONFIRMED;
						if (otherEntry != null) {
							result.coveredByRow = other.rowNumber();
						}
					}
					else if (otherInEvent) {
						clearPartner(result);
						partnerGender = null;
						partnerBirthDate = null;
						result.status = RegistrationStatus.LOOKING_FOR_PARTNER;
						result.issues
							.add(issue("PARTNER_UNRESOLVED", "\"" + name + "\" registered with someone else"));
					}
					else {
						result.status = RegistrationStatus.PENDING_PARTNER;
					}
				}
				else {
					PlayerMatch match = classify(candidatesFor(name, null, null), false);
					UUID chosen = null;
					if (decision != null && decision.action() == DecisionAction.USE_EXISTING) {
						chosen = decision.playerId();
						match = match.select(chosen);
					}
					else if (decision == null
							&& (match.result() == MatchResult.EXACT || match.result() == MatchResult.PROBABLE)) {
						chosen = match.selectedPlayerId();
					}
					result.partnerMatch = match;
					PlayerSummary partner = (chosen != null) ? playersById.get(chosen) : null;
					if (partner != null && !partner.id().equals(state.playerId)) {
						result.partnerId = partner.id();
						partnerGender = partner.gender();
						partnerBirthDate = partner.birthDate();
						result.status = RegistrationStatus.PENDING_PARTNER;
					}
					else {
						result.status = RegistrationStatus.LOOKING_FOR_PARTNER;
						result.issues.add(issue("PARTNER_UNRESOLVED", "Partner \"" + name + "\" not found"));
					}
				}
			}

			Issue blocking = blocking(state, result, event, partnerGender, partnerBirthDate, accepted);
			if (blocking != null) {
				result.issues.add(blocking);
				result.status = null;
			}
			else {
				accepted.add(event.discipline());
				if (result.coveredByRow == null) {
					planned.merge(event.id(), 1, Integer::sum);
				}
			}
			return result;
		}

		private Issue blocking(RowState state, EntryState entry, EventResponse event, Gender partnerGender,
				LocalDate partnerBirthDate, List<Discipline> accepted) {
			PlayerSummary known = (state.playerId != null) ? playersById.get(state.playerId) : null;
			Gender gender = (known != null) ? known.gender() : state.row.gender();
			LocalDate birthDate = (known != null) ? known.birthDate() : state.row.birthDate();
			BirthYearBounds years = new BirthYearBounds(event.minBirthYear(), event.maxBirthYear());
			if (!DisciplineRules.playerGenders(event.discipline()).contains(gender)) {
				return issue("PLAYER_NOT_ELIGIBLE", "Wrong gender for this event");
			}
			if (!years.allows(birthDate)) {
				return issue("PLAYER_NOT_ELIGIBLE", "Wrong age for this event");
			}
			if (partnerGender != null && !DisciplineRules.partnerGenders(event.discipline(), gender).contains(partnerGender)) {
				return issue("PARTNER_NOT_ELIGIBLE", "The partner's gender does not fit this event");
			}
			if (partnerBirthDate != null && !years.allows(partnerBirthDate)) {
				return issue("PARTNER_NOT_ELIGIBLE", "The partner's age does not fit this event");
			}
			if (drawLock.isLocked(event.id())) {
				return issue("DRAW_PUBLISHED", "The draw of this event is published");
			}
			if (registered(event.id(), state.playerId)) {
				return issue("ALREADY_REGISTERED", "Already registered in this event");
			}
			if (registered(event.id(), entry.partnerId)) {
				return issue("PARTNER_ALREADY_REGISTERED", "Partner already registered");
			}
			if (forbidden(event, state.playerId, accepted)) {
				return issue("FORBIDDEN_COMBINATION", "Forbidden combination");
			}
			long count = registrations.stream().filter((r) -> r.getEventId().equals(event.id())).count();
			if (entry.coveredByRow == null && event.maxEntries() != null
					&& count + planned.getOrDefault(event.id(), 0) >= event.maxEntries()) {
				return issue("EVENT_FULL", "This event is full");
			}
			return null;
		}

		private boolean registered(UUID eventId, UUID playerId) {
			return playerId != null && registrations.stream()
				.anyMatch((r) -> r.getEventId().equals(eventId)
						&& (r.getPlayerId().equals(playerId) || playerId.equals(r.getPartnerId())));
		}

		/** With the disciplines accepted earlier in the row and those the player already plays. */
		private boolean forbidden(EventResponse event, UUID playerId, List<Discipline> accepted) {
			if (forbiddenCombinations.isEmpty()) {
				return false;
			}
			List<Discipline> played = new ArrayList<>(accepted);
			if (playerId != null) {
				for (Registration registration : registrations) {
					if (registration.getPlayerId().equals(playerId) || playerId.equals(registration.getPartnerId())) {
						EventResponse other = events.get(registration.getEventId());
						if (other != null && !other.id().equals(event.id())) {
							played.add(other.discipline());
						}
					}
				}
			}
			return forbiddenCombinations.stream()
				.anyMatch((pair) -> (pair.get(0) == event.discipline() && played.contains(pair.get(1)))
						|| (pair.get(1) == event.discipline() && played.contains(pair.get(0))));
		}

		private List<Candidate> candidatesFor(String name, LocalDate birthDate, String clubName) {
			String wanted = TextKeys.of(name);
			List<Candidate> candidates = new ArrayList<>();
			for (PlayerSummary player : players) {
				List<String> keys = nameKeys(player.firstName(), player.lastName());
				boolean sameName = keys.contains(wanted);
				boolean similar = !sameName && keys.stream().mapToInt((key) -> levenshtein(key, wanted)).min().orElseThrow() <= 2;
				if (!sameName && !similar) {
					continue;
				}
				List<MatchReason> reasons = new ArrayList<>();
				reasons.add(sameName ? MatchReason.SAME_NAME : MatchReason.SIMILAR_NAME);
				if (birthDate != null) {
					reasons.add(birthDate.equals(player.birthDate()) ? MatchReason.SAME_BIRTH_DATE
							: MatchReason.DIFFERENT_BIRTH_DATE);
				}
				if (clubName != null && player.clubName() != null
						&& TextKeys.of(clubName).equals(TextKeys.of(player.clubName()))) {
					reasons.add(MatchReason.SAME_CLUB);
				}
				double score = (sameName ? 0.6 : 0.4) + (reasons.contains(MatchReason.SAME_BIRTH_DATE) ? 0.3 : 0)
						+ (reasons.contains(MatchReason.SAME_CLUB) ? 0.1 : 0);
				candidates.add(new Candidate(player, Math.round(score * 100) / 100.0, List.copyOf(reasons)));
			}
			return candidates.stream()
				.sorted(Comparator.comparingDouble(Candidate::score).reversed())
				.limit(MAX_CANDIDATES)
				.toList();
		}

		/** The only other row of the file with this name, or null. */
		private Row rowNamed(String name, int except) {
			String wanted = TextKeys.of(name);
			List<Row> found = rows.stream()
				.filter((r) -> r.rowNumber() != except && nameKeys(r.firstName(), r.lastName()).contains(wanted))
				.toList();
			return (found.size() == 1) ? found.getFirst() : null;
		}

		private Optional<UUID> clubId(String name) {
			return clubIds.computeIfAbsent(TextKeys.of(name), (key) -> clubService.findIdByName(name));
		}

		void write() {
			Instant now = clock.instant();
			Map<Integer, UUID> playerIds = new HashMap<>();
			for (RowState state : states.values()) {
				if (state.blocked()) {
					continue;
				}
				Row row = state.row;
				UUID playerId = state.playerId;
				if (playerId == null) {
					UUID clubId = clubId(row.clubName()).orElse(null);
					if (clubId == null) {
						clubId = clubService.createWithCity(row.clubName(), row.clubCity());
						clubIds.put(TextKeys.of(row.clubName()), Optional.of(clubId));
					}
					playerId = playerService.createImported(row.firstName(), row.lastName(), row.gender(),
							row.birthDate(), clubId, row.email(), row.phone())
						.id();
				}
				playerIds.put(row.rowNumber(), playerId);
			}
			for (RowState state : states.values()) {
				UUID playerId = playerIds.get(state.row.rowNumber());
				if (playerId == null) {
					continue;
				}
				Instant registeredAt = (state.row.registeredAt() != null) ? state.row.registeredAt() : now;
				for (EntryState entry : entries.get(state.row.rowNumber())) {
					if (entry.status == null || entry.coveredByRow != null) {
						continue;
					}
					UUID partnerId = (entry.partnerRow != null) ? playerIds.get(entry.partnerRow) : entry.partnerId;
					drawLock.beforeRegistrationsChange(entry.eventId);
					repository.save(new Registration(tournamentId, entry.eventId, playerId, partnerId, entry.status,
							now, registeredAt));
				}
			}
		}

		ImportReport report(boolean dryRun) {
			List<RowReport> reports = new ArrayList<>();
			for (RowState state : states.values()) {
				reports.add(new RowReport(state.row.rowNumber(), !dryRun && !state.blocked(), state.match,
						entries.get(state.row.rowNumber()).stream().map(EntryState::report).toList(),
						List.copyOf(state.issues)));
			}
			List<EntryState> counted = entries.values()
				.stream()
				.flatMap(List::stream)
				.filter((e) -> e.coveredByRow == null)
				.toList();
			ImportReport.Summary summary = new ImportReport.Summary(rows.size(),
					(int) reports.stream()
						.filter((r) -> !r.issues().isEmpty() || r.entries().stream().anyMatch((e) -> !e.issues().isEmpty()))
						.count(),
					(int) states.values().stream().filter((s) -> s.match.result() == MatchResult.EXACT).count(),
					(int) states.values().stream().filter((s) -> !s.blocked() && s.playerId == null).count(),
					(int) states.values()
						.stream()
						.filter((s) -> s.row.playerDecision() == null && (s.match.result() == MatchResult.PROBABLE
								|| s.match.result() == MatchResult.AMBIGUOUS))
						.count(),
					count(counted, RegistrationStatus.CONFIRMED), count(counted, RegistrationStatus.PENDING_PARTNER),
					count(counted, RegistrationStatus.LOOKING_FOR_PARTNER));
			return new ImportReport(dryRun, summary, reports);
		}

		private static int count(List<EntryState> entries, RegistrationStatus status) {
			return (int) entries.stream().filter((e) -> e.status == status).count();
		}

	}

	private static void clearPartner(EntryState entry) {
		entry.partnerRow = null;
		entry.partnerId = null;
	}

	private static boolean isBlank(String text) {
		return text == null || text.isBlank();
	}

}
