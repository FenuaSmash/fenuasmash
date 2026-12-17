package com.tao.fenuasmash.match;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * @param stateVersion the version of the match as read by the client
 * @param winner required for {@code RETIRED}; follows from the games otherwise
 */
public record CorrectScoreRequest(
		@NotNull @Min(0) Integer stateVersion,
		@NotNull @Size(max = 9) List<@NotNull @Valid Game> games,
		@NotNull MatchOutcome outcome,
		MatchSide winner,
		@Size(max = 500) String reason) {

	public record Game(@NotNull @Min(0) Integer a, @NotNull @Min(0) Integer b) {
	}

}
