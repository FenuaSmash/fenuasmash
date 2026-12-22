package com.tao.fenuasmash.tournament;

import java.time.Instant;
import java.time.ZoneId;

/**
 * When the public pages show the draws and the schedule: as soon as the organizer publishes
 * them, or only from the first day of the tournament.
 */
public enum PublicVisibility {

	ON_PUBLISH, AT_START;

	private static final ZoneId TAHITI = ZoneId.of("Pacific/Tahiti");

	/** Whether what the organizer has published is shown at {@code now}. */
	public boolean shows(Instant tournamentStart, Instant now) {
		return this == ON_PUBLISH || !now.atZone(TAHITI).toLocalDate()
			.isBefore(tournamentStart.atZone(TAHITI).toLocalDate());
	}

}
