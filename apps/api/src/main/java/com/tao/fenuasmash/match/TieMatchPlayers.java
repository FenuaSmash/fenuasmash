package com.tao.fenuasmash.match;

import java.util.List;
import java.util.UUID;

/**
 * Who plays one match of a tie, from the validated line-ups of both teams.
 *
 * @param slot the match of the tie composition, from 1
 */
public record TieMatchPlayers(int slot, List<UUID> playersA, List<UUID> playersB) {
}
