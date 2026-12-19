package com.tao.fenuasmash.schedule;

import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** The daily playing hours of a tournament, saved by the organizer. */
@Entity
@Table(name = "schedule_playing_hours")
class SchedulePlayingHours {

	@Id
	@Column(name = "tournament_id")
	private UUID tournamentId;

	@Column(name = "day_start", nullable = false)
	private LocalTime dayStart;

	@Column(name = "day_end", nullable = false)
	private LocalTime dayEnd;

	@Column(name = "time_zone", nullable = false, length = 50)
	private String timeZone;

	protected SchedulePlayingHours() {
	}

	SchedulePlayingHours(UUID tournamentId, LocalTime dayStart, LocalTime dayEnd, ZoneId timeZone) {
		this.tournamentId = tournamentId;
		this.dayStart = dayStart;
		this.dayEnd = dayEnd;
		this.timeZone = timeZone.getId();
	}

	SchedulePlanner.PlayingHours toPlanner() {
		return new SchedulePlanner.PlayingHours(dayStart, dayEnd, ZoneId.of(timeZone));
	}

}
