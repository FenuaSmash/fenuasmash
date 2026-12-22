package com.tao.fenuasmash.schedule;

import java.time.Instant;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** Bodies of the schedule routes (`contracts/openapi.yaml`). */
final class ScheduleRequests {

	private ScheduleRequests() {
	}

	/**
	 * {@code events}: event order (first = priority) and shifts; null keeps the saved ones.
	 * {@code playingHours}: the daily playing hours; null keeps the saved ones.
	 */
	record Generate(List<@Valid @NotNull EventSetting> events, @Valid PlayingHours playingHours) {
	}

	/**
	 * @param dayStart null with {@code dayEnd}: no playing hours (any time)
	 * @param timeZone the time zone of the venue; Pacific/Tahiti when absent
	 */
	record PlayingHours(LocalTime dayStart, LocalTime dayEnd, String timeZone) {
	}

	/** {@code from}: no match is placed before it; now when absent. */
	record Replan(Instant from) {
	}

	record EventSetting(@NotNull UUID eventId, @NotNull @Min(-100) @Max(100) Integer offsetSlots, Instant startAt,
			List<@Valid @NotNull StageStart> stageStarts) {
	}

	record StageStart(@NotNull ScheduleStage stage, @NotNull Instant at) {
	}

	record Move(@NotNull UUID matchId, @NotNull Instant plannedStartAt, @NotNull UUID courtId) {
	}

}
