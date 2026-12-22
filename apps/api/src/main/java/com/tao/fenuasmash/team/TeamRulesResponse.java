package com.tao.fenuasmash.team;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.tao.fenuasmash.tournament.Discipline;

/**
 * @param slots the matches of a tie, in playing order, numbered from 1
 */
public record TeamRulesResponse(UUID tournamentId, int minPlayers, int maxPlayers, int minWomen, int minMen,
		List<Slot> slots, Integer maxMatchesPerPlayer, boolean strengthOrder, int lineupDeadlineMinutes) {

	/**
	 * @param label the discipline and its number among the slots of that discipline: "MS1", "MS2"
	 */
	public record Slot(int slot, Discipline discipline, String label) {
	}

	static TeamRulesResponse from(TeamRules rules) {
		return new TeamRulesResponse(rules.getTournamentId(), rules.getMinPlayers(), rules.getMaxPlayers(),
				rules.getMinWomen(), rules.getMinMen(), slots(rules.getSlots()), rules.getMaxMatchesPerPlayer(),
				rules.isStrengthOrder(), rules.getLineupDeadlineMinutes());
	}

	static List<Slot> slots(List<Discipline> disciplines) {
		List<Slot> slots = new ArrayList<>();
		for (int i = 0; i < disciplines.size(); i++) {
			Discipline discipline = disciplines.get(i);
			long number = disciplines.subList(0, i + 1).stream().filter((d) -> d == discipline).count();
			slots.add(new Slot(i + 1, discipline, discipline.name() + number));
		}
		return slots;
	}

}
