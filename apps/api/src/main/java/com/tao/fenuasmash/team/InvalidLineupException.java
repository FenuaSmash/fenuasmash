package com.tao.fenuasmash.team;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.tao.fenuasmash.common.error.ApiException;

/** A line-up breaks the team rules: every issue is listed, so that all can be fixed at once. */
class InvalidLineupException extends ApiException {

	private final List<LineupIssue> issues;

	InvalidLineupException(List<LineupIssue> issues) {
		super(HttpStatus.BAD_REQUEST, "INVALID_LINEUP", "The line-up breaks " + issues.size() + " rule(s)");
		this.issues = List.copyOf(issues);
	}

	@Override
	public Map<String, Object> getProperties() {
		return Map.of("issues", issues);
	}

}
