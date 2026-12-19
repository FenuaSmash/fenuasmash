package com.tao.fenuasmash.team;

import java.util.List;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import com.tao.fenuasmash.tournament.Discipline;

/**
 * @param slots the disciplines of the matches of a tie, in playing order
 * @param maxMatchesPerPlayer null: no limit
 * @param lineupDeadlineMinutes how long before a tie its line-ups must be entered (default 30)
 */
record TeamRulesRequest(@NotNull @Min(1) @Max(30) Integer minPlayers, @NotNull @Min(1) @Max(30) Integer maxPlayers,
		@Min(0) @Max(30) Integer minWomen, @Min(0) @Max(30) Integer minMen,
		@NotNull @Size(min = 1, max = 20) List<@NotNull Discipline> slots, @Min(1) @Max(20) Integer maxMatchesPerPlayer,
		Boolean strengthOrder, @Min(0) @Max(10080) Integer lineupDeadlineMinutes) {

	static final int DEFAULT_LINEUP_DEADLINE_MINUTES = 30;

}
