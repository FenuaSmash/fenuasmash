package com.tao.fenuasmash.registration;

/** Who asks to enter an event. */
public enum RequestKind {

	/** A player alone: singles, or doubles looking for a partner. */
	PLAYER,

	/** A doubles pair. */
	PAIR,

	/** A team, in a team tournament. */
	TEAM

}
