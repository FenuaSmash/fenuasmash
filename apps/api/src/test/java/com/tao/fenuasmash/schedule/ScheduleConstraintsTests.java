package com.tao.fenuasmash.schedule;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.tao.fenuasmash.match.MatchPhase;
import com.tao.fenuasmash.match.MatchSource;
import com.tao.fenuasmash.match.MatchStatus;
import com.tao.fenuasmash.match.PlannedSlot;
import com.tao.fenuasmash.schedule.SchedulePlanner.EventSetting;
import com.tao.fenuasmash.schedule.SchedulePlanner.Input;
import com.tao.fenuasmash.schedule.SchedulePlanner.PlanCourt;
import com.tao.fenuasmash.schedule.SchedulePlanner.PlanEvent;
import com.tao.fenuasmash.schedule.SchedulePlanner.PlanMatch;
import com.tao.fenuasmash.schedule.SchedulePlanner.PlayingHours;

/**
 * The constraints of the schedule (#128) on a realistic tournament, the daily playing hours,
 * and the schedule computed again from now when the tournament runs late.
 */
class ScheduleConstraintsTests {

	private static final ZoneId TAHITI = ZoneId.of("Pacific/Tahiti");

	/** Saturday 8:00 in Tahiti. */
	private static final Instant START = Instant.parse("2026-12-05T18:00:00Z");

	private static final int LENGTH = 25;

	private static final int REST = 20;

	private static final PlayingHours HOURS = new PlayingHours(LocalTime.of(8, 0), LocalTime.of(18, 0), TAHITI);

	private final Map<UUID, List<UUID>> players = new HashMap<>();

	private final List<PlanMatch> matches = new ArrayList<>();

	private final List<PlanEvent> events = new ArrayList<>();

	private int next = 1;

	private final List<UUID> men = people(40);

	private final List<UUID> women = people(24);

	@Test
	void keepsEveryConstraintOnARealisticTournament() {
		// Men's singles: 8 pools of 4, then a knockout of 16; women's singles: 4 pools of 4, then
		// a knockout of 8; mixed doubles: 4 pools of 4 pairs, then a knockout of 8. Players play
		// several events.
		event(men.subList(0, 32).stream().map(this::single).toList(), 8);
		event(women.subList(0, 16).stream().map(this::single).toList(), 4);
		List<UUID> pairs = new ArrayList<>();
		for (int i = 0; i < 16; i++) {
			pairs.add(pair(men.get(i * 2 + 1), women.get(i + 8)));
		}
		event(pairs, 4);
		List<PlanCourt> courts = courts(6);

		Map<UUID, PlannedSlot> plan = SchedulePlanner.plan(input(courts, HOURS, null));

		assertThat(plan).hasSize(matches.size());
		List<PlanMatch> planned = planned(plan);
		assertConstraints(planned, plan, HOURS);
		Input checked = new Input(START, LENGTH, REST, events, courts, players, planned, List.of(), HOURS, null);
		assertThat(SchedulePlanner.check(checked)).isEmpty();
		// It does not fit in one day: Sunday morning starts at 8:00 sharp
		List<Instant> starts = plan.values().stream().map(PlannedSlot::startAt).sorted().toList();
		assertThat(starts.getFirst()).isEqualTo(START);
		Instant sunday = START.plus(Duration.ofDays(1));
		assertThat(starts).filteredOn((start) -> start.isAfter(START.plus(Duration.ofHours(12))))
			.isNotEmpty()
			.allSatisfy((start) -> assertThat(start).isAfterOrEqualTo(sunday));
		assertThat(starts).contains(sunday);
	}

	@Test
	void startsNoMatchOutOfThePlayingHours() {
		List<PlanCourt> courts = courts(1);
		event(men.subList(0, 4).stream().map(this::single).toList(), 1);

		Map<UUID, PlannedSlot> plan = SchedulePlanner.plan(input(courts,
				new PlayingHours(LocalTime.of(8, 0), LocalTime.of(9, 0), TAHITI), null));

		// Two matches fit between 8:00 and 9:00, the next ones go to the next morning
		List<Instant> starts = plan.values().stream().map(PlannedSlot::startAt).sorted().toList();
		assertThat(starts).hasSize(7);
		assertThat(starts.subList(0, 2)).containsExactly(START, START.plus(Duration.ofMinutes(LENGTH)));
		assertThat(starts.get(2)).isEqualTo(START.plus(Duration.ofDays(1)));
	}

	@Test
	void warnsAboutAMatchMovedOutOfThePlayingHours() {
		List<PlanCourt> courts = courts(1);
		PlanMatch match = poolMatch(UUID.randomUUID(), "A", single(men.get(0)), single(men.get(1)));
		matches.add(match);
		PlanMatch late = withPlace(match, START.plus(Duration.ofHours(9).plusMinutes(50)), courts.get(0).id());

		List<ScheduleWarning> warnings = SchedulePlanner.check(new Input(START, LENGTH, REST, events, courts, players,
				List.of(late), List.of(), HOURS, null));

		assertThat(warnings).containsExactly(ScheduleWarning.ofMatch("OUTSIDE_HOURS", match.id()));
	}

	@Test
	void plansAgainFromNowWhenTheTournamentRunsLate() {
		List<PlanCourt> courts = courts(2);
		UUID event = UUID.randomUUID();
		events.add(new PlanEvent(event, START, START.plus(Duration.ofDays(3))));
		UUID teva = single(men.get(0));
		UUID manu = single(men.get(1));
		UUID tama = single(men.get(2));
		UUID toa = single(men.get(3));
		// Teva and Manu started at 9:00 on court 1, planned at 8:00: an hour late
		Instant now = START.plus(Duration.ofMinutes(70));
		PlanMatch playing = new PlanMatch(UUID.randomUUID(), event, MatchStatus.IN_PROGRESS, MatchPhase.POOL, 1,
				next++, "A", teva, manu, null, null, courts.get(0).id(), START, START.plus(Duration.ofHours(1)));
		PlanMatch tevaNext = poolMatch(event, "A", teva, tama);
		PlanMatch other = poolMatch(event, "A", manu, toa);
		PlanMatch free = poolMatch(event, "A", tama, toa);
		matches.addAll(List.of(playing, tevaNext, other, free));

		Map<UUID, PlannedSlot> plan = SchedulePlanner.plan(input(courts, null, now));

		// Nothing is placed in the past; court 2 is free at once, court 1 when the match ends
		Instant end = START.plus(Duration.ofHours(1)).plus(Duration.ofMinutes(LENGTH));
		assertThat(plan.get(free.id())).isEqualTo(new PlannedSlot(now, courts.get(1).id()));
		assertThat(plan.get(tevaNext.id()).startAt()).isAfterOrEqualTo(end.plus(Duration.ofMinutes(REST)));
		assertThat(plan.get(other.id()).startAt()).isAfterOrEqualTo(end.plus(Duration.ofMinutes(REST)));
		assertThat(plan.values()).allSatisfy((slot) -> assertThat(slot.startAt()).isAfterOrEqualTo(now));
		assertThat(plan).doesNotContainKey(playing.id());
	}

	@Test
	void aMatchCalledButNotStartedHoldsItsCourtForAWholeMatchFromNow() {
		List<PlanCourt> courts = courts(1);
		UUID event = UUID.randomUUID();
		events.add(new PlanEvent(event, START, START.plus(Duration.ofDays(3))));
		Instant now = START.plus(Duration.ofMinutes(40));
		PlanMatch called = new PlanMatch(UUID.randomUUID(), event, MatchStatus.CALLED, MatchPhase.POOL, 1, next++, "A",
				single(men.get(0)), single(men.get(1)), null, null, courts.get(0).id(), START, null);
		PlanMatch waiting = poolMatch(event, "A", single(men.get(2)), single(men.get(3)));
		matches.addAll(List.of(called, waiting));

		Map<UUID, PlannedSlot> plan = SchedulePlanner.plan(input(courts, null, now));

		assertThat(plan.get(waiting.id())).isEqualTo(
				new PlannedSlot(now.plus(Duration.ofMinutes(LENGTH)), courts.get(0).id()));
	}

	/** Checks every rule of the schedule on the planned matches. */
	private void assertConstraints(List<PlanMatch> planned, Map<UUID, PlannedSlot> plan, PlayingHours hours) {
		long length = Duration.ofMinutes(LENGTH).toMillis();
		long rest = Duration.ofMinutes(REST).toMillis();
		Map<String, List<PlanMatch>> byCourt = new HashMap<>();
		Map<String, List<PlanMatch>> byPlayer = new HashMap<>();
		for (PlanMatch match : planned) {
			byCourt.computeIfAbsent(plan.get(match.id()).courtId().toString(), (key) -> new ArrayList<>()).add(match);
			for (String player : SchedulePlanner.playersOf(match, players)) {
				byPlayer.computeIfAbsent(player, (key) -> new ArrayList<>()).add(match);
			}
			assertThat(SchedulePlanner.isWithinHours(start(match), length, hours)).as("in the playing hours").isTrue();
			for (UUID dependency : SchedulePlanner.dependenciesOf(match, planned)) {
				PlanMatch before = planned.stream().filter((other) -> other.id().equals(dependency)).findFirst().orElseThrow();
				assertThat(start(match)).as("after the matches it waits for")
					.isGreaterThanOrEqualTo(start(before) + length + rest);
			}
		}
		for (List<PlanMatch> list : byCourt.values()) {
			list.sort(Comparator.comparingLong(this::start));
			for (int i = 1; i < list.size(); i++) {
				assertThat(start(list.get(i))).as("one match at a time on a court")
					.isGreaterThanOrEqualTo(start(list.get(i - 1)) + length);
			}
		}
		for (List<PlanMatch> list : byPlayer.values()) {
			list.sort(Comparator.comparingLong(this::start));
			for (int i = 1; i < list.size(); i++) {
				assertThat(start(list.get(i))).as("a player rests between two matches")
					.isGreaterThanOrEqualTo(start(list.get(i - 1)) + length + rest);
			}
		}
	}

	/** Pools of 4 (round robin), then a knockout of the first two of each pool. */
	private void event(List<UUID> entries, int poolCount) {
		UUID event = UUID.randomUUID();
		events.add(new PlanEvent(event, START, START.plus(Duration.ofDays(3))));
		for (int p = 0; p < poolCount; p++) {
			String pool = String.valueOf((char) ('A' + p));
			List<UUID> members = entries.subList(p * 4, p * 4 + 4);
			int[][] rounds = { { 0, 3, 1, 2 }, { 0, 2, 3, 1 }, { 0, 1, 2, 3 } };
			for (int[] round : rounds) {
				matches.add(poolMatch(event, pool, members.get(round[0]), members.get(round[1])));
				matches.add(poolMatch(event, pool, members.get(round[2]), members.get(round[3])));
			}
		}
		List<MatchSource> sources = new ArrayList<>();
		for (int p = 0; p < poolCount; p++) {
			sources.add(MatchSource.poolRank(String.valueOf((char) ('A' + p)), 1));
			sources.add(MatchSource.poolRank(String.valueOf((char) ('A' + (poolCount - 1 - p))), 2));
		}
		int round = 1;
		while (sources.size() > 1) {
			List<MatchSource> winners = new ArrayList<>();
			for (int i = 0; i < sources.size(); i += 2) {
				PlanMatch match = new PlanMatch(UUID.randomUUID(), event, MatchStatus.SCHEDULED, MatchPhase.KNOCKOUT,
						round, next++, null, null, null, sources.get(i), sources.get(i + 1), null, null);
				matches.add(match);
				winners.add(MatchSource.winnerOf(match.id()));
			}
			sources = winners;
			round++;
		}
	}

	private PlanMatch poolMatch(UUID event, String pool, UUID a, UUID b) {
		return new PlanMatch(UUID.randomUUID(), event, MatchStatus.SCHEDULED, MatchPhase.POOL, 1, next++, pool, a, b,
				null, null, null, null);
	}

	private Input input(List<PlanCourt> courts, PlayingHours hours, Instant notBefore) {
		List<EventSetting> settings = events.stream()
			.map((event) -> new EventSetting(event.id(), 0, null, List.of()))
			.toList();
		return new Input(START, LENGTH, REST, events, courts, players, matches, settings, hours, notBefore);
	}

	private List<PlanMatch> planned(Map<UUID, PlannedSlot> plan) {
		return matches.stream()
			.map((match) -> withPlace(match, plan.get(match.id()).startAt(), plan.get(match.id()).courtId()))
			.toList();
	}

	private static PlanMatch withPlace(PlanMatch match, Instant start, UUID court) {
		return new PlanMatch(match.id(), match.eventId(), match.status(), match.phase(), match.round(), match.number(),
				match.pool(), match.sideA(), match.sideB(), match.sourceA(), match.sourceB(), court, start);
	}

	private long start(PlanMatch match) {
		return match.plannedStartAt().toEpochMilli();
	}

	private UUID single(UUID player) {
		UUID registration = UUID.randomUUID();
		players.put(registration, List.of(player));
		return registration;
	}

	private UUID pair(UUID player, UUID partner) {
		UUID registration = UUID.randomUUID();
		players.put(registration, List.of(player, partner));
		return registration;
	}

	private static List<PlanCourt> courts(int count) {
		List<PlanCourt> courts = new ArrayList<>();
		for (int i = 1; i <= count; i++) {
			courts.add(new PlanCourt(UUID.randomUUID(), i, true));
		}
		return courts;
	}

	private static List<UUID> people(int count) {
		List<UUID> people = new ArrayList<>();
		for (int i = 0; i < count; i++) {
			people.add(UUID.randomUUID());
		}
		return people;
	}

}
