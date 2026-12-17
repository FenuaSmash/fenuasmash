package com.tao.fenuasmash.match;

import java.time.Instant;
import java.util.UUID;

/** The `ScoreCorrection` schema. */
public record ScoreCorrectionResponse(UUID id, UUID matchId, Author author, Instant correctedAt, String reason,
		MatchResult before, MatchResult after) {

	public record Author(UUID id, String email) {
	}

	static ScoreCorrectionResponse from(ScoreCorrection correction, String authorEmail) {
		return new ScoreCorrectionResponse(correction.getId(), correction.getMatchId(),
				new Author(correction.getAuthorId(), authorEmail), correction.getCorrectedAt(), correction.getReason(),
				correction.getBefore(), correction.getAfter());
	}

}
