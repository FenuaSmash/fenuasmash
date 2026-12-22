package com.tao.fenuasmash.team;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.tao.fenuasmash.TestcontainersConfiguration;
import com.tao.fenuasmash.common.security.JwtService;

/**
 * The players of the validated line-ups placed in the matches of their tie.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class TieMatchesTests {

	private static final Instant IN_TWO_DAYS = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);

	@Autowired
	private MockMvc mvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private JdbcTemplate jdbc;

	private TeamTestSupport support;

	private UUID managerA;

	private UUID managerB;

	private List<UUID> a;

	private List<UUID> b;

	private UUID teamA;

	private UUID teamB;

	private UUID tie;

	@BeforeEach
	void setUp() throws Exception {
		support = new TeamTestSupport(mvc, jwtService, jdbc).setUp(TeamTestSupport.rules(""));
		managerA = support.manager();
		managerB = support.manager();
		a = List.of(support.player("Teva", "MALE", 0), support.player("Hiro", "MALE", 0),
				support.player("Moana", "MALE", 0), support.player("Hinano", "FEMALE", 0),
				support.player("Tiare", "FEMALE", 0));
		b = List.of(support.player("Toa", "MALE", 0), support.player("Rahiti", "MALE", 0),
				support.player("Nohea", "MALE", 0), support.player("Vaea", "FEMALE", 0),
				support.player("Maeva", "FEMALE", 0));
		teamA = support.team("Papeete 1", managerA, a.toArray(UUID[]::new));
		teamB = support.team("Faa'a 1", managerB, b.toArray(UUID[]::new));
		tie = support.tie(teamA, teamB, IN_TWO_DAYS);
	}

	@Test
	void noMatchUntilBothLineUpsAreValidated() throws Exception {
		enter(teamA, managerA, a);
		validate(teamA);

		mvc.perform(get("/api/ties/{id}", tie)).andExpect(jsonPath("$.matchCount").value(0));
		mvc.perform(get("/api/ties/{id}/matches", tie).with(support.organizer())).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void theSelectedPlayersArePlacedInTheMatchesOfTheTie() throws Exception {
		enterAndValidateBoth();

		mvc.perform(get("/api/ties/{id}", tie))
			.andExpect(jsonPath("$.matchCount").value(4))
			.andExpect(jsonPath("$.pointsA").value(0));
		mvc.perform(get("/api/ties/{id}/matches", tie).with(support.organizer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(4)))
			.andExpect(jsonPath("$[*].label", contains("MS1", "MS2", "WS1", "XD1")))
			.andExpect(jsonPath("$[0].match.sideA").value(teamA.toString()))
			.andExpect(jsonPath("$[0].match.sideB").value(teamB.toString()))
			.andExpect(jsonPath("$[0].match.tieId").value(tie.toString()))
			.andExpect(jsonPath("$[0].match.status").value("SCHEDULED"))
			.andExpect(jsonPath("$[0].playersA[0].firstName").value("Teva"))
			.andExpect(jsonPath("$[0].playersB[0].firstName").value("Toa"))
			.andExpect(jsonPath("$[2].playersA[0].firstName").value("Hinano"))
			.andExpect(jsonPath("$[3].match.playersA", contains(a.get(2).toString(), a.get(4).toString())))
			.andExpect(jsonPath("$[3].playersB[1].firstName").value("Maeva"));
		mvc.perform(get("/api/tournaments/{id}/matches", support.tournamentId))
			.andExpect(jsonPath("$", hasSize(4)))
			.andExpect(jsonPath("$[*].number", containsInAnyOrder(1, 2, 3, 4)));
	}

	@Test
	void playerNamesAreNotPublic() throws Exception {
		mvc.perform(get("/api/ties/{id}/matches", tie)).andExpect(status().isUnauthorized());
	}

	@Test
	void theUmpireTabletReadsWhoPlays() throws Exception {
		enterAndValidateBoth();
		UUID court = court(1);
		String code = JsonPath.read(mvc.perform(post("/api/courts/{id}/pairing-code", court).with(support.organizer()))
			.andReturn()
			.getResponse()
			.getContentAsString(), "$.code");
		String token = JsonPath.read(mvc.perform(post("/api/tablets/pair").contentType(MediaType.APPLICATION_JSON)
			.content("{\"code\": \"" + code + "\"}")).andReturn().getResponse().getContentAsString(), "$.accessToken");

		mvc.perform(get("/api/ties/{id}/matches", tie).header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].playersA[0].lastName").value("Tapu"));
	}

	@Test
	void severalMatchesOfATiePlayAtOnceWithoutSharingAPlayer() throws Exception {
		// Hinano plays women's singles and mixed doubles
		enter(teamA, managerA, List.of(a.get(0), a.get(1), a.get(2), a.get(3), a.get(3)));
		validate(teamA);
		enter(teamB, managerB, b);
		validate(teamB);
		List<String> matches = matchIds();

		call(matches.get(0), court(1)).andExpect(status().isOk());
		call(matches.get(1), court(2)).andExpect(status().isOk());
		call(matches.get(2), court(3)).andExpect(status().isOk());
		call(matches.get(3), court(4)).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("SIDE_ON_ANOTHER_COURT"));
		mvc.perform(get("/api/tournaments/{id}/match-queue", support.tournamentId))
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].available").value(false));
	}

	@Test
	void theTieResultCountsTheMatchesWon() throws Exception {
		enterAndValidateBoth();
		String match = matchIds().get(0);
		call(match, court(1)).andExpect(status().isOk());
		for (String next : List.of("WARMUP", "IN_PROGRESS")) {
			changeStatus(match, "{\"status\": \"" + next + "\", \"stateVersion\": " + version(match) + "}");
		}
		changeStatus(match, "{\"status\": \"FINISHED\", \"stateVersion\": " + version(match)
				+ ", \"winner\": \"B\", \"outcome\": \"NORMAL\"}");

		mvc.perform(get("/api/ties/{id}", tie)).andExpect(jsonPath("$.pointsA").value(0))
			.andExpect(jsonPath("$.pointsB").value(1));
		mvc.perform(delete("/api/ties/{id}", tie).with(support.organizer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("TIE_STARTED"));
	}

	@Test
	void aLineUpFixedByTheOrganizerMovesThePlayersOfTheMatchesNotStarted() throws Exception {
		enterAndValidateBoth();
		List<String> matches = matchIds();
		call(matches.get(0), court(1)).andExpect(status().isOk());

		// Singles 2: Hiro gives his place to Moana
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(a.get(0), a.get(2), a.get(3), a.get(1), a.get(4))))
			.andExpect(status().isOk());
		validate(teamA);

		mvc.perform(get("/api/ties/{id}/matches", tie).with(support.organizer()))
			.andExpect(jsonPath("$[1].playersA[0].firstName").value("Moana"))
			.andExpect(jsonPath("$[3].playersA[0].firstName").value("Hiro"));

		// Singles 1 has started: its player cannot change
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(a.get(1), a.get(2), a.get(3), a.get(0), a.get(4))))
			.andExpect(status().isOk());
		mvc.perform(post("/api/ties/{id}/lineups/{team}/validate", tie, teamA).with(support.organizer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("MATCH_ALREADY_STARTED"));
		mvc.perform(get("/api/ties/{id}/matches", tie).with(support.organizer()))
			.andExpect(jsonPath("$[0].playersA[0].firstName").value("Teva"))
			.andExpect(jsonPath("$[0].match.tieSlot").value(1))
			.andExpect(jsonPath("$[0].match.round").value(nullValue()));
	}

	private void enterAndValidateBoth() throws Exception {
		enter(teamA, managerA, a);
		validate(teamA);
		enter(teamB, managerB, b);
		validate(teamB);
	}

	/** Singles 1 and 2, women's singles, then mixed doubles, from the five players. */
	private void enter(UUID team, UUID manager, List<UUID> players) throws Exception {
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, team).with(support.as(manager))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(players.get(0), players.get(1), players.get(3), players.get(2),
					players.get(4))))
			.andExpect(status().isOk());
	}

	private void validate(UUID team) throws Exception {
		mvc.perform(post("/api/ties/{id}/lineups/{team}/validate", tie, team).with(support.organizer()))
			.andExpect(status().isOk());
	}

	private List<String> matchIds() throws Exception {
		String body = mvc.perform(get("/api/ties/{id}/matches", tie).with(support.organizer()))
			.andReturn()
			.getResponse()
			.getContentAsString();
		List<String> ids = JsonPath.read(body, "$[*].match.id");
		for (String id : ids) {
			changeStatus(id, "{\"status\": \"READY\", \"stateVersion\": " + version(id) + "}");
		}
		return ids;
	}

	private ResultActions call(String match, UUID court) throws Exception {
		return mvc.perform(post("/api/matches/{id}/court", match).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"courtId\": \"" + court + "\", \"stateVersion\": " + version(match) + "}"));
	}

	private void changeStatus(String match, String body) throws Exception {
		mvc.perform(post("/api/matches/{id}/status", match).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isOk());
	}

	private int version(String match) throws Exception {
		return JsonPath.read(mvc.perform(get("/api/matches/{id}", match)).andReturn().getResponse().getContentAsString(),
				"$.stateVersion");
	}

	private UUID court(int number) {
		return jdbc.queryForObject("SELECT id FROM court WHERE tournament_id = ? AND number = ?", UUID.class,
				support.tournamentId, number);
	}

}
