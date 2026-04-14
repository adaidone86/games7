package org.games7;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.games7.model.GameAction;

import java.io.*;
import java.net.*;
import java.util.Map;
import java.util.Scanner;

public class GameClient {
    private static final ObjectMapper mapper = new ObjectMapper();
//Prova per commit su git
    public static void main(String[] args) {
        String indirizzoIp = "127.0.0.1";
//        String indirizzoIp = "10.132.93.86";
        Scanner scanner = new Scanner(System.in);

        // 1. Chiedi il Nickname prima di connetterti
        System.out.print("Benvenuto in SETTEH™. Inserisci il tuo Nickname: ");
        String nickname = scanner.nextLine();

        try (var socket = new Socket(indirizzoIp, 12345);
             var out = new DataOutputStream(socket.getOutputStream());
             var in = new DataInputStream(socket.getInputStream())) {

            // 2. Auth - Invio Password
            out.writeUTF("Segreto123");
            out.writeUTF(nickname);

            // 3. Invio Nickname al Server tramite un oggetto GameAction (JSON)
            // Così il server può creare il PlayerState su MongoDB usando questo nome
            GameAction joinAction = new GameAction("JOIN_GAME", nickname, Map.of());
            out.writeUTF(mapper.writeValueAsString(joinAction));

            System.out.println("[SISTEMA] Connesso come " + nickname + ". In attesa del turno...");

            // Thread per ricevere messaggi/aggiornamenti dal server
            Thread.ofVirtual().start(() -> {
                try {
                    while (true) {
                        System.out.println("\n" + in.readUTF());
                    }
                } catch (IOException e) {
                    System.out.println("\n[SISTEMA] Connessione chiusa dal server.");
                }
            });


            while (true) {
                String input = scanner.nextLine();
                // Trasformiamo l'input testuale in un oggetto GameAction
                // Esempio semplice: se scrivi START_TURN, crea l'azione corrispondente
                GameAction action = new GameAction(input.toUpperCase(), nickname, Map.of("amount", 5));
                out.writeUTF(mapper.writeValueAsString(action));
            }

        } catch (IOException e) {
            System.err.println("Impossibile connettersi al server: " + e.getMessage());
        }
    }
}