package com.tao.fenuasmash.draw;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.tao.fenuasmash.match.MatchResponse;
import com.tao.fenuasmash.player.PlayerSummary;

/** The `EventResults` schema: public, so players are only a name and a club. */
record EventResultsResponse(UUID eventId, Instant publishedAt, List<Entry> entries, List<PoolStandingResponse> pools,
		Bracket bracket, List<MatchResponse> matches) {

	record Entry(UUID registrationId, Integer seed, List<Player> players) {
	}

	record Player(String firstName, String lastName, String clubName) {

		static Player from(PlayerSummary player) {
			return new Player(player.firstName(), player.lastName(), player.clubName());
		}

	}

	record Bracket(int size, List<Slot> slots) {
	}

	record Slot(int position, UUID registrationId, DrawResponse.Qualifier qualifier, boolean bye) {
	}

}
