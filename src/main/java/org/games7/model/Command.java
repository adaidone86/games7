package org.games7.model;

public interface Command {
    void execute(String nickname, GameAction action);
}