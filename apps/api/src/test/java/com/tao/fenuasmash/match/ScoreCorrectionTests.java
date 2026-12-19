package com.tao.fenuasmash.match;

import static com.tao.fenuasmash.TestTokens.bearer;
import static com.tao.fenuasmash.TestTokens.club;
import static com.tao.fenuasmash.TestTokens.organizer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.tao.fenuasmash.TestcontainersConfiguration;
import com.tao.fenuasmash.account.UserRole;
import com.tao.fenuasmash.common.security.TokenClaims;
import com.tao.fenuasmash.registration.RegistrationTestSupport;

/** Corrections of finished matches (#148): history, bracket and pools. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ScoreCorrectionTests extends RegistrationTestSupport {

	private static final String WON_BY_A = "[{\"a\": 21, \"b\": 15}, {\"a\": 21, \"b\": 19}]";

	private static final String WON_BY_B = "[{\"a\": 21, \"b\": 15}, {\"a\": 19, \"b\": 21}, {\"a\": 28, \"b\": 30}]";

	private UUID authorId;

	@BeforeEach
	void createAuthor() {
		authorId = UUID.randomUUID();
		jdbc.update("INSERT INTO user_account (id, email, password_hash, role, created_at) "
				+ "VALUES (?, 'juge@example.com', 'x', 'ADMIN', now())", authorId);
	}

	@Test
	void keepsTheAuthorTheDateAndTheValuesBeforeAndAfter() throws Exception {
		Map<String, Object> match = finishedSemiFinal(knockout());

		correct(match, WON_BY_A, "NORMAL", null).andExpect(status().isOk())
			.andExpect(jsonPath("$.score.games[1].b").value(19))
			.andExpect(jsonPath("$.status").value("FINISHED"))
			.andExpect(jsonPath("$.endedAt").value(match.get("endedAt")));
		correct(reload(match), WON_BY_B, "NORMAL", null).andExpect(status().isOk())
			.andExpect(jsonPath("$.winner").value("B"));

		history(match).andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(2))
			.andExpect(jsonPath("$[0].author.id").value(authorId.toString()))
			.andExpect(jsonPath("$[0].author.email").value("juge@example.com"))
			.andExpect(jsonPath("$[0].correctedAt").isNotEmpty())
			.andExpect(jsonPath("$[0].reason").value("Erreur de saisie"))
			.andExpect(jsonPath("$[0].before.games").isEmpty())
			.andExpect(jsonPath("$[0].after.games[0].a").value(21))
			.andExpect(jsonPath("$[1].before.winner").value("A"))
			.andExpect(jsonPath("$[1].before.games.length()").value(2))
			.andExpect(jsonPath("$[1].after.winner").value("B"))
			.andExpect(jsonPath("$[1].after.games.length()").value(3));
	}

	@Test
	void sendsTheNewWinnerToTheNextRound() throws Exception {
		UUID event = knockout();
		Map<String, Object> semi = finishedSemiFinal(event);
		assertThat(match(event, 2, 1).get("sideA")).isEqualTo(semi.get("sideA"));

		correct(semi, WON_BY_B, "NORMAL", null).andExpect(status().isOk());

		assertThat(match(event, 2, 1).get("sideA")).isEqualTo(semi.get("sideB"));
	}

	@Test
	void theWinnerCannotChangeOnceTheNextMatchIsCalled() throws Exception {
		UUID event = knockout();
		Map<String, Object> semi = finishedSemiFinal(event);
		jdbc.update("UPDATE match SET status = 'CALLED', side_b_id = ?, court_id = ? WHERE id = ?", UUID.randomUUID(),
				insertCourt(2), id(match(event, 2, 1)));

		correct(semi, WON_BY_B, "NORMAL", null).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("NEXT_MATCH_STARTED"));
		history(semi).andExpect(jsonPath("$").isEmpty());

		// The points alone can
		correct(semi, WON_BY_A, "NORMAL", null).andExpect(status().isOk());
	}

	@Test
	void thePoolRankingFollows() throws Exception {
		jdbc.update("UPDATE tournament SET draw_format = 'SINGLE_POOL' WHERE id = ?", tournamentId);
		UUID event = published(teva, manu, man("Tama", 500));
		Map<String, Object> match = finish(matches(event).getFirst());

		correct(match, WON_BY_B, "NORMAL", null).andExpect(status().isOk());

		mvc.perform(get("/api/events/{id}/draw/standings", event).with(organizer(jwtService)))
			.andExpect(jsonPath("$[0].rows[0].registrationId").value(match.get("sideB")))
			.andExpect(jsonPath("$[0].rows[0].gamesWon").value(2))
			.andExpect(jsonPath("$[0].rows[0].pointsWon").value(66));
	}

	@Test
	void acceptsARetirementDuringAGame() throws Exception {
		Map<String, Object> match = finishedSemiFinal(knockout());

		correct(match, "[{\"a\": 21, \"b\": 15}, {\"a\": 4, \"b\": 7}]", "RETIRED", "B").andExpect(status().isOk())
			.andExpect(jsonPath("$.outcome").value("RETIRED"))
			.andExpect(jsonPath("$.winner").value("B"))
			.andExpect(jsonPath("$.score.winner").isEmpty());
	}

	@Test
	void refusesAnImpossibleOrUnchangedScore() throws Exception {
		Map<String, Object> match = finishedSemiFinal(knockout());

		refused(correct(match, "[{\"a\": 21, \"b\": 15}]", "NORMAL", null), "INVALID_SCORE");
		refused(correct(match, WON_BY_A, "NORMAL", "B"), "INVALID_SCORE");
		refused(correct(match, WON_BY_A, "RETIRED", "A"), "INVALID_SCORE");
		refused(correct(match, "[]", "RETIRED", null), "INVALID_SCORE");
		refused(correct(match, WON_BY_A, "WALKOVER", "A"), "INVALID_SCORE");
		refused(correct(match, "[]", "NORMAL", null), "INVALID_SCORE");
		correct(match, WON_BY_A, "NORMAL", null).andExpect(status().isOk());
		refused(correct(reload(match), WON_BY_A, "NORMAL", null), "SCORE_UNCHANGED");
	}

	@Test
	void refusesAnUnfinishedMatchOrAnOldVersion() throws Exception {
		UUID event = knockout();
		correct(match(event, 1, 1), WON_BY_A, "NORMAL", null).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("MATCH_NOT_FINISHED"));

		Map<String, Object> match = finishedSemiFinal(event);
		correct(match, WON_BY_A, "NORMAL", null).andExpect(status().isOk());
		correct(match, WON_BY_B, "NORMAL", null).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("STATE_VERSION_CONFLICT"));
	}

	@Test
	void aCorrectedMatchIsNotReopened() throws Exception {
		Map<String, Object> match = finishedSemiFinal(knockout());
		correct(match, WON_BY_A, "NORMAL", null).andExpect(status().isOk());

		changeStatus(reload(match), "\"status\": \"IN_PROGRESS\"").andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("SCORE_CORRECTED"));
	}

	@Test
	void onlyOrganizersAndTheAdminCorrectOrReadTheHistory() throws Exception {
		Map<String, Object> match = finishedSemiFinal(knockout());
		String path = "/api/matches/" + match.get("id") + "/score-corrections";

		mvc.perform(get(path)).andExpect(status().isUnauthorized());
		mvc.perform(get(path).with(club(jwtService))).andExpect(status().isForbidden());
		mvc.perform(post(path).with(club(jwtService)).contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().isForbidden());
	}

	// ------------------------------------------------------------ Helpers

	private static void refused(ResultActions result, String code) throws Exception {
		result.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(code));
	}

	private ResultActions correct(Map<String, Object> match, String games, String outcome, String winner)
			throws Exception {
		return mvc.perform(post("/api/matches/{id}/score-corrections", match.get("id"))
			.with(bearer(jwtService, new TokenClaims(authorId, UserRole.ADMIN, null)))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"stateVersion\": %s, \"games\": %s, \"outcome\": \"%s\", \"winner\": %s, \"reason\": \" Erreur de saisie \"}"
				.formatted(match.get("stateVersion"), games, outcome, (winner != null) ? '"' + winner + '"' : null)));
	}

	private ResultActions history(Map<String, Object> match) throws Exception {
		return mvc
			.perform(get("/api/matches/{id}/score-corrections", match.get("id")).with(organizer(jwtService)));
	}

	private UUID knockout() throws Exception {
		return published(teva, manu, man("Tama", 500), man("Toa", 100));
	}

	private UUID published(UUID... players) throws Exception {
		UUID event = createEvent("Simple Homme", "MS");
		for (UUID player : players) {
			registered(event, player, null);
		}
		mvc.perform(post("/api/events/{id}/draw", event).with(organizer(jwtService))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}")).andExpect(status().isCreated());
		mvc.perform(post("/api/events/{id}/draw/publish", event).with(organizer(jwtService)))
			.andExpect(status().isOk());
		return event;
	}

	private UUID man(String firstName, int points) {
		return insertPlayer(firstName, "Test", "MALE", LocalDate.of(1990, 1, 1), points);
	}

	private Map<String, Object> finishedSemiFinal(UUID event) throws Exception {
		return finish(match(event, 1, 1));
	}

	/** Won by side A, entered without points. */
	private Map<String, Object> finish(Map<String, Object> match) throws Exception {
		jdbc.update("UPDATE match SET status = 'IN_PROGRESS', court_id = ? WHERE id = ?", insertCourt(1), id(match));
		changeStatus(match, "\"status\": \"FINISHED\", \"winner\": \"A\", \"outcome\": \"NORMAL\"")
			.andExpect(status().isOk());
		return reload(match);
	}

	private ResultActions changeStatus(Map<String, Object> match, String members) throws Exception {
		return mvc.perform(post("/api/matches/{id}/status", match.get("id")).with(organizer(jwtService))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{" + members + ", \"stateVersion\": " + match.get("stateVersion") + "}"));
	}

	private Map<String, Object> reload(Map<String, Object> match) throws Exception {
		return JsonPath.read(mvc.perform(get("/api/matches/{id}", match.get("id")))
			.andReturn()
			.getResponse()
			.getContentAsString(), "$");
	}

	private List<Map<String, Object>> matches(UUID event) throws Exception {
		return JsonPath.read(mvc.perform(get("/api/events/{id}/matches", event))
			.andReturn()
			.getResponse()
			.getContentAsString(), "$");
	}

	private Map<String, Object> match(UUID event, int round, int position) throws Exception {
		return matches(event).stream()
			.filter((match) -> Integer.valueOf(round).equals(match.get("round"))
					&& Integer.valueOf(position).equals(match.get("bracketPosition")))
			.findFirst()
			.orElseThrow();
	}

	private static UUID id(Map<String, Object> match) {
		return UUID.fromString((String) match.get("id"));
	}

	private UUID insertCourt(int number) {
		UUID id = UUID.randomUUID();
		jdbc.update("INSERT INTO court (id, tournament_id, number, active) VALUES (?, ?, ?, TRUE)", id, tournamentId,
				number);
		return id;
	}

}
