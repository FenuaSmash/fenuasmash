package com.tao.fenuasmash.live;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import com.tao.fenuasmash.event.EventDeleted;
import com.tao.fenuasmash.match.MatchResponse;
import com.tao.fenuasmash.match.MatchService;
import com.tao.fenuasmash.match.MatchesChanged;

import jakarta.annotation.PreDestroy;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends the matches of a tournament to the clients watching it: all of them when a client
 * connects, then those that change, once the change is committed.
 * <p>
 * Everything runs on one thread, which alone knows the clients: a client gets its snapshot,
 * then the changes in the order they were read, and misses none in between. This thread never
 * waits for the network ({@link LiveClient}).
 */
@Component
class LiveBroadcaster {

	static final long HEARTBEAT_SECONDS = 20;

	private static final Logger log = LoggerFactory.getLogger(LiveBroadcaster.class);

	private final MatchService matchService;

	private final JsonMapper jsonMapper;

	private final ScheduledExecutorService thread = Executors
		.newSingleThreadScheduledExecutor(Thread.ofPlatform().name("live-broadcaster").daemon().factory());

	/** Clients by session identifier, for each tournament. Only used by {@link #thread}. */
	private final Map<UUID, Map<String, LiveClient>> clients = new HashMap<>();

	LiveBroadcaster(MatchService matchService, JsonMapper jsonMapper) {
		this.matchService = matchService;
		this.jsonMapper = jsonMapper;
		thread.scheduleAtFixedRate(this::sendHeartbeat, HEARTBEAT_SECONDS, HEARTBEAT_SECONDS, TimeUnit.SECONDS);
	}

	void connect(UUID tournamentId, WebSocketSession session) {
		run(() -> {
			LiveClient client = new LiveClient(session);
			try {
				client.send(snapshot(tournamentId));
			}
			catch (RuntimeException ex) {
				log.error("No live snapshot of tournament {}", tournamentId, ex);
				client.close(CloseStatus.SERVER_ERROR);
				return;
			}
			clients.computeIfAbsent(tournamentId, (id) -> new HashMap<>()).put(session.getId(), client);
		});
	}

	void disconnect(UUID tournamentId, WebSocketSession session) {
		run(() -> {
			Map<String, LiveClient> watching = clients.getOrDefault(tournamentId, Map.of());
			LiveClient client = watching.remove(session.getId());
			if (client != null) {
				client.close(CloseStatus.NORMAL);
			}
			if (watching.isEmpty()) {
				clients.remove(tournamentId);
			}
		});
	}

	@TransactionalEventListener
	void onMatchesChanged(MatchesChanged change) {
		run(() -> broadcast(change.tournamentId(), () -> updateOf(change.matchIds())));
	}

	/** Its matches are gone: only a new snapshot tells it. */
	@TransactionalEventListener
	void onEventDeleted(EventDeleted deleted) {
		run(() -> broadcast(deleted.tournamentId(), () -> snapshot(deleted.tournamentId())));
	}

	/** Before the web server stops, so that clients reconnect at once to the next one. */
	@EventListener(ContextClosedEvent.class)
	void disconnectAll() {
		run(() -> {
			clients.values().forEach((watching) -> closeAll(watching, CloseStatus.GOING_AWAY));
			clients.clear();
		});
	}

	@PreDestroy
	void stop() {
		thread.shutdown();
	}

	private void broadcast(UUID tournamentId, java.util.function.Supplier<TextMessage> message) {
		Map<String, LiveClient> watching = clients.get(tournamentId);
		if (watching == null) {
			return;
		}
		try {
			TextMessage sent = message.get();
			watching.values().forEach((client) -> client.send(sent));
		}
		catch (RuntimeException ex) {
			// Without this change the clients would show a wrong state: they reconnect for a snapshot
			log.error("Live update of tournament {} failed", tournamentId, ex);
			closeAll(watching, CloseStatus.SERVER_ERROR);
			clients.remove(tournamentId);
		}
	}

	private void sendHeartbeat() {
		TextMessage heartbeat = json(LiveMessage.Type.HEARTBEAT, null);
		clients.values().forEach((watching) -> watching.values().forEach((client) -> client.send(heartbeat)));
	}

	private TextMessage snapshot(UUID tournamentId) {
		return json(LiveMessage.Type.SNAPSHOT, matchService.findAllByTournament(tournamentId, Set.of()));
	}

	private TextMessage updateOf(Set<UUID> matchIds) {
		return json(LiveMessage.Type.MATCHES_UPDATED, matchService.findAllById(matchIds));
	}

	private TextMessage json(LiveMessage.Type type, List<MatchResponse> matches) {
		return new TextMessage(jsonMapper.writeValueAsString(new LiveMessage(type, matches)));
	}

	private static void closeAll(Map<String, LiveClient> watching, CloseStatus status) {
		watching.values().forEach((client) -> client.close(status));
	}

	private void run(Runnable task) {
		try {
			thread.execute(task);
		}
		catch (RejectedExecutionException ex) {
			log.debug("The application is stopping: live task ignored");
		}
	}

}
