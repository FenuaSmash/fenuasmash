package com.tao.fenuasmash.registration;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.tao.fenuasmash.common.error.TooManyRequestsException;

/**
 * Stops floods of the public registration form: at most 20 requests from one client IP per
 * hour. Counters live in memory, which is enough for a single instance.
 */
@Component
class RegistrationRequestLimiter {

	static final Duration WINDOW = Duration.ofHours(1);

	static final int MAX_REQUESTS_PER_IP = 20;

	private static final int CLEANUP_THRESHOLD = 10_000;

	private final Map<String, Window> windows = new ConcurrentHashMap<>();

	private final Clock clock;

	@Autowired
	RegistrationRequestLimiter() {
		this(Clock.systemUTC());
	}

	RegistrationRequestLimiter(Clock clock) {
		this.clock = clock;
	}

	/** Counts a request from this IP, or refuses it when the IP sent too many. */
	void acquire(String clientIp) {
		Instant now = clock.instant();
		if (windows.size() > CLEANUP_THRESHOLD) {
			windows.values().removeIf((window) -> window.isExpired(now));
		}
		Window window = windows.compute(clientIp, (ip, current) -> (current == null || current.isExpired(now))
				? new Window(now, 1) : new Window(current.start(), current.count() + 1));
		if (window.count() > MAX_REQUESTS_PER_IP) {
			throw new TooManyRequestsException("TOO_MANY_REGISTRATION_REQUESTS",
					"Too many registrations from this connection, try again later",
					Duration.between(now, window.start().plus(WINDOW)));
		}
	}

	/** For tests: forgets every counter. */
	void reset() {
		windows.clear();
	}

	private record Window(Instant start, int count) {

		boolean isExpired(Instant now) {
			return !now.isBefore(start.plus(WINDOW));
		}

	}

}
