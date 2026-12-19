package com.tao.fenuasmash.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.tao.fenuasmash.player.Gender;
import com.tao.fenuasmash.player.PlayerRankings;
import com.tao.fenuasmash.player.PlayerSummary;
import com.tao.fenuasmash.player.Ranking;
import com.tao.fenuasmash.tournament.Discipline;

class LineupRulesTests {

	private static final List<Discipline> TWO_SINGLES = List.of(Discipline.MS, Discipline.MS);

	private final PlayerSummary strong = player(Gender.MALE, 900);

	private final PlayerSummary weak = player(Gender.MALE, 100);

	private final Map<UUID, PlayerSummary> members = Map.of(strong.id(), strong, weak.id(), weak);

	@Test
	void singlesOneMustBeStrongerThanSinglesTwo() {
		TeamRules rules = rules(true);

		assertThat(LineupRules.check(rules, members, TWO_SINGLES,
				Map.of(1, List.of(strong.id()), 2, List.of(weak.id())), List.of())).isEmpty();
		assertThat(LineupRules.check(rules, members, TWO_SINGLES,
				Map.of(1, List.of(weak.id()), 2, List.of(strong.id())), List.of()))
			.extracting(LineupIssue::code, LineupIssue::slot)
			.containsExactly(tuple("STRENGTH_ORDER", 2));
	}

	@Test
	void strengthOrderIsOptional() {
		assertThat(LineupRules.check(rules(false), members, TWO_SINGLES,
				Map.of(1, List.of(weak.id()), 2, List.of(strong.id())), List.of())).isEmpty();
	}

	@Test
	void gendersOfEachDiscipline() {
		assertThat(LineupRules.gendersFit(Discipline.XD, List.of(Gender.MALE, Gender.FEMALE))).isTrue();
		assertThat(LineupRules.gendersFit(Discipline.XD, List.of(Gender.MALE, Gender.MALE))).isFalse();
		assertThat(LineupRules.gendersFit(Discipline.WD, List.of(Gender.FEMALE, Gender.FEMALE))).isTrue();
		assertThat(LineupRules.gendersFit(Discipline.MD, List.of(Gender.MALE, Gender.FEMALE))).isFalse();
		assertThat(LineupRules.gendersFit(Discipline.OD, List.of(Gender.MALE, Gender.FEMALE))).isTrue();
		assertThat(LineupRules.gendersFit(Discipline.WS, List.of(Gender.MALE))).isFalse();
	}

	@Test
	void slotsAreNumberedWithinTheirDiscipline() {
		assertThat(TeamRulesResponse.slots(List.of(Discipline.MS, Discipline.WS, Discipline.MS)))
			.extracting(TeamRulesResponse.Slot::label)
			.containsExactly("MS1", "WS1", "MS2");
	}

	private static TeamRules rules(boolean strengthOrder) {
		TeamRules rules = new TeamRules(UUID.randomUUID());
		rules.update(new TeamRulesRequest(1, 6, 0, 0, TWO_SINGLES, null, strengthOrder, null));
		return rules;
	}

	private static PlayerSummary player(Gender gender, int points) {
		Ranking ranking = new Ranking(points, null);
		return new PlayerSummary(UUID.randomUUID(), "Teva", "Tapu", gender, LocalDate.of(1995, 5, 5), null, null,
				new PlayerRankings(ranking, ranking, ranking));
	}

}
