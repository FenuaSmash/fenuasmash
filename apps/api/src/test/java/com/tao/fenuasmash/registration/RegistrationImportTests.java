package com.tao.fenuasmash.registration;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static com.tao.fenuasmash.TestTokens.organizer;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import com.tao.fenuasmash.TestcontainersConfiguration;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RegistrationImportTests extends RegistrationTestSupport {

	@Test
	void aDryRunReportsWithoutWriting() throws Exception {
		UUID singles = createEvent("Simple Homme", "MS");

		importRows(true, """
				[{"rowNumber": 2, "firstName": "Teva", "lastName": "Tau", "birthDate": "1995-03-01",
				  "gender": "MALE", "clubName": "AS Pirae", "clubCity": null, "email": null, "phone": null,
				  "registeredAt": null, "entries": [{"eventId": "%s", "partner": {"kind": "NONE"}}]}]"""
			.formatted(singles)).andExpect(status().isOk())
			.andExpect(jsonPath("$.dryRun").value(true))
			.andExpect(jsonPath("$.summary.playersMatched").value(1))
			.andExpect(jsonPath("$.summary.confirmed").value(1))
			.andExpect(jsonPath("$.rows[0].playerMatch.result").value("EXACT"))
			.andExpect(jsonPath("$.rows[0].playerMatch.selectedPlayerId").value(teva.toString()))
			.andExpect(jsonPath("$.rows[0].imported").value(false));

		registrationsOf(singles).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void importsKnownAndNewPlayersAsPairs() throws Exception {
		UUID mixed = createEvent("Double Mixte", "XD");

		importRows(false, """
				[{"rowNumber": 2, "firstName": "Teva", "lastName": "Tau", "birthDate": "1995-03-01",
				  "gender": "MALE", "clubName": "AS Pirae", "registeredAt": "2026-10-01T08:00:00Z",
				  "entries": [{"eventId": "%1$s", "partner": {"kind": "NAMED", "name": "Vaite Roa"}}]},
				 {"rowNumber": 3, "firstName": "Vaite", "lastName": "Roa", "birthDate": "2000-02-02",
				  "gender": "FEMALE", "clubName": "Taravao BC", "clubCity": "Taravao",
				  "entries": [{"eventId": "%1$s", "partner": {"kind": "NAMED", "name": "Tau Teva"}}]}]"""
			.formatted(mixed)).andExpect(status().isOk())
			.andExpect(jsonPath("$.summary.playersToCreate").value(1))
			.andExpect(jsonPath("$.summary.confirmed").value(1))
			.andExpect(jsonPath("$.rows[1].imported").value(true));

		registrationsOf(mixed).andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].status").value("CONFIRMED"))
			.andExpect(jsonPath("$[0].player.id").value(teva.toString()))
			.andExpect(jsonPath("$[0].partner.lastName").value("Roa"))
			.andExpect(jsonPath("$[0].partner.clubName").value("Taravao BC"))
			.andExpect(jsonPath("$[0].registeredAt").value("2026-10-01T08:00:00Z"));
	}

	@Test
	void reportsTheRowsItCannotImport() throws Exception {
		UUID singles = createEvent("Simple Homme", "MS");

		importRows(false, """
				[{"rowNumber": 2, "firstName": "Hina", "lastName": "Tau", "birthDate": "1998-07-01",
				  "gender": "FEMALE", "clubName": "AS Pirae",
				  "entries": [{"eventId": "%s", "partner": {"kind": "NONE"}}]},
				 {"rowNumber": 3, "firstName": "Rua", "lastName": "Mai", "birthDate": "2001-01-01",
				  "gender": "MALE", "clubName": "Club Inconnu",
				  "entries": [{"eventId": "%s", "partner": {"kind": "NONE"}}]}]"""
			.formatted(singles, singles)).andExpect(status().isOk())
			.andExpect(jsonPath("$.summary.rowsWithIssues").value(2))
			.andExpect(jsonPath("$.rows[0].entries[0].status").isEmpty())
			.andExpect(jsonPath("$.rows[0].entries[0].issues[0].code").value("PLAYER_NOT_ELIGIBLE"))
			.andExpect(jsonPath("$.rows[1].issues[0].code").value("CLUB_CITY_REQUIRED"))
			.andExpect(jsonPath("$.rows[1].imported").value(false));

		registrationsOf(singles).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void refusesNoRowsAndAnUnknownTournament() throws Exception {
		importRows(false, "[]").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		mvc.perform(post("/api/tournaments/{id}/registrations/import", UUID.randomUUID()).with(organizer(jwtService))
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"rows": [{"rowNumber": 2, "firstName": "A", "lastName": "B", "birthDate": "2000-01-01",
					  "gender": "MALE", "clubName": "C", "entries": []}]}""")).andExpect(status().isNotFound());
	}

	private ResultActions importRows(boolean dryRun, String rows) throws Exception {
		return mvc.perform(post("/api/tournaments/{id}/registrations/import", tournamentId).param("dryRun",
				String.valueOf(dryRun))
			.with(organizer(jwtService))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rows\": " + rows + "}"));
	}

	private ResultActions registrationsOf(UUID eventId) throws Exception {
		return mvc.perform(get("/api/events/{id}/registrations", eventId).with(organizer(jwtService)));
	}

}
