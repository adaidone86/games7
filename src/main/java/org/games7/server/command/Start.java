//package org.games7.server.command;
//
//import org.games7.model.PlayerState;
//import org.games7.server.Message;
//
//import java.io.DataOutputStream;
//import java.util.Map;
//
//
//public class Start {
//    private static final int MIN_PLAYERS = 2;
//    private static final int MAX_PLAYERS = 7;
//    public static boolean gameStarted = false;
//
//    public static void handleStartCommand(Map<String, DataOutputStream> clients, String sender) {
//        if (gameStarted) {
//            Message.sendMessage(clients,sender, "SISTEMA: La partita è già in corso!");
//            return;
//        }
//
//        if (clients.size() >= MIN_PLAYERS) {
//            gameStarted = true;
//            Message.sendMessage(clients,sender,"SISTEMA: " + sender + " ha avviato la partita! Ingressi chiusi.");
//
//            // Inizializza ogni giocatore nel DB
//            clients.keySet().forEach(name -> {
//                PlayerState p = PlayerState.builder()
//                        .username(name)
//                        .coins(10)
//                        .settehCount(1)
//                        .inBankruptcy(false)
//                        .build();
//
//                // NOTA: Assicurati che dbManager non sia null!
//                if (dbManager != null) {
//                    dbManager.savePlayer(p);
//                }
//            });
//
//            Message.sendMessage(clients,sender,"SISTEMA: Speculazione avviata! Ogni capitalista ha 10 monete e 1 Setteh™.");
//            Message.sendMessage(clients,sender,"SISTEMA: Digita i comandi di gioco per procedere.");
//        } else {
//            Message.sendMessage(clients,sender, "SISTEMA: Impossibile avviare. Mancano giocatori (Minimo " + MIN_PLAYERS + ").");
//        }
//    }
//}
