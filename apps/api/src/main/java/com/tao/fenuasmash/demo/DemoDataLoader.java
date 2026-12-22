package com.tao.fenuasmash.demo;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import com.tao.fenuasmash.account.UserRole;
import com.tao.fenuasmash.common.security.JwtService;
import com.tao.fenuasmash.common.security.TokenClaims;

/**
 * Loads a realistic demo tournament once the application is ready: organization, clubs,
 * players, events, registrations, published draws and schedule, tablets, and matches already
 * played or in progress.
 * <p>
 * Only with the {@code demo} profile, never with {@code prod}. Everything goes through the
 * REST API, so the demo data follows the same rules as real data. Nothing is loaded when the
 * demo tournament already exists.
 */
@Component
@Profile(DemoDataLoader.PROFILE)
class DemoDataLoader {

	static final String PROFILE = "demo";

	static final String ORGANIZATION_NAME = "Ligue de démonstration";

	static final String TOURNAMENT_NAME = "Open de démonstration";

	static final String ORGANIZER_EMAIL = "organisateur@fenuasmash.local";

	static final String ORGANIZER_PASSWORD = "demo-organisateur";

	/** Matches played to the end, then matches left in progress on the courts. */
	static final int FINISHED_MATCHES = 12;

	static final int MATCHES_IN_PROGRESS = 3;

	private static final ZoneId TAHITI = ZoneId.of("Pacific/Tahiti");

	private static final Logger log = LoggerFactory.getLogger(DemoDataLoader.class);

	private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
	};

	private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
	};

	private static final String[] MEN = { "Teva", "Manutea", "Raiarii", "Tamatea", "Heimana", "Tehotu", "Moana",
			"Hiro", "Tauarii", "Ariiki", "Mateo", "Kevin", "Vaitea", "Toa", "Rahiti", "Nohea" };

	private static final String[] WOMEN = { "Hinano", "Tehani", "Mateata", "Poerava", "Vaimiti", "Heirani",
			"Titaua", "Maeva", "Tiare", "Hinatea", "Vaea", "Moerani" };

	private static final String[] LAST_NAMES = { "Teriitahi", "Tehei", "Tapu", "Tetuanui", "Maiau", "Teururai",
			"Taputu", "Vairaaroa", "Tefaatau", "Raapoto", "Mahinui", "Tavaearii", "Amaru", "Temauri" };

	private static final String[][] CLUBS = { { "AS Papeete Badminton", "Papeete" },
			{ "Faa'a Badminton Club", "Faa'a" }, { "Punaauia Volants", "Punaauia" }, { "Pirae Smash", "Pirae" },
			{ "Moorea Badminton", "Moorea" }, { "Raiatea Bad Club", "Uturoa" } };

	private final JwtService jwtService;

	private final Environment environment;

	/** Always the same demo, run after run. */
	private final Random random = new Random(2026);

	private RestClient organizer;

	DemoDataLoader(JwtService jwtService, Environment environment) {
		if (environment.acceptsProfiles(Profiles.of("prod"))) {
			throw new IllegalStateException("The demo data is never loaded in production: remove the demo profile");
		}
		this.jwtService = jwtService;
		this.environment = environment;
	}

	@EventListener(ApplicationReadyEvent.class)
	void load() {
		String token = jwtService.issue(new TokenClaims(UUID.randomUUID(), UserRole.ADMIN, null)).value();
		this.organizer = RestClient.builder()
			.baseUrl("http://localhost:" + environment.getRequiredProperty("local.server.port") + "/api")
			.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + token)
			.build();
		if (get("/tournaments", LIST).stream().anyMatch((t) -> TOURNAMENT_NAME.equals(t.get("name")))) {
			log.info("Demo data already loaded: nothing to do");
			return;
		}
		log.info("Loading the demo data…");
		UUID organizationId = id(post("/organizations", Map.of("name", ORGANIZATION_NAME)));
		createOrganizer(organizationId);
		List<UUID> clubs = clubs();
		List<UUID> men = players("MALE", MEN, clubs, 1985);
		List<UUID> women = players("FEMALE", WOMEN, clubs, 1990);

		LocalDate today = LocalDate.now(TAHITI);
		Instant dayOne = today.atTime(LocalTime.of(8, 0)).atZone(TAHITI).toInstant();
		Instant dayTwo = dayOne.plus(1, ChronoUnit.DAYS);
		UUID tournamentId = tournament(organizationId, dayOne, dayTwo.plus(10, ChronoUnit.HOURS));

		UUID singlesMen = event(tournamentId, "Simple Homme", "MS", dayOne, 4);
		UUID singlesWomen = event(tournamentId, "Simple Dame", "WS", dayOne, 2);
		UUID mixed = event(tournamentId, "Double Mixte", "XD", dayTwo, 2);
		men.forEach((player) -> register(singlesMen, player, null));
		women.subList(0, 8).forEach((player) -> register(singlesWomen, player, null));
		for (int i = 0; i < 8; i++) {
			register(mixed, men.get(i), women.get(i));
		}
		for (UUID event : List.of(singlesMen, singlesWomen, mixed)) {
			post("/events/" + event + "/draw", Map.of("qualifiersPerPool", 2, "randomSeed", 2026));
			post("/events/" + event + "/draw/publish", Map.of());
		}
		post("/tournaments/" + tournamentId + "/schedule", Map.of());
		post("/tournaments/" + tournamentId + "/schedule/publish", Map.of());

		play(tournamentId);
		log.info("Demo data loaded: tournament \"{}\", log in as {} / {}", TOURNAMENT_NAME, ORGANIZER_EMAIL,
				ORGANIZER_PASSWORD);
	}

	private void createOrganizer(UUID organizationId) {
		try {
			post("/accounts", Map.of("email", ORGANIZER_EMAIL, "password", ORGANIZER_PASSWORD, "role", "ORGANIZER",
					"organizationId", organizationId));
		}
		catch (HttpClientErrorException.Conflict ex) {
			log.info("Demo organizer account already exists");
		}
	}

	/** The clubs, found by name when they are already there. */
	private List<UUID> clubs() {
		Map<String, UUID> existing = new HashMap<>();
		get("/clubs", LIST).forEach((club) -> existing.put((String) club.get("name"), id(club)));
		List<UUID> ids = new ArrayList<>();
		for (String[] club : CLUBS) {
			UUID id = existing.get(club[0]);
			ids.add((id != null) ? id : id(post("/clubs", Map.of("name", club[0], "city", club[1]))));
		}
		return ids;
	}

	/** Ranked players, the strongest first. */
	private List<UUID> players(String gender, String[] firstNames, List<UUID> clubs, int birthYear) {
		List<UUID> ids = new ArrayList<>();
		for (int i = 0; i < firstNames.length; i++) {
			Map<String, Object> ranking = ranking(1000 - i * 50, i + 1);
			Map<String, Object> player = new LinkedHashMap<>();
			player.put("firstName", firstNames[i]);
			player.put("lastName", LAST_NAMES[i % LAST_NAMES.length]);
			player.put("gender", gender);
			player.put("birthDate", LocalDate.of(birthYear + i % 15, 1 + i % 12, 1 + i % 28).toString());
			player.put("clubId", clubs.get(i % clubs.size()));
			player.put("rankings", Map.of("singles", ranking, "doubles", ranking, "mixed", ranking));
			ids.add(id(post("/players", player)));
		}
		return ids;
	}

	private static Map<String, Object> ranking(int points, int position) {
		return Map.of("points", points, "position", position);
	}

	private UUID tournament(UUID organizationId, Instant startsAt, Instant endsAt) {
		Map<String, Object> tournament = new LinkedHashMap<>();
		tournament.put("organizationId", organizationId);
		tournament.put("name", TOURNAMENT_NAME);
		tournament.put("startsAt", startsAt.toString());
		tournament.put("endsAt", endsAt.toString());
		tournament.put("minimumRestMinutes", 20);
		tournament.put("averageMatchMinutes", 25);
		tournament.put("convocationLeadMinutes", 30);
		tournament.put("courtCount", 6);
		tournament.put("competitionType", "INDIVIDUAL");
		tournament.put("drawFormat", "POOLS_THEN_ELIMINATION");
		tournament.put("playMode", "SETS");
		tournament.put("scoring", Map.of("gamesToWin", 2, "pointsToWin", 21, "twoPointLead", true, "pointCap", 30));
		tournament.put("disciplines", List.of("MS", "WS", "XD"));
		return id(post("/tournaments", tournament));
	}

	private UUID event(UUID tournamentId, String name, String discipline, Instant start, int poolCount) {
		Map<String, Object> event = new LinkedHashMap<>();
		event.put("name", name);
		event.put("discipline", discipline);
		event.put("categoryType", "OPEN");
		event.put("plannedDate", start.toString());
		event.put("plannedEndDate", start.plus(10, ChronoUnit.HOURS).toString());
		event.put("poolCount", poolCount);
		event.put("poolSize", 4);
		event.put("qualifiersPerPool", 2);
		return id(post("/tournaments/" + tournamentId + "/events", event));
	}

	private void register(UUID eventId, UUID playerId, UUID partnerId) {
		Map<String, Object> registration = new HashMap<>();
		registration.put("playerId", playerId);
		registration.put("partnerId", partnerId);
		post("/events/" + eventId + "/registrations", registration);
	}

	/**
	 * Plays the first matches of the queue to the end, then leaves a few in progress, each on
	 * a court with its paired tablet.
	 */
	private void play(UUID tournamentId) {
		List<Map<String, Object>> courts = new ArrayList<>(get("/tournaments/" + tournamentId + "/courts", LIST));
		courts.sort(Comparator.comparingInt((court) -> ((Number) court.get("number")).intValue()));
		Map<UUID, RestClient> tablets = new LinkedHashMap<>();
		for (Map<String, Object> court : courts.subList(0, MATCHES_IN_PROGRESS + 1)) {
			tablets.put(id(court), tablet(id(court)));
		}
		List<UUID> courtIds = new ArrayList<>(tablets.keySet());
		for (int i = 0; i < FINISHED_MATCHES + MATCHES_IN_PROGRESS; i++) {
			boolean toTheEnd = i < FINISHED_MATCHES;
			UUID courtId = toTheEnd ? courtIds.get(i % courtIds.size()) : courtIds.get(i - FINISHED_MATCHES);
			Map<String, Object> match = nextMatch(tournamentId);
			if (match == null) {
				return;
			}
			match = post("/matches/" + id(match) + "/court",
					Map.of("courtId", courtId, "stateVersion", match.get("stateVersion")));
			RestClient tablet = tablets.get(courtId);
			for (String status : List.of("WARMUP", "IN_PROGRESS")) {
				match = post(tablet, "/matches/" + id(match) + "/status",
						Map.of("status", status, "stateVersion", match.get("stateVersion")));
			}
			List<String> rallies = rallies();
			sendPoints(tablet, id(match), toTheEnd ? rallies : rallies.subList(0, rallies.size() / 3));
		}
	}

	private Map<String, Object> nextMatch(UUID tournamentId) {
		markReady(tournamentId);
		return get("/tournaments/" + tournamentId + "/match-queue", LIST).stream()
			.filter((queued) -> Boolean.TRUE.equals(queued.get("available")))
			.map(DemoDataLoader::matchOf)
			.findFirst()
			.orElse(null);
	}

	/** As the organizer does: every match whose two sides are known goes to the queue. */
	private void markReady(UUID tournamentId) {
		for (Map<String, Object> match : get("/tournaments/" + tournamentId + "/matches?status=SCHEDULED", LIST)) {
			if (match.get("sideA") != null && match.get("sideB") != null) {
				post("/matches/" + id(match) + "/status",
						Map.of("status", "READY", "stateVersion", match.get("stateVersion")));
			}
		}
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> matchOf(Map<String, Object> queued) {
		return (Map<String, Object>) queued.get("match");
	}

	private RestClient tablet(UUID courtId) {
		Map<String, Object> code = post("/courts/" + courtId + "/pairing-code", Map.of());
		Map<String, Object> paired = RestClient.create(baseUrl())
			.post()
			.uri("/tablets/pair")
			.body(Map.of("code", code.get("code"), "deviceName", "Tablette de démonstration"))
			.retrieve()
			.body(OBJECT);
		return RestClient.builder()
			.baseUrl(baseUrl())
			.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + paired.get("accessToken"))
			.build();
	}

	/**
	 * The rallies of a whole match in two games to win, to 21 points with a 2-point lead,
	 * capped at 30: "A" or "B" for the side that wins each rally.
	 */
	List<String> rallies() {
		double strengthA = 0.35 + random.nextDouble() * 0.3;
		List<String> rallies = new ArrayList<>();
		int gamesA = 0;
		int gamesB = 0;
		while (gamesA < 2 && gamesB < 2) {
			int a = 0;
			int b = 0;
			while (!gameOver(a, b)) {
				if (random.nextDouble() < strengthA) {
					a++;
					rallies.add("A");
				}
				else {
					b++;
					rallies.add("B");
				}
			}
			if (a > b) {
				gamesA++;
			}
			else {
				gamesB++;
			}
		}
		return rallies;
	}

	static boolean gameOver(int a, int b) {
		int high = Math.max(a, b);
		return high == 30 || (high >= 21 && Math.abs(a - b) >= 2);
	}

	private void sendPoints(RestClient tablet, UUID matchId, List<String> rallies) {
		Instant now = Instant.now();
		for (int from = 0; from < rallies.size(); from += 100) {
			List<Map<String, Object>> events = new ArrayList<>();
			for (int i = from; i < Math.min(from + 100, rallies.size()); i++) {
				events.add(Map.of("id", UUID.randomUUID(), "sequence", i + 1, "type", "POINT", "side", rallies.get(i),
						"occurredAt", now.toString()));
			}
			post(tablet, "/matches/" + matchId + "/events", Map.of("events", events));
		}
	}

	private String baseUrl() {
		return "http://localhost:" + environment.getRequiredProperty("local.server.port") + "/api";
	}

	private <T> T get(String uri, ParameterizedTypeReference<T> type) {
		return organizer.get().uri(uri).retrieve().body(type);
	}

	private Map<String, Object> post(String uri, Object body) {
		return post(organizer, uri, body);
	}

	private static Map<String, Object> post(RestClient client, String uri, Object body) {
		var response = client.post().uri(uri).body(body).retrieve().toEntity(OBJECT);
		return (response.getStatusCode() == HttpStatus.NO_CONTENT) ? Map.of() : response.getBody();
	}

	private static UUID id(Map<String, Object> resource) {
		return UUID.fromString((String) resource.get("id"));
	}

}
