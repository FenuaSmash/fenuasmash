package com.tao.fenuasmash.tournament;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.Test;

class PublicVisibilityTests {

	/** 8:00 on November 21 in Tahiti. */
	private static final Instant START = Instant.parse("2026-11-21T18:00:00Z");

	@Test
	void atStartShowsFromMidnightInTahiti() {
		assertThat(PublicVisibility.AT_START.shows(START, Instant.parse("2026-11-21T09:59:59Z"))).isFalse();
		assertThat(PublicVisibility.AT_START.shows(START, Instant.parse("2026-11-21T10:00:00Z"))).isTrue();
	}

	@Test
	void onPublishAlwaysShows() {
		assertThat(PublicVisibility.ON_PUBLISH.shows(START, Instant.EPOCH)).isTrue();
	}

}
