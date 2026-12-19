package com.tao.fenuasmash.team;

import java.util.UUID;

/**
 * A rule a line-up breaks.
 *
 * @param slot the match concerned, if any
 * @param playerId the player concerned, if any
 */
public record LineupIssue(String code, Integer slot, UUID playerId, String message) {
}
