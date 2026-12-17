package com.tao.fenuasmash.live;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration(proxyBeanMethods = false)
@EnableWebSocket
class LiveConfig implements WebSocketConfigurer {

	private final LiveSocketHandler handler;

	LiveConfig(LiveSocketHandler handler) {
		this.handler = handler;
	}

	/**
	 * Any origin may connect: the matches are public, and no cookie identifies a visitor. The
	 * default same-origin check would refuse visitors behind a proxy that changes the port or
	 * the scheme.
	 */
	@Override
	public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
		registry.addHandler(handler, "/ws/tournaments/*").addInterceptors(handler).setAllowedOriginPatterns("*");
	}

}
