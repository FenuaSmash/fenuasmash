package com.tao.fenuasmash.registration;

/** Where an online registration stands. */
public enum RequestStatus {

	/** Waiting for the organizer. */
	PENDING,

	/** Accepted: the registration (or the team) exists. */
	ACCEPTED,

	/** Refused by the organizer, with a reason. */
	REJECTED

}
