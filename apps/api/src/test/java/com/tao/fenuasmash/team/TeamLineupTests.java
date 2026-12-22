package com.tao.fenuasmash.team;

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
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import com.tao.fenuasmash.TestTokens;
import com.tao.fenuasmash.TestcontainersConfiguration;
import com.tao.fenuasmash.common.security.JwtService;

/**
 * Team managers, teams, ties and line-ups: entered before the deadline, with eligible players
 * only, then validated by the organizer.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class TeamLineupTests {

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

	private UUID teva;

	private UUID hiro;

	private UUID moana;

	private UUID hinano;

	private UUID tiare;

	private UUID teamA;

	private UUID teamB;

	private UUID tie;

	@BeforeEach
	void setUp() throws Exception {
		support = new TeamTestSupport(mvc, jwtService, jdbc).setUp(TeamTestSupport.rules("\"maxMatchesPerPlayer\": 2"));
		managerA = support.manager();
		managerB = support.manager();
		teva = support.player("Teva", "MALE", 900);
		hiro = support.player("Hiro", "MALE", 800);
		moana = support.player("Moana", "MALE", 700);
		hinano = support.player("Hinano", "FEMALE", 600);
		tiare = support.player("Tiare", "FEMALE", 500);
		teamA = support.team("Papeete 1", managerA, teva, hiro, moana, hinano, tiare);
		teamB = support.team("Faa'a 1", managerB, support.player("Toa", "MALE", 0), support.player("Vaea", "FEMALE", 0));
		tie = support.tie(teamA, teamB, IN_TWO_DAYS);
	}

	@Test
	void teamRulesNeedATeamCompetition() throws Exception {
		mvc.perform(get("/api/tournaments/{id}/team-rules", support.tournamentId))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.slots[1].label").value("MS2"))
			.andExpect(jsonPath("$.slots[3].discipline").value("XD"))
			.andExpect(jsonPath("$.lineupDeadlineMinutes").value(30));

		jdbc.update("UPDATE tournament SET competition_type = 'INDIVIDUAL' WHERE id = ?", support.tournamentId);
		mvc.perform(put("/api/tournaments/{id}/team-rules", support.tournamentId).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.rules(""))).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("NOT_A_TEAM_COMPETITION"));
	}

	@Test
	void teamRulesOnlyUseTheDisciplinesOfTheTournament() throws Exception {
		mvc.perform(put("/api/tournaments/{id}/team-rules", support.tournamentId).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"minPlayers\": 2, \"maxPlayers\": 6, \"slots\": [\"OD\"]}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("slots"));
	}

	@Test
	void theManagerAddsPlayersToItsTeamOnly() throws Exception {
		UUID newcomer = support.player("Rahiti", "MALE", 0);

		mvc.perform(post("/api/teams/{id}/members", teamB).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"playerId\": \"" + newcomer + "\"}"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("NOT_TEAM_MANAGER"));
		mvc.perform(post("/api/teams/{id}/members", teamB).with(support.as(managerB))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"playerId\": \"" + newcomer + "\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.playerCount").value(3))
			.andExpect(jsonPath("$.players", hasSize(3)));
		mvc.perform(get("/api/teams/mine").with(support.as(managerB)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].name").value("Faa'a 1"));
	}

	@Test
	void aPlayerPlaysForOneTeamOfTheTournament() throws Exception {
		mvc.perform(post("/api/teams/{id}/members", teamB).with(support.as(managerB))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"playerId\": \"" + teva + "\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("PLAYER_IN_ANOTHER_TEAM"));
	}

	@Test
	void aTeamCannotExceedItsMaximumSize() throws Exception {
		mvc.perform(post("/api/teams/{id}/members", teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"playerId\": \"" + support.player("Rahiti", "MALE", 0) + "\"}")).andExpect(status().isOk());

		mvc.perform(post("/api/teams/{id}/members", teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"playerId\": \"" + support.player("Nohea", "MALE", 0) + "\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("TEAM_FULL"));
	}

	@Test
	void playersAreHiddenFromTheOtherTeamsAndThePublic() throws Exception {
		mvc.perform(get("/api/teams/{id}", teamA))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.playerCount").value(5))
			.andExpect(jsonPath("$.players").value(nullValue()));
		mvc.perform(get("/api/teams/{id}", teamA).with(support.as(managerB)))
			.andExpect(jsonPath("$.players").value(nullValue()));
		mvc.perform(get("/api/events/{id}/teams", support.eventId).with(TestTokens.club(jwtService)))
			.andExpect(jsonPath("$", hasSize(2)))
			.andExpect(jsonPath("$[1].players", hasSize(5)));
	}

	@Test
	void theManagerEntersALineUpThatTheOrganizerValidates() throws Exception {
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("SUBMITTED"))
			.andExpect(jsonPath("$.slots[0].label").value("MS1"))
			.andExpect(jsonPath("$.slots[0].players[0].firstName").value("Teva"))
			.andExpect(jsonPath("$.slots[3].players", hasSize(2)));
		mvc.perform(get("/api/ties/{id}", tie))
			.andExpect(jsonPath("$.lineupA").value("SUBMITTED"))
			.andExpect(jsonPath("$.lineupB").value(nullValue()))
			.andExpect(jsonPath("$.lineupDeadline").value(IN_TWO_DAYS.minus(30, ChronoUnit.MINUTES).toString()));

		mvc.perform(post("/api/ties/{id}/lineups/{team}/validate", tie, teamA).with(support.organizer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("VALIDATED"));

		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(hiro, teva, hinano, moana, tiare)))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LINEUP_ALREADY_VALIDATED"));
		mvc.perform(delete("/api/teams/{id}/members/{player}", teamA, teva).with(support.as(managerA)))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("PLAYER_IN_VALIDATED_LINEUP"));
	}

	@Test
	void theOrganizerRejectsALineUpWithAReason() throws Exception {
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare))).andExpect(status().isOk());

		mvc.perform(post("/api/ties/{id}/lineups/{team}/reject", tie, teamA).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\": \"Teva est blessé\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("REJECTED"))
			.andExpect(jsonPath("$.rejectionReason").value("Teva est blessé"));

		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(hiro, moana, hinano, teva, tiare)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("SUBMITTED"))
			.andExpect(jsonPath("$.rejectionReason").value(nullValue()));
	}

	@Test
	void theLineUpOfTheOpponentIsHiddenUntilTheDeadline() throws Exception {
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare))).andExpect(status().isOk());

		mvc.perform(get("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerB)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("LINEUP_HIDDEN"));

		jdbc.update("UPDATE tie SET starts_at = ? WHERE id = ?",
				java.sql.Timestamp.from(Instant.now().plus(10, ChronoUnit.MINUTES)), tie);
		mvc.perform(get("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerB)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.slots[0].players[0].firstName").value("Teva"));
	}

	@Test
	void entryIsBlockedAfterTheDeadlineExceptForTheOrganizer() throws Exception {
		UUID soon = support.tie(teamA, teamB, Instant.now().plus(10, ChronoUnit.MINUTES));

		mvc.perform(put("/api/ties/{id}/lineups/{team}", soon, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare)))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LINEUP_DEADLINE_PASSED"));
		mvc.perform(put("/api/ties/{id}/lineups/{team}", soon, teamA).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare)))
			.andExpect(status().isOk());
	}

	@Test
	void aLineUpWithIneligiblePlayersIsRejectedWithEveryIssue() throws Exception {
		UUID stranger = support.player("Kevin", "MALE", 0);

		// Hinano in men's singles, a stranger in singles 2, Teva in singles and mixed doubles
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(hinano, stranger, tiare, teva, tiare)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("INVALID_LINEUP"))
			.andExpect(jsonPath("$.issues[*].code", containsInAnyOrder("WRONG_GENDER", "PLAYER_NOT_IN_TEAM")));

		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, tiare, teva, tiare)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.issues[*].code", containsInAnyOrder("FORBIDDEN_COMBINATION")))
			.andExpect(jsonPath("$.issues[0].playerId").value(teva.toString()));
	}

	@Test
	void everyMatchOfTheTieNeedsItsPlayers() throws Exception {
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"slots\": [{\"slot\": 1, \"playerIds\": [\"" + teva + "\"]}, {\"slot\": 9, \"playerIds\": [\""
					+ hiro + "\"]}]}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.issues[*].code", containsInAnyOrder("UNKNOWN_SLOT", "WRONG_PLAYER_COUNT",
					"WRONG_PLAYER_COUNT", "WRONG_PLAYER_COUNT")));
	}

	@Test
	void aTeamBelowItsConditionsCannotEnterALineUp() throws Exception {
		UUID lonely = support.team("Pirae 1", managerA, support.player("Ariiki", "MALE", 0));
		UUID other = support.tie(lonely, teamB, IN_TWO_DAYS);

		mvc.perform(get("/api/teams/{id}", lonely))
			.andExpect(jsonPath("$.issues[*].code", containsInAnyOrder("TEAM_SIZE", "NOT_ENOUGH_WOMEN")));
		mvc.perform(put("/api/ties/{id}/lineups/{team}", other, lonely).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.issues[0].code").value("TEAM_SIZE"));
	}

	@Test
	void teamRulesAreLockedOnceALineUpIsEntered() throws Exception {
		mvc.perform(put("/api/ties/{id}/lineups/{team}", tie, teamA).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.lineup(teva, hiro, hinano, moana, tiare))).andExpect(status().isOk());

		mvc.perform(put("/api/tournaments/{id}/team-rules", support.tournamentId).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(TeamTestSupport.rules(""))).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("TEAM_RULES_LOCKED"));
	}

	@Test
	void onlyTeamManagerAccountsCanManageATeam() throws Exception {
		mvc.perform(post("/api/events/{id}/teams", support.eventId).with(support.organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"name\": \"Moorea 1\", \"managerAccountId\": \"" + UUID.randomUUID() + "\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("INVALID_TEAM_MANAGER"));
		mvc.perform(post("/api/events/{id}/teams", support.eventId).with(support.as(managerA))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"name\": \"Moorea 1\"}")).andExpect(status().isForbidden());
	}

	@Test
	void anOrganizerCreatesTeamManagerAccounts() throws Exception {
		mvc.perform(post("/api/accounts").with(TestTokens.admin(jwtService))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\": \"capitaine@club.pf\", \"password\": \"un-mot-de-passe\", \"role\": \"TEAM_MANAGER\"}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.role").value("TEAM_MANAGER"));
	}

}
