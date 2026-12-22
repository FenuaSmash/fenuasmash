package com.tao.fenuasmash.event;

import java.util.UUID;

/** An event was deleted, with all its matches. Published inside the transaction. */
public record EventDeleted(UUID tournamentId, UUID eventId) {
}
