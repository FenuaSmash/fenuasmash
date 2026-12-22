package com.tao.fenuasmash.team;

import java.util.List;

import com.tao.fenuasmash.match.MatchResponse;
import com.tao.fenuasmash.tournament.Discipline;

/**
 * A match of a tie, with the names of the players of each team.
 *
 * @param slot the match of the tie composition, from 1
 * @param label the discipline and its number: "MS1"
 */
public record TieMatchResponse(int slot, Discipline discipline, String label, MatchResponse match,
		List<LineupResponse.LineupPlayer> playersA, List<LineupResponse.LineupPlayer> playersB) {
}
