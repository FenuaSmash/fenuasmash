package com.tao.fenuasmash.live;

import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import com.tao.fenuasmash.tournament.TournamentService;

/**
 * The live connections of `/ws/tournaments/{tournamentId}`: opened for an existing tournament
 * only. What clients send is ignored.
 */
@Component
class LiveSocketHandler extends AbstractWebSocketHandler implements HandshakeInterceptor {

	private static final String TOURNAMENT_ID = "tournamentId";

	private final LiveBroadcaster broadcaster;

	private final TournamentService tournamentService;

	LiveSocketHandler(LiveBroadcaster broadcaster, TournamentService tournamentService) {
		this.broadcaster = broadcaster;
		this.tournamentService = tournamentService;
	}

	@Override
	public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
			Map<String, Object> attributes) {
		String path = request.getURI().getPath();
		try {
			UUID tournamentId = UUID.fromString(path.substring(path.lastIndexOf('/') + 1));
			if (tournamentService.exists(tournamentId)) {
				attributes.put(TOURNAMENT_ID, tournamentId);
				return true;
			}
		}
		catch (IllegalArgumentException ex) {
			// Not a UUID: no such tournament
		}
		response.setStatusCode(HttpStatus.NOT_FOUND);
		return false;
	}

	@Override
	public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
			Exception exception) {
		// Nothing to do: the client is known once the connection is established
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession session) {
		broadcaster.connect(tournamentOf(session), session);
	}

	@Override
	public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
		broadcaster.disconnect(tournamentOf(session), session);
	}

	private static UUID tournamentOf(WebSocketSession session) {
		return (UUID) session.getAttributes().get(TOURNAMENT_ID);
	}

}
