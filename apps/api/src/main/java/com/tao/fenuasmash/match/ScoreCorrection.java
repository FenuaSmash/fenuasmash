package com.tao.fenuasmash.match;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A correction of the score of a finished match. Never changed once saved. */
@Entity
@Table(name = "score_correction")
class ScoreCorrection {

	@Id
	private UUID id;

	@Column(name = "match_id", nullable = false, updatable = false)
	private UUID matchId;

	@Column(name = "author_id", nullable = false, updatable = false)
	private UUID authorId;

	@Column(name = "corrected_at", nullable = false, updatable = false)
	private Instant correctedAt;

	@Column(updatable = false, length = 500)
	private String reason;

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(name = "before_games_a", nullable = false, updatable = false)
	private int[] beforeGamesA;

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(name = "before_games_b", nullable = false, updatable = false)
	private int[] beforeGamesB;

	@Enumerated(EnumType.STRING)
	@Column(name = "before_winner", nullable = false, updatable = false)
	private MatchSide beforeWinner;

	@Enumerated(EnumType.STRING)
	@Column(name = "before_outcome", nullable = false, updatable = false)
	private MatchOutcome beforeOutcome;

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(name = "after_games_a", nullable = false, updatable = false)
	private int[] afterGamesA;

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(name = "after_games_b", nullable = false, updatable = false)
	private int[] afterGamesB;

	@Enumerated(EnumType.STRING)
	@Column(name = "after_winner", nullable = false, updatable = false)
	private MatchSide afterWinner;

	@Enumerated(EnumType.STRING)
	@Column(name = "after_outcome", nullable = false, updatable = false)
	private MatchOutcome afterOutcome;

	protected ScoreCorrection() {
	}

	ScoreCorrection(UUID matchId, UUID authorId, String reason, MatchResult before, MatchResult after, Instant now) {
		this.id = UUID.randomUUID();
		this.matchId = matchId;
		this.authorId = authorId;
		this.correctedAt = now.truncatedTo(ChronoUnit.MICROS);
		this.reason = reason;
		this.beforeGamesA = before.games().stream().mapToInt(GameScore::a).toArray();
		this.beforeGamesB = before.games().stream().mapToInt(GameScore::b).toArray();
		this.beforeWinner = before.winner();
		this.beforeOutcome = before.outcome();
		this.afterGamesA = after.games().stream().mapToInt(GameScore::a).toArray();
		this.afterGamesB = after.games().stream().mapToInt(GameScore::b).toArray();
		this.afterWinner = after.winner();
		this.afterOutcome = after.outcome();
	}

	UUID getId() {
		return id;
	}

	UUID getMatchId() {
		return matchId;
	}

	UUID getAuthorId() {
		return authorId;
	}

	Instant getCorrectedAt() {
		return correctedAt;
	}

	String getReason() {
		return reason;
	}

	MatchResult getBefore() {
		return new MatchResult(games(beforeGamesA, beforeGamesB), beforeWinner, beforeOutcome);
	}

	MatchResult getAfter() {
		return new MatchResult(games(afterGamesA, afterGamesB), afterWinner, afterOutcome);
	}

	private static List<GameScore> games(int[] a, int[] b) {
		List<GameScore> games = new ArrayList<>();
		for (int i = 0; i < a.length; i++) {
			games.add(new GameScore(a[i], b[i]));
		}
		return games;
	}

}
