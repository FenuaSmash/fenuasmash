package com.tao.fenuasmash.registration;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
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
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.tao.fenuasmash.DatabaseCleaner;
import com.tao.fenuasmash.TestTokens;
import com.tao.fenuasmash.TestcontainersConfiguration;
import com.tao.fenuasmash.common.security.JwtService;

/**
 * Online registrations: sent by anyone without an account, accepted or rejected by the
 * organizer.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RegistrationRequestTests {

	@Autowired
	private MockMvc mvc;

	@Autowired
	private JwtService jwtService;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private RegistrationRequestLimiter limiter;

	private UUID organizationId;

	private UUID tournamentId;

	private UUID singles;

	private UUID mixed;

	private UUID clubId;

	@BeforeEach
	void setUp() throws Exception {
		DatabaseCleaner.clean(jdbc);
		limiter.reset();
		organizationId = UUID.randomUUID();
		jdbc.update("INSERT INTO organization (id, name, created_at) VALUES (?, ?, ?)", organizationId,
				"Ligue de Badminton de Polynésie", Timestamp.from(Instant.now()));
		tournamentId = tournament("INDIVIDUAL");
		singles = create("/api/tournaments/" + tournamentId + "/events",
				"{\"name\": \"Simple Homme\", \"discipline\": \"MS\", \"categoryType\": \"OPEN\", \"maxEntries\": 2}");
		mixed = create("/api/tournaments/" + tournamentId + "/events",
				"{\"name\": \"Double Mixte\", \"discipline\": \"XD\", \"categoryType\": \"OPEN\"}");
		clubId = create("/api/clubs", "{\"name\": \"AS Papeete\", \"city\": \"Papeete\"}");
	}

	@Test
	void anyoneSendsTheFormAndTheOrganizerAcceptsIt() throws Exception {
		String id = id(submit(singles, form("Teva", "MALE", null)).andExpect(status().isCreated())
			.andExpect(jsonPath("$.status").value("PENDING"))
			.andExpect(jsonPath("$.kind").value("PLAYER")));

		mvc.perform(get("/api/tournaments/{id}/registration-requests", tournamentId).param("status", "PENDING")
			.with(organizer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].player.firstName").value("Teva"))
			.andExpect(jsonPath("$[0].player.existingPlayerId").value(nullValue()))
			.andExpect(jsonPath("$[0].email").value("teva@example.pf"));

		mvc.perform(post("/api/registration-requests/{id}/accept", id).with(organizer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("ACCEPTED"))
			.andExpect(jsonPath("$.registrationId").isNotEmpty());
		mvc.perform(get("/api/events/{id}/registrations", singles).with(organizer()))
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].status").value("CONFIRMED"))
			.andExpect(jsonPath("$[0].player.firstName").value("Teva"));
		mvc.perform(post("/api/registration-requests/{id}/accept", id).with(organizer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("REQUEST_ALREADY_REVIEWED"));
	}

	@Test
	void anExistingProfileIsUsedInsteadOfANewOne() throws Exception {
		UUID hinano = create("/api/players", """
				{"firstName": "Hinano", "lastName": "Tapu", "gender": "FEMALE", "birthDate": "1996-03-04",
				 "clubId": "%s"}
				""".formatted(clubId));
		String id = id(submit(mixed, form("Teva", "MALE", """
				{"firstName": "hinano", "lastName": "TAPU", "gender": "FEMALE", "birthDate": "1996-03-04",
				 "clubId": "%s"}""".formatted(clubId))).andExpect(status().isCreated())
			.andExpect(jsonPath("$.kind").value("PAIR")));

		mvc.perform(get("/api/registration-requests/{id}", id).with(organizer()))
			.andExpect(jsonPath("$.partner.existingPlayerId").value(hinano.toString()));
		mvc.perform(post("/api/registration-requests/{id}/accept", id).with(organizer()))
			.andExpect(status().isOk());

		mvc.perform(get("/api/events/{id}/registrations", mixed).with(organizer()))
			.andExpect(jsonPath("$[0].partner.id").value(hinano.toString()));
		mvc.perform(get("/api/players").with(organizer())).andExpect(jsonPath("$.totalItems").value(2));
	}

	@Test
	void theOrganizerPicksTheProfileOfANamesake() throws Exception {
		UUID teva = create("/api/players", """
				{"firstName": "Teva", "lastName": "Tapu", "gender": "MALE", "birthDate": "1990-01-01", "clubId": "%s"}
				""".formatted(clubId));
		String id = id(submit(singles, form("Teva", "MALE", null)));

		mvc.perform(post("/api/registration-requests/{id}/accept", id).with(organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"playerId\": \"" + teva + "\"}")).andExpect(status().isOk());

		mvc.perform(get("/api/events/{id}/registrations", singles).with(organizer()))
			.andExpect(jsonPath("$[0].player.id").value(teva.toString()));
	}

	@Test
	void whatCanBeCheckedIsCheckedAtOnce() throws Exception {
		submit(singles, form("Hinano", "FEMALE", null)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("PLAYER_NOT_ELIGIBLE"));
		submit(singles, form("Teva", "MALE", "{\"firstName\": \"Toa\", \"lastName\": \"Tapu\", \"gender\": \"MALE\","
				+ " \"birthDate\": \"1990-01-01\", \"clubId\": \"" + clubId + "\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("partner"));
		submit(mixed, form("Teva", "MALE", "{\"firstName\": \"Toa\", \"lastName\": \"Tapu\", \"gender\": \"MALE\","
				+ " \"birthDate\": \"1990-01-01\", \"clubId\": \"" + clubId + "\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("PARTNER_NOT_ELIGIBLE"));
	}

	@Test
	void aPlayerWaitsOnceForTheOrganizer() throws Exception {
		submit(singles, form("Teva", "MALE", null)).andExpect(status().isCreated());

		submit(singles, form("TÉVA", "MALE", null)).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("REQUEST_ALREADY_PENDING"));
	}

	@Test
	void theOrganizerRejectsWithAReason() throws Exception {
		String id = id(submit(singles, form("Teva", "MALE", null)));

		mvc.perform(post("/api/registration-requests/{id}/reject", id).with(organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\": \"Licence non valide\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("REJECTED"))
			.andExpect(jsonPath("$.rejectionReason").value("Licence non valide"));
		mvc.perform(get("/api/events/{id}/registrations", singles).with(organizer())).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void acceptingFollowsEveryRuleOfARegistration() throws Exception {
		for (String name : new String[] { "Hiro", "Moana" }) {
			mvc.perform(post("/api/registration-requests/{id}/accept", id(submit(singles, form(name, "MALE", null))))
				.with(organizer())).andExpect(status().isOk());
		}
		String third = id(submit(singles, form("Teva", "MALE", null)));

		mvc.perform(post("/api/registration-requests/{id}/accept", third).with(organizer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("EVENT_FULL"));
		mvc.perform(get("/api/registration-requests/{id}", third).with(organizer()))
			.andExpect(jsonPath("$.status").value("PENDING"));
		mvc.perform(get("/api/players").with(organizer())).andExpect(jsonPath("$.totalItems").value(2));
	}

	@Test
	void aTeamAsksToEnterATeamTournament() throws Exception {
		UUID teamTournament = tournament("TEAM");
		UUID event = create("/api/tournaments/" + teamTournament + "/events",
				"{\"name\": \"Interclubs\", \"discipline\": \"XD\", \"categoryType\": \"OPEN\"}");

		submit(event, form("Teva", "MALE", null)).andExpect(status().isBadRequest());
		String id = id(mvc.perform(post("/api/events/{id}/registration-requests", event)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\": \"capitaine@club.pf\", \"team\": {\"name\": \"Papeete 1\", \"clubId\": \"" + clubId
					+ "\"}}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.kind").value("TEAM"))
			.andExpect(jsonPath("$.player").value(nullValue())));

		mvc.perform(post("/api/registration-requests/{id}/accept", id).with(organizer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.teamId").isNotEmpty())
			.andExpect(jsonPath("$.teamClubId").value(clubId.toString()));
		mvc.perform(get("/api/events/{id}/teams", event))
			.andExpect(jsonPath("$[0].name").value("Papeete 1"))
			.andExpect(jsonPath("$[0].clubName").value("AS Papeete"));
	}

	@Test
	void onlyOrganizersReadTheRequests() throws Exception {
		mvc.perform(get("/api/tournaments/{id}/registration-requests", tournamentId)).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/tournaments/{id}/registration-requests", tournamentId).with(TestTokens.club(jwtService)))
			.andExpect(status().isForbidden());
	}

	@Test
	void aConnectionSendsAtMostTwentyFormsAnHour() throws Exception {
		for (int i = 0; i < RegistrationRequestLimiter.MAX_REQUESTS_PER_IP; i++) {
			submit(UUID.randomUUID(), form("Teva", "MALE", null)).andExpect(status().isNotFound());
		}
		submit(singles, form("Teva", "MALE", null)).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.code").value("TOO_MANY_REGISTRATION_REQUESTS"));
	}

	private ResultActions submit(UUID event, String form) throws Exception {
		return mvc.perform(post("/api/events/{id}/registration-requests", event).contentType(MediaType.APPLICATION_JSON)
			.content(form));
	}

	private String form(String firstName, String gender, String partner) {
		return """
				{"email": "Teva@example.pf", "phone": "87 00 00 00",
				 "player": {"firstName": "%s", "lastName": "Tapu", "gender": "%s", "birthDate": "1995-05-05",
				 "clubId": "%s"}%s}
				""".formatted(firstName, gender, clubId, (partner != null) ? ", \"partner\": " + partner : "");
	}

	private UUID tournament(String type) throws Exception {
		return create("/api/tournaments", """
				{"organizationId": "%s", "name": "Open %s", "startsAt": "2026-12-20T18:00:00Z",
				 "endsAt": "2026-12-21T04:00:00Z", "minimumRestMinutes": 20, "courtCount": 4,
				 "competitionType": "%s", "drawFormat": "SINGLE_POOL", "playMode": "SETS",
				 "scoring": {"gamesToWin": 2, "pointsToWin": 21, "twoPointLead": true, "pointCap": 30},
				 "disciplines": ["MS", "WS", "XD"]}
				""".formatted(organizationId, type, type));
	}

	private UUID create(String url, String body) throws Exception {
		return UUID.fromString(id(mvc.perform(post(url).with(organizer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isCreated())));
	}

	private static String id(ResultActions result) throws Exception {
		return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
	}

	private org.springframework.test.web.servlet.request.RequestPostProcessor organizer() {
		return TestTokens.organizer(jwtService);
	}

}
