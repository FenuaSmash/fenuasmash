package com.tao.fenuasmash.team;

import com.tao.fenuasmash.account.UserRole;
import com.tao.fenuasmash.common.error.ForbiddenException;
import com.tao.fenuasmash.common.security.TokenClaims;

/** Who may act on a team: organizers (and the admin) on every team, a team manager on its own. */
final class TeamAccess {

	private TeamAccess() {
	}

	static boolean isOrganizer(TokenClaims claims) {
		return claims != null && (claims.role() == UserRole.ADMIN || claims.role() == UserRole.ORGANIZER);
	}

	static boolean canManage(Team team, TokenClaims claims) {
		return isOrganizer(claims) || (claims != null && team.isManagedBy(claims.userId()));
	}

	static void checkCanManage(Team team, TokenClaims claims) {
		if (!canManage(team, claims)) {
			throw new ForbiddenException("NOT_TEAM_MANAGER", "Only the organizer or the manager of team "
					+ team.getId() + " can do this");
		}
	}

	/** Player records hold birth dates: organizers, clubs and the manager of the team only. */
	static boolean canSeePlayers(Team team, TokenClaims claims) {
		return canManage(team, claims) || (claims != null && claims.role() == UserRole.CLUB);
	}

}
