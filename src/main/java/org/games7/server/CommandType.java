//package org.games7.server;
//import lombok.Getter;
//import org.games7.GameServer;
//
//import java.util.function.BiConsumer;
//import org.games7.server.command.Start;
//
//public enum CommandType {
//    START("START", Start::handleStartCommand),
//    SAVE("SAVE", GameServer::handleSaveCommand),
//    CARTE("CARTE", GameServer::handleCarteCommand);
//
//    @Getter
//    private final String key;
//    private final BiConsumer<String, String> handler; // Accetta Nickname e (opzionale) Parametri
//
//    CommandType(String key, BiConsumer<String, String> handler) {
//        this.key = key;
//        this.handler = handler;
//    }
//
//    public void execute(String nickname, String params) {
//        handler.accept(nickname, params);
//    }
//}