package com.tao.fenuasmash.live;

import java.io.IOException;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

/**
 * A connected client, with its own queue and thread: a client on a slow network never delays
 * the others. One that falls too far behind is disconnected; it gets the current state when it
 * reconnects.
 */
class LiveClient {

	static final int MAX_WAITING_MESSAGES = 100;

	private static final Logger log = LoggerFactory.getLogger(LiveClient.class);

	private final WebSocketSession session;

	private final BlockingQueue<TextMessage> waiting = new ArrayBlockingQueue<>(MAX_WAITING_MESSAGES);

	private final Thread sender;

	LiveClient(WebSocketSession session) {
		this.session = session;
		this.sender = Thread.ofVirtual().name("live-client-" + session.getId()).start(this::sendWaiting);
	}

	/** Never blocks. */
	void send(TextMessage message) {
		if (!waiting.offer(message)) {
			log.debug("Live client {} is too slow: disconnected", session.getId());
			close(CloseStatus.SESSION_NOT_RELIABLE);
		}
	}

	/** Never blocks: closing waits for the network, so it has its own thread. */
	void close(CloseStatus status) {
		sender.interrupt();
		Thread.ofVirtual().start(() -> closeSession(status));
	}

	private void sendWaiting() {
		try {
			while (session.isOpen()) {
				session.sendMessage(waiting.take());
			}
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
		}
		catch (IOException | RuntimeException ex) {
			log.debug("Live client {} is unreachable: {}", session.getId(), ex.getMessage());
			closeSession(CloseStatus.SESSION_NOT_RELIABLE);
		}
	}

	private void closeSession(CloseStatus status) {
		try {
			session.close(status);
		}
		catch (IOException | RuntimeException ex) {
			log.debug("Live client {} was not closed cleanly: {}", session.getId(), ex.getMessage());
		}
	}

}
