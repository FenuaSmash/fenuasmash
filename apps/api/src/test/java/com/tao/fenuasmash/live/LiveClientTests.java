package com.tao.fenuasmash.live;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

import java.util.concurrent.CountDownLatch;

import org.junit.jupiter.api.Test;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class LiveClientTests {

	@Test
	void aClientThatNoLongerReadsIsDisconnected() throws Exception {
		WebSocketSession session = mock(WebSocketSession.class);
		given(session.getId()).willReturn("slow");
		given(session.isOpen()).willReturn(true);
		CountDownLatch never = new CountDownLatch(1);
		willAnswer((call) -> {
			never.await();
			return null;
		}).given(session).sendMessage(any());
		LiveClient client = new LiveClient(session);

		// One message being sent, a full queue, and one too many
		for (int i = 0; i < LiveClient.MAX_WAITING_MESSAGES + 2; i++) {
			client.send(new TextMessage("{}"));
		}

		verify(session, timeout(2000).atLeastOnce()).close(CloseStatus.SESSION_NOT_RELIABLE);
	}

}
