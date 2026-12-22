package com.tao.fenuasmash.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.context.ActiveProfiles;

import com.tao.fenuasmash.TestcontainersConfiguration;
import com.tao.fenuasmash.common.security.JwtService;

/**
 * The demo data, loaded at startup with the demo profile, through the real API.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles(DemoDataLoader.PROFILE)
@Import(TestcontainersConfiguration.class)
class DemoDataLoaderTests {

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private DemoDataLoader loader;

	@Autowired
	private JwtService jwtService;

	@Test
	void loadsATournamentWithPlayedMatches() {
		assertThat(count("SELECT count(*) FROM tournament WHERE name = ?", DemoDataLoader.TOURNAMENT_NAME))
			.isEqualTo(1);
		assertThat(count("SELECT count(*) FROM court")).isEqualTo(6);
		assertThat(count("SELECT count(*) FROM player")).isEqualTo(28);
		assertThat(count("SELECT count(*) FROM event")).isEqualTo(3);
		assertThat(count("SELECT count(*) FROM draw WHERE status = 'PUBLISHED'")).isEqualTo(3);
		assertThat(count("SELECT count(*) FROM tablet")).isEqualTo(DemoDataLoader.MATCHES_IN_PROGRESS + 1);
		assertThat(count("SELECT count(*) FROM match WHERE status = 'FINISHED'"))
			.isEqualTo(DemoDataLoader.FINISHED_MATCHES);
		assertThat(count("SELECT count(*) FROM match WHERE status = 'IN_PROGRESS'"))
			.isEqualTo(DemoDataLoader.MATCHES_IN_PROGRESS);
		assertThat(count("SELECT count(*) FROM match WHERE planned_start_at IS NULL")).isZero();
		assertThat(count("SELECT count(*) FROM user_account WHERE email = ? AND role = 'ORGANIZER'",
				DemoDataLoader.ORGANIZER_EMAIL))
			.isEqualTo(1);
	}

	@Test
	void loadsNothingTheSecondTime() {
		long matches = count("SELECT count(*) FROM match");

		loader.load();

		assertThat(count("SELECT count(*) FROM tournament")).isEqualTo(1);
		assertThat(count("SELECT count(*) FROM match")).isEqualTo(matches);
	}

	@Test
	void neverLoadsInProduction() {
		MockEnvironment environment = new MockEnvironment();
		environment.setActiveProfiles(DemoDataLoader.PROFILE, "prod");

		assertThatIllegalStateException().isThrownBy(() -> new DemoDataLoader(jwtService, environment))
			.withMessageContaining("never loaded in production");
	}

	@Test
	void playsWholeMatchesWithTheTournamentRules() {
		List<String> rallies = loader.rallies();

		int gamesA = 0;
		int gamesB = 0;
		int a = 0;
		int b = 0;
		for (String rally : rallies) {
			assertThat(gamesA < 2 && gamesB < 2).as("no point after the end of the match").isTrue();
			if (rally.equals("A")) {
				a++;
			}
			else {
				b++;
			}
			if (DemoDataLoader.gameOver(a, b)) {
				gamesA += (a > b) ? 1 : 0;
				gamesB += (b > a) ? 1 : 0;
				a = 0;
				b = 0;
			}
		}
		assertThat(Math.max(gamesA, gamesB)).isEqualTo(2);
		assertThat(a).isZero();
		assertThat(b).isZero();
	}

	private long count(String sql, Object... args) {
		Long count = jdbc.queryForObject(sql, Long.class, args);
		return (count != null) ? count : 0;
	}

}
