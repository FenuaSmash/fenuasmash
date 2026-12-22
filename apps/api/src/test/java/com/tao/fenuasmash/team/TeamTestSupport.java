package com.tao.fenuasmash.team;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.jayway.jsonpath.JsonPath;
import com.tao.fenuasmash.DatabaseCleaner;
import com.tao.fenuasmash.TestTokens;
import com.tao.fenuasmash.account.UserRole;
import com.tao.fenuasmash.common.security.JwtService;
import com.tao.fenuasmash.common.security.TokenClaims;

/**
 * Builds a team tournament through the API: tournament (singles and mixed doubles may not be
 * played together), team rules, an event, players, team managers and their teams.
 */
class TeamTestSupport {

	static final String TIE_COMPOSITION = "[\"MS\", \"MS\", \"WS\", \"XD\"]";

	final MockMvc mvc;

	final JwtService jwtService;

	final JdbcTemplate jdbc;

	UUID tournamentId;

	UUID eventId;

	UUID clubId;

	TeamTestSupport(MockMvc mvc, JwtService jwtService, JdbcTemplate jdbc) {
		this.mvc = mvc;
		this.jwtService = jwtService;
		this.jdbc = jdbc;
	}

	TeamTestSupport setUp(String rules) throws Exception {
		DatabaseCleaner.clean(jdbc);
		UUID organizationId = UUID.randomUUID();
		jdbc.update("INSERT INTO organization (id, name, created_at) VALUES (?, ?, ?)", organizationId,
				"Ligue de Badminton de Polynésie", Timestamp.from(Instant.now()));
		tournamentId = create("/api/tournaments", """
				{"organizationId": "%s", "name": "Interclubs", "startsAt": "2026-12-20T18:00:00Z",
				 "endsAt": "2026-12-21T04:00:00Z", "minimumRestMinutes": 20, "courtCount": 4,
				 "competitionType": "TEAM", "drawFormat": "SINGLE_POOL", "playMode": "SETS",
				 "scoring": {"gamesToWin": 2, "pointsToWin": 21, "twoPointLead": true, "pointCap": 30},
				 "disciplines": ["MS", "WS", "MD", "WD", "XD"], "forbiddenCombinations": [["MS", "XD"]]}
				""".formatted(organizationId));
		eventId = create("/api/tournaments/" + tournamentId + "/events", """
				{"name": "Interclubs Seniors", "discipline": "XD", "categoryType": "OPEN"}
				""");
		clubId = create("/api/clubs", "{\"name\": \"AS Papeete\", \"city\": \"Papeete\"}");
		if (rules != null) {
			mvc.perform(put("/api/tournaments/" + tournamentId + "/team-rules").with(organizer())
				.contentType(MediaType.APPLICATION_JSON)
				.content(rules)).andExpect(status().isOk());
		}
		return this;
	}

	static String rules(String extra) {
		return """
				{"minPlayers": 2, "maxPlayers": 6, "minWomen": 1, "minMen": 1, "slots": %s%s}
				""".formatted(TIE_COMPOSITION, (extra.isEmpty() ? "" : ", " + extra));
	}

	UUID player(String firstName, String gender, int singlesPoints) throws Exception {
		return create("/api/players", """
				{"firstName": "%s", "lastName": "Tapu", "gender": "%s", "birthDate": "1995-05-05", "clubId": "%s",
				 "rankings": {"singles": {"points": %d}, "doubles": {"points": 0}, "mixed": {"points": 0}}}
				""".formatted(firstName, gender, clubId, singlesPoints));
	}

	UUID manager() {
		UUID id = UUID.randomUUID();
		jdbc.update("INSERT INTO user_account (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)", id,
				"manager-" + id + "@fenuasmash.local", "{noop}x", "TEAM_MANAGER", Timestamp.from(Instant.now()));
		return id;
	}

	UUID team(String name, UUID managerId, UUID... players) throws Exception {
		UUID team = create("/api/events/" + eventId + "/teams",
				"{\"name\": \"%s\", \"managerAccountId\": \"%s\"}".formatted(name, managerId));
		for (UUID player : players) {
			mvc.perform(post("/api/teams/" + team + "/members").with(organizer())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"playerId\": \"" + player + "\"}")).andExpect(status().isOk());
		}
		return team;
	}

	UUID tie(UUID teamA, UUID teamB, Instant startsAt) throws Exception {
		return create("/api/events/" + eventId + "/ties",
				"{\"teamAId\": \"%s\", \"teamBId\": \"%s\", \"startsAt\": \"%s\"}".formatted(teamA, teamB, startsAt));
	}

	RequestPostProcessor organizer() {
		return TestTokens.organizer(jwtService);
	}

	RequestPostProcessor as(UUID managerId) {
		return TestTokens.bearer(jwtService, new TokenClaims(managerId, UserRole.TEAM_MANAGER, null));
	}

	static String lineup(UUID ms1, UUID ms2, UUID ws, UUID xdMan, UUID xdWoman) {
		return """
				{"slots": [{"slot": 1, "playerIds": ["%s"]}, {"slot": 2, "playerIds": ["%s"]},
				 {"slot": 3, "playerIds": ["%s"]}, {"slot": 4, "playerIds": ["%s", "%s"]}]}
				""".formatted(ms1, ms2, ws, xdMan, xdWoman);
	}

	private UUID create(String url, String body) throws Exception {
		String response = mvc.perform(post(url)
			.with(organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
		return UUID.fromString(JsonPath.read(response, "$.id"));
	}

}
