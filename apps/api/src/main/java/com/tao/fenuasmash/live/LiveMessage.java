package com.tao.fenuasmash.live;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.tao.fenuasmash.match.MatchResponse;

/**
 * A message sent to live clients (`LiveMessage` in the contract).
 *
 * @param matches every match for a snapshot, the changed ones for an update, null for a heartbeat
 */
record LiveMessage(Type type, @JsonInclude(JsonInclude.Include.NON_NULL) List<MatchResponse> matches) {

	enum Type {

		SNAPSHOT, MATCHES_UPDATED, HEARTBEAT

	}

}
