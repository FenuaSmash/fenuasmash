package com.tao.fenuasmash.team;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.tao.fenuasmash.player.Gender;
import com.tao.fenuasmash.player.PlayerRankings;
import com.tao.fenuasmash.player.PlayerSummary;
import com.tao.fenuasmash.player.Ranking;
import com.tao.fenuasmash.tournament.Discipline;

/**
 * Checks a line-up against the team rules: see "Team Competitions" in
 * `docs/competition-rules.md`. Pure logic, without database.
 */
final class LineupRules {

	private LineupRules() {
	}

	/**
	 * @param members the players of the team
	 * @param slots the disciplines of the matches of a tie, slot 1 first
	 * @param playersBySlot the line-up: the players of each slot
	 * @param forbiddenCombinations disciplines a player cannot play together
	 * @return every issue, empty when the line-up is valid
	 */
	static List<LineupIssue> check(TeamRules rules, Map<UUID, PlayerSummary> members, List<Discipline> slots,
			Map<Integer, List<UUID>> playersBySlot, List<List<Discipline>> forbiddenCombinations) {
		List<LineupIssue> issues = new ArrayList<>();
		issues.addAll(checkTeam(rules, members.values()));
		for (Integer slot : playersBySlot.keySet()) {
			if (slot < 1 || slot > slots.size()) {
				issues.add(new LineupIssue("UNKNOWN_SLOT", slot, null,
						"A tie has " + slots.size() + " matches: there is no match " + slot));
			}
		}
		Map<UUID, List<Discipline>> played = new LinkedHashMap<>();
		for (int slot = 1; slot <= slots.size(); slot++) {
			Discipline discipline = slots.get(slot - 1);
			List<UUID> players = playersBySlot.getOrDefault(slot, List.of());
			issues.addAll(checkSlot(slot, discipline, players, members));
			for (UUID player : new HashSet<>(players)) {
				played.computeIfAbsent(player, (id) -> new ArrayList<>()).add(discipline);
			}
		}
		played.forEach((player, disciplines) -> issues.addAll(checkPlayer(rules, player, disciplines,
				forbiddenCombinations)));
		if (rules.isStrengthOrder()) {
			issues.addAll(checkStrengthOrder(slots, playersBySlot, members));
		}
		return issues;
	}

	/** Team size and gender conditions, which every line-up needs. */
	static List<LineupIssue> checkTeam(TeamRules rules, Iterable<PlayerSummary> members) {
		int size = 0;
		int women = 0;
		int men = 0;
		for (PlayerSummary member : members) {
			size++;
			women += (member.gender() == Gender.FEMALE) ? 1 : 0;
			men += (member.gender() == Gender.MALE) ? 1 : 0;
		}
		List<LineupIssue> issues = new ArrayList<>();
		if (size < rules.getMinPlayers() || size > rules.getMaxPlayers()) {
			issues.add(new LineupIssue("TEAM_SIZE", null, null, "The team has " + size + " players, it needs "
					+ rules.getMinPlayers() + " to " + rules.getMaxPlayers()));
		}
		if (women < rules.getMinWomen()) {
			issues.add(new LineupIssue("NOT_ENOUGH_WOMEN", null, null,
					"The team has " + women + " women, it needs at least " + rules.getMinWomen()));
		}
		if (men < rules.getMinMen()) {
			issues.add(new LineupIssue("NOT_ENOUGH_MEN", null, null,
					"The team has " + men + " men, it needs at least " + rules.getMinMen()));
		}
		return issues;
	}

	private static List<LineupIssue> checkSlot(int slot, Discipline discipline, List<UUID> players,
			Map<UUID, PlayerSummary> members) {
		List<LineupIssue> issues = new ArrayList<>();
		int expected = isSingles(discipline) ? 1 : 2;
		if (players.size() != expected) {
			issues.add(new LineupIssue("WRONG_PLAYER_COUNT", slot, null,
					"Match " + slot + " (" + discipline + ") needs " + expected + " player(s), not " + players.size()));
			return issues;
		}
		if (new HashSet<>(players).size() != players.size()) {
			issues.add(new LineupIssue("PLAYER_TWICE_IN_MATCH", slot, players.get(0),
					"A player cannot be both players of match " + slot));
			return issues;
		}
		List<Gender> genders = new ArrayList<>();
		for (UUID player : players) {
			PlayerSummary member = members.get(player);
			if (member == null) {
				issues.add(new LineupIssue("PLAYER_NOT_IN_TEAM", slot, player,
						"Player " + player + " is not a player of the team"));
			}
			else {
				genders.add(member.gender());
			}
		}
		if (genders.size() == players.size() && !gendersFit(discipline, genders)) {
			issues.add(new LineupIssue("WRONG_GENDER", slot, null,
					"The players of match " + slot + " cannot play " + discipline));
		}
		return issues;
	}

	private static List<LineupIssue> checkPlayer(TeamRules rules, UUID player, List<Discipline> disciplines,
			List<List<Discipline>> forbiddenCombinations) {
		List<LineupIssue> issues = new ArrayList<>();
		Integer max = rules.getMaxMatchesPerPlayer();
		if (max != null && disciplines.size() > max) {
			issues.add(new LineupIssue("TOO_MANY_MATCHES", null, player,
					"Player " + player + " plays " + disciplines.size() + " matches, at most " + max + " allowed"));
		}
		Set<Discipline> playedSet = EnumSet.copyOf(disciplines);
		for (List<Discipline> combination : forbiddenCombinations) {
			if (playedSet.containsAll(combination)) {
				issues.add(new LineupIssue("FORBIDDEN_COMBINATION", null, player,
						"Player " + player + " cannot play " + String.join(" and ",
								combination.stream().map(Discipline::name).toList()) + " in the same tie"));
			}
		}
		return issues;
	}

	/** Singles 1 must be stronger on paper than singles 2, and so on for each discipline. */
	private static List<LineupIssue> checkStrengthOrder(List<Discipline> slots, Map<Integer, List<UUID>> playersBySlot,
			Map<UUID, PlayerSummary> members) {
		List<LineupIssue> issues = new ArrayList<>();
		Map<Discipline, Integer> previous = new HashMap<>();
		for (int slot = 1; slot <= slots.size(); slot++) {
			Discipline discipline = slots.get(slot - 1);
			int points = 0;
			for (UUID player : playersBySlot.getOrDefault(slot, List.of())) {
				PlayerSummary member = members.get(player);
				points += (member != null) ? points(member.rankings(), discipline) : 0;
			}
			Integer before = previous.put(discipline, points);
			if (before != null && points > before) {
				issues.add(new LineupIssue("STRENGTH_ORDER", slot, null, "Match " + slot + " (" + discipline
						+ ") is stronger on paper (" + points + " points) than the one before (" + before + ")"));
			}
		}
		return issues;
	}

	static boolean isSingles(Discipline discipline) {
		return discipline == Discipline.MS || discipline == Discipline.WS;
	}

	static boolean gendersFit(Discipline discipline, List<Gender> genders) {
		long men = genders.stream().filter((gender) -> gender == Gender.MALE).count();
		return switch (discipline) {
			case MS, MD -> men == genders.size();
			case WS, WD -> men == 0;
			case XD -> men == 1;
			case OD -> true;
		};
	}

	private static int points(PlayerRankings rankings, Discipline discipline) {
		if (rankings == null) {
			return 0;
		}
		Ranking ranking = switch (discipline) {
			case MS, WS -> rankings.singles();
			case MD, WD, OD -> rankings.doubles();
			case XD -> rankings.mixed();
		};
		return (ranking != null && ranking.points() != null) ? ranking.points() : 0;
	}

}
