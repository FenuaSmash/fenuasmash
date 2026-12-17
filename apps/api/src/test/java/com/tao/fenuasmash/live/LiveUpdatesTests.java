package com.tao.fenuasmash.live;

import static com.tao.fenuasmash.TestTokens.organizer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.net.http.WebSocketHandshakeException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.tao.fenuasmash.DatabaseCleaner;
import com.tao.fenuasmash.TestcontainersConfiguration;
import com.tao.fenuasmash.common.security.JwtService;

/** Real WebSocket clients, connected without a token, following changes made through the API. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class LiveUpdatesTests {

	/** The acceptance criterion: a point is shown in less than 2 seconds. */
	private static final long MAX_DELAY_SECONDS = 2;

	@Autowired
	private MockMvc mvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private JdbcTemplate jdbc;

	@Value("${local.server.port}")
	private int port;

	private final HttpClient http = HttpClient.newHttpClient();

	private final List<Client> opened = new ArrayList<>();

	private UUID organizationId;

	private UUID tournamentId;

	private UUID eventId;

	private UUID matchId;

	private String tablet;

	@BeforeEach
	void setUp() throws Exception {
		DatabaseCleaner.clean(jdbc);
		organizationId = UUID.randomUUID();
		jdbc.update("INSERT INTO organization (id, name, created_at) VALUES (?, ?, ?)", organizationId,
				"Ligue de Badminton de Polynésie", Timestamp.from(Instant.now()));
		tournamentId = insertTournament();
		eventId = createEvent(tournamentId);
		matchId = createMatch(eventId);
	}

	@AfterEach
	void closeClients() {
		opened.forEach((client) -> client.socket.abort());
		http.close();
	}

	@Test
	void everyMatchIsSentOnConnection() throws Exception {
		String snapshot = connect(tournamentId).next();

		assertThat(JsonPath.<String>read(snapshot, "$.type")).isEqualTo("SNAPSHOT");
		assertThat(JsonPath.<List<String>>read(snapshot, "$.matches[*].id")).containsExactly(matchId.toString());
	}

	@Test
	void aPointIsSentToEveryClientInLessThanTwoSeconds() throws Exception {
		startMatch();
		Client first = connect(tournamentId);
		Client second = connect(tournamentId);
		first.next();
		second.next();

		sendPoint(1).andExpect(status().isOk());

		for (Client client : List.of(first, second)) {
			String update = client.next();
			assertThat(JsonPath.<String>read(update, "$.type")).isEqualTo("MATCHES_UPDATED");
			assertThat(JsonPath.<List<String>>read(update, "$.matches[*].id")).containsExactly(matchId.toString());
			assertThat(JsonPath.<Integer>read(update, "$.matches[0].score.games[0].a")).isEqualTo(1);
		}
	}

	@Test
	void statusChangesAndNewMatchesAreSent() throws Exception {
		Client client = connect(tournamentId);
		client.next();

		changeStatus("READY", 0);
		assertThat(JsonPath.<String>read(client.next(), "$.matches[0].status")).isEqualTo("READY");

		UUID created = createMatch(eventId);
		assertThat(JsonPath.<String>read(client.next(), "$.matches[0].id")).isEqualTo(created.toString());
	}

	@Test
	void aRefusedChangeIsNotSent() throws Exception {
		startMatch();
		Client client = connect(tournamentId);
		client.next();

		sendPoint(5).andExpect(status().is4xxClientError());
		sendPoint(1).andExpect(status().isOk());

		assertThat(JsonPath.<Integer>read(client.next(), "$.matches[0].score.games[0].a")).isEqualTo(1);
		assertThat(client.messages).isEmpty();
	}

	@Test
	void aClientThatReconnectsGetsWhatItMissed() throws Exception {
		startMatch();
		Client client = connect(tournamentId);
		client.next();
		client.socket.abort();
		sendPoint(1).andExpect(status().isOk());
		sendPoint(2).andExpect(status().isOk());

		String snapshot = connect(tournamentId).next();

		assertThat(JsonPath.<String>read(snapshot, "$.type")).isEqualTo("SNAPSHOT");
		assertThat(JsonPath.<Integer>read(snapshot, "$.matches[0].score.games[0].a")).isEqualTo(2);
	}

	@Test
	void anotherTournamentIsNotDisturbed() throws Exception {
		UUID other = insertTournament();
		UUID otherEvent = createEvent(other);
		Client client = connect(other);
		client.next();

		changeStatus("READY", 0);
		UUID created = createMatch(otherEvent);

		// The first message is about its own match: nothing came before
		assertThat(JsonPath.<String>read(client.next(), "$.matches[0].id")).isEqualTo(created.toString());
	}

	@Test
	void deletingAnEventSendsANewSnapshot() throws Exception {
		Client client = connect(tournamentId);
		client.next();

		mvc.perform(delete("/api/events/{id}", eventId).with(organizer(jwtService))).andExpect(status().isNoContent());

		String snapshot = client.next();
		assertThat(JsonPath.<String>read(snapshot, "$.type")).isEqualTo("SNAPSHOT");
		assertThat(JsonPath.<List<Object>>read(snapshot, "$.matches")).isEmpty();
	}

	@Test
	void anUnknownTournamentIsRefused() {
		for (String id : List.of(UUID.randomUUID().toString(), "not-a-uuid")) {
			assertThatThrownBy(() -> connect(id)).isInstanceOf(CompletionException.class)
				.cause()
				.isInstanceOfSatisfying(WebSocketHandshakeException.class,
						(ex) -> assertThat(ex.getResponse().statusCode()).isEqualTo(404));
		}
	}

	// ------------------------------------------------------------ Helpers

	private final class Client implements WebSocket.Listener {

		private final BlockingQueue<String> messages = new LinkedBlockingQueue<>();

		private final StringBuilder partial = new StringBuilder();

		private WebSocket socket;

		@Override
		public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
			partial.append(data);
			if (last) {
				messages.add(partial.toString());
				partial.setLength(0);
			}
			webSocket.request(1);
			return null;
		}

		String next() throws InterruptedException {
			String message = messages.poll(MAX_DELAY_SECONDS, TimeUnit.SECONDS);
			assertThat(message).as("message received in less than %d s", MAX_DELAY_SECONDS).isNotNull();
			return message;
		}

	}

	private Client connect(Object tournament) {
		Client client = new Client();
		// Another origin than the API, as behind a proxy
		client.socket = http.newWebSocketBuilder()
			.header("Origin", "https://fenuasmash.example")
			.buildAsync(URI.create("ws://localhost:" + port + "/ws/tournaments/" + tournament), client)
			.join();
		opened.add(client);
		return client;
	}

	private void startMatch() throws Exception {
		UUID court = jsonId(organizerPost("/api/tournaments/" + tournamentId + "/courts", "{}"));
		String code = JsonPath.read(body(organizerPost("/api/courts/" + court + "/pairing-code", "{}")), "$.code");
		tablet = JsonPath.read(body(mvc.perform(post("/api/tablets/pair").contentType(MediaType.APPLICATION_JSON)
			.content("{\"code\": \"" + code + "\"}"))), "$.accessToken");
		changeStatus("READY", 0);
		organizerPost("/api/matches/" + matchId + "/court", "{\"courtId\": \"" + court + "\", \"stateVersion\": 1}")
			.andExpect(status().isOk());
		changeStatus("WARMUP", 2);
		changeStatus("IN_PROGRESS", 3);
	}

	private ResultActions sendPoint(int sequence) throws Exception {
		return mvc.perform(post("/api/matches/{id}/events", matchId).header("Authorization", "Bearer " + tablet)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"events": [{"id": "%s", "sequence": %d, "type": "POINT", "side": "A",
					    "occurredAt": "2026-11-21T18:00:00Z"}]}""".formatted(UUID.randomUUID(), sequence)));
	}

	private void changeStatus(String status, int stateVersion) throws Exception {
		organizerPost("/api/matches/" + matchId + "/status",
				"{\"status\": \"%s\", \"stateVersion\": %d}".formatted(status, stateVersion))
			.andExpect(status().isOk());
	}

	private UUID createMatch(UUID event) throws Exception {
		return jsonId(organizerPost("/api/events/" + event + "/matches", "{\"sideA\": \"%s\", \"sideB\": \"%s\"}"
			.formatted(UUID.randomUUID(), UUID.randomUUID())).andExpect(status().isCreated()));
	}

	private UUID createEvent(UUID tournament) throws Exception {
		return jsonId(organizerPost("/api/tournaments/" + tournament + "/events",
				"{\"name\": \"Simple Hommes\", \"discipline\": \"MS\", \"categoryType\": \"OPEN\"}")
			.andExpect(status().isCreated()));
	}

	private ResultActions organizerPost(String path, String content) throws Exception {
		return mvc.perform(
				post(path).with(organizer(jwtService)).contentType(MediaType.APPLICATION_JSON).content(content));
	}

	private static String body(ResultActions result) throws Exception {
		return result.andReturn().getResponse().getContentAsString();
	}

	private static UUID jsonId(ResultActions result) throws Exception {
		return UUID.fromString(JsonPath.read(body(result), "$.id"));
	}

	private UUID insertTournament() {
		UUID id = UUID.randomUUID();
		Instant now = Instant.now();
		jdbc.update("""
				INSERT INTO tournament (id, organization_id, name, starts_at, ends_at, minimum_rest_minutes,
				    competition_type, draw_format, play_mode, games_to_win, points_to_win, two_point_lead, point_cap,
				    created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, 'INDIVIDUAL', 'SINGLE_ELIMINATION', 'SETS', 2, 21, TRUE, 30, ?, ?)
				""", id, organizationId, "Open " + id, Timestamp.from(now.plus(30, ChronoUnit.DAYS)),
				Timestamp.from(now.plus(32, ChronoUnit.DAYS)), 20, Timestamp.from(now), Timestamp.from(now));
		jdbc.update("INSERT INTO tournament_discipline (tournament_id, sort_order, discipline) VALUES (?, 0, 'MS')", id);
		return id;
	}

}
