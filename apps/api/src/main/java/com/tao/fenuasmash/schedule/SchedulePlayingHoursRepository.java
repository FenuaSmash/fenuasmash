package com.tao.fenuasmash.schedule;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface SchedulePlayingHoursRepository extends JpaRepository<SchedulePlayingHours, UUID> {

}
