package com.tao.fenuasmash.match;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tao.fenuasmash.account.AccountService;
import com.tao.fenuasmash.common.error.ConflictException;
import com.tao.fenuasmash.common.error.InvalidRequestException;
import com.tao.fenuasmash.common.error.NotFoundException;
import com.tao.fenuasmash.tournament.ScoringRules;
import com.tao.fenuasmash.tournament.TournamentService;

/**
 * Corrects the score of finished matches, and keeps the history. The bracket and the pool
 * rankings follow the new result, as after any other result.
 */
@Service
@Transactional(readOnly = true)
public class ScoreCorrectionService {

	private final ScoreCorrectionRepository repository;

	private final MatchRepository matchRepository;

	private final MatchService matchService;

	private final TournamentService tournamentService;

	private final AccountService accountService;

	ScoreCorrectionService(ScoreCorrectionRepository repository, MatchRepository matchRepository,
			MatchService matchService, TournamentService tournamentService, AccountService accountService) {
		this.repository = repository;
		this.matchRepository = matchRepository;
		this.matchService = matchService;
		this.tournamentService = tournamentService;
		this.accountService = accountService;
	}

	public List<ScoreCorrectionResponse> findAllByMatch(UUID matchId) {
		matchService.findById(matchId);
		List<ScoreCorrection> corrections = repository.findAllByMatchIdOrderByCorrectedAt(matchId);
		Map<UUID, String> emails = accountService
			.findEmails(corrections.stream().map(ScoreCorrection::getAuthorId).collect(Collectors.toSet()));
		return corrections.stream()
			.map((correction) -> ScoreCorrectionResponse.from(correction, emails.get(correction.getAuthorId())))
			.toList();
	}

	/**
	 * Locks the tournament, then the match, in the same order as {@link ScoreService}.
	 * @param authorId the account making the correction
	 */
	@Transactional
	public MatchResponse correct(UUID matchId, CorrectScoreRequest request, UUID authorId) {
		UUID tournamentId = matchRepository.findTournamentId(matchId)
			.orElseThrow(() -> new NotFoundException("Match", matchId));
		matchRepository.lockTournament(tournamentId);
		Match match = matchRepository.findByIdForUpdate(matchId)
			.orElseThrow(() -> new NotFoundException("Match", matchId));
		MatchService.checkStateVersion(match, request.stateVersion());
		if (match.getStatus() != MatchStatus.FINISHED) {
			throw new ConflictException("MATCH_NOT_FINISHED",
					"Match " + matchId + " is " + match.getStatus() + ": only a finished match is corrected");
		}
		ScoreSheet sheet = sheetOf(request, tournamentService.findById(tournamentId).scoring());
		MatchResult before = MatchResult.of(match);
		MatchResult after = new MatchResult(sheet.games(),
				(request.outcome() == MatchOutcome.NORMAL) ? sheet.winner() : request.winner(), request.outcome());
		if (after.equals(before)) {
			throw new InvalidRequestException("SCORE_UNCHANGED", "This is already the score of match " + matchId);
		}
		UUID previousWinner = MatchService.winnerOf(match);
		Instant now = Instant.now();
		match.correct(sheet, after.winner(), after.outcome(), now);
		String reason = (request.reason() != null && !request.reason().isBlank()) ? request.reason().strip() : null;
		repository.save(new ScoreCorrection(matchId, authorId, reason, before, after, now));
		matchService.afterResultChange(match, previousWinner, now);
		return MatchResponse.from(matchRepository.saveAndFlush(match));
	}

	private static ScoreSheet sheetOf(CorrectScoreRequest request, ScoringRules rules) {
		List<GameScore> games = request.games().stream().map((game) -> new GameScore(game.a(), game.b())).toList();
		ScoreSheet sheet;
		try {
			sheet = ScoreSheet.of(games, rules);
		}
		catch (IllegalArgumentException ex) {
			throw invalidScore(ex.getMessage());
		}
		switch (request.outcome()) {
			case NORMAL -> {
				if (sheet.winner() == null) {
					throw invalidScore("Nobody has won with these games");
				}
				if (request.winner() != null && request.winner() != sheet.winner()) {
					throw invalidScore("Side " + sheet.winner() + " wins with these games, not " + request.winner());
				}
			}
			case RETIRED -> {
				if (request.winner() == null) {
					throw invalidScore("A match ended by a retirement needs its winner");
				}
				if (sheet.winner() != null) {
					throw invalidScore("The match was won on points: there was no retirement");
				}
			}
			case WALKOVER -> throw invalidScore("A finished match has the outcome NORMAL or RETIRED");
		}
		return sheet;
	}

	private static InvalidRequestException invalidScore(String message) {
		return new InvalidRequestException("INVALID_SCORE", message);
	}

}
