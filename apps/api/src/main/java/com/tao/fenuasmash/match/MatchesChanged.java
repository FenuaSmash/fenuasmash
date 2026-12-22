package com.tao.fenuasmash.match;

import java.util.Set;
import java.util.UUID;

/**
 * Matches of a tournament were created or changed. Published inside the transaction: listen
 * after its commit to read them.
 */
public record MatchesChanged(UUID tournamentId, Set<UUID> matchIds) {
}
