package com.tao.fenuasmash.team;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

import com.tao.fenuasmash.tournament.Discipline;

/**
 * The team rules of a team tournament: team size and conditions, the matches of a tie, and
 * the line-up rules. See "Team Competitions" in `docs/competition-rules.md`.
 */
@Entity
@Table(name = "team_rules")
class TeamRules {

	@Id
	@Column(name = "tournament_id")
	private UUID tournamentId;

	@Column(name = "min_players", nullable = false)
	private int minPlayers;

	@Column(name = "max_players", nullable = false)
	private int maxPlayers;

	@Column(name = "min_women", nullable = false)
	private int minWomen;

	@Column(name = "min_men", nullable = false)
	private int minMen;

	@Column(name = "max_matches_per_player")
	private Integer maxMatchesPerPlayer;

	@Column(name = "strength_order", nullable = false)
	private boolean strengthOrder;

	@Column(name = "lineup_deadline_minutes", nullable = false)
	private int lineupDeadlineMinutes;

	/** The disciplines of the matches of a tie, in playing order: slot 1 is the first. */
	@ElementCollection
	@CollectionTable(name = "team_rules_slot", joinColumns = @JoinColumn(name = "tournament_id"))
	@OrderColumn(name = "sort_order")
	@Enumerated(EnumType.STRING)
	@Column(name = "discipline", nullable = false, length = 2)
	private List<Discipline> slots = new ArrayList<>();

	protected TeamRules() {
	}

	TeamRules(UUID tournamentId) {
		this.tournamentId = tournamentId;
	}

	void update(TeamRulesRequest request) {
		this.minPlayers = request.minPlayers();
		this.maxPlayers = request.maxPlayers();
		this.minWomen = (request.minWomen() != null) ? request.minWomen() : 0;
		this.minMen = (request.minMen() != null) ? request.minMen() : 0;
		this.maxMatchesPerPlayer = request.maxMatchesPerPlayer();
		this.strengthOrder = Boolean.TRUE.equals(request.strengthOrder());
		this.lineupDeadlineMinutes = (request.lineupDeadlineMinutes() != null) ? request.lineupDeadlineMinutes()
				: TeamRulesRequest.DEFAULT_LINEUP_DEADLINE_MINUTES;
		this.slots.clear();
		this.slots.addAll(request.slots());
	}

	UUID getTournamentId() {
		return tournamentId;
	}

	int getMinPlayers() {
		return minPlayers;
	}

	int getMaxPlayers() {
		return maxPlayers;
	}

	int getMinWomen() {
		return minWomen;
	}

	int getMinMen() {
		return minMen;
	}

	Integer getMaxMatchesPerPlayer() {
		return maxMatchesPerPlayer;
	}

	boolean isStrengthOrder() {
		return strengthOrder;
	}

	int getLineupDeadlineMinutes() {
		return lineupDeadlineMinutes;
	}

	List<Discipline> getSlots() {
		return List.copyOf(slots);
	}

}
