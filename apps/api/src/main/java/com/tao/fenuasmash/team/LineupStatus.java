package com.tao.fenuasmash.team;

/**
 * Where the line-up of a team for a tie stands.
 */
public enum LineupStatus {

	/** Entered by the team manager (or the organizer), waiting for the organizer. */
	SUBMITTED,

	/** Accepted by the organizer: the team manager can no longer change it. */
	VALIDATED,

	/** Refused by the organizer, with a reason: the team manager enters it again. */
	REJECTED

}
