package com.tao.fenuasmash.match;

import java.util.List;

/** The score and the result of a finished match (`MatchResult` in the contract). */
public record MatchResult(List<GameScore> games, MatchSide winner, MatchOutcome outcome) {

	static MatchResult of(Match match) {
		return new MatchResult(match.getScore().games(), match.getWinner(), match.getOutcome());
	}

}
