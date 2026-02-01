package org.games7.model;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Map;

public record GameAction(
        @JsonProperty("type") String type,
        @JsonProperty("playerId") String playerId,
        @JsonProperty("params") Map<String, Object> params) {}