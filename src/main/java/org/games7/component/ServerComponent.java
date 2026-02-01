package org.games7.component;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.games7.model.GameAction;
import org.games7.model.PlayerState;
import org.games7.service.ClientService;
import org.games7.service.DatabaseService;
import org.games7.service.MessageService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.ServerSocket;
import java.net.Socket;

@Slf4j
@Component
@RequiredArgsConstructor
public class ServerComponent {

    // Ora usiamo i Service definitivi
    private final DatabaseService dbService;
    private final ClientService clientService;
    private final MessageService messageService;
    private final ObjectMapper mapper;

    @Value("${game.server.port:12345}")
    private int port;

    @Value("${game.server.token:Segreto123}")
    private String token;

    private boolean gameStarted = false;
    private static final int MIN_PLAYERS = 2;

    @PostConstruct
    public void init() {
        // Popoliamo il DB all'avvio usando il nuovo Service
        dbService.seedCardsFromJson();
        // Avviamo il listener su un Virtual Thread (Java 21+)
        Thread.ofVirtual().start(this::listen);
    }

    private void listen() {
        log.info("[SERVER] In ascolto sulla porta {}", port);
        try (ServerSocket serverSocket = new ServerSocket(port)) {
            while (true) {
                Socket socket = serverSocket.accept();
                Thread.ofVirtual().start(() -> handleClient(socket));
            }
        } catch (IOException e) {
            log.error("[SERVER] Errore critico: {}", e.getMessage());
        }
    }

    private void handleClient(Socket socket) {
        String nickname = null;
        try (var in = new DataInputStream(socket.getInputStream());
             var out = new DataOutputStream(socket.getOutputStream())) {

            // Autenticazione token
            if (!token.equals(in.readUTF())) {
                socket.close();
                return;
            }
            nickname = in.readUTF();

            // Check ingresso
            if (gameStarted || !clientService.addClient(nickname, out)) {
                out.writeUTF("ERRORE: Accesso negato.");
                socket.close();
                return;
            }

            messageService.broadcast("SISTEMA: " + nickname + " è entrato nel mercato!");
            checkStartCondition();

            // Loop ricezione pacchetti
            while (true) {
                String msg = in.readUTF().trim();
                GameAction action = mapper.readValue(msg, GameAction.class);
                handleCommand(nickname, action, msg);
            }

        } catch (IOException e) {
            log.info("Client {} disconnesso.", nickname != null ? nickname : "sconosciuto");
        } finally {
            cleanupClient(nickname);
        }
    }

    private void handleCommand(String nickname, GameAction action, String rawMsg) {
        String cmdKey = action.type().toUpperCase();

        switch (cmdKey) {
            case "START" -> handleStartCommand(nickname);
            case "CARTE" -> handleCarteCommand(nickname);
            case "EXIT"  -> throw new RuntimeException("Uscita client");
            default      -> handleDefaultAction(nickname, rawMsg);
        }
    }

    private void handleStartCommand(String sender) {
        if (gameStarted) {
            messageService.send(sender, "SISTEMA: La partita è già avviata.");
            return;
        }

        if (clientService.getPlayerCount() >= MIN_PLAYERS) {
            gameStarted = true;
            messageService.broadcast("SISTEMA: " + sender + " ha dato il via alle danze!");

            // Salvataggio stato iniziale su MongoDB via Service
            clientService.getClients().keySet().forEach(name -> {
                PlayerState p = PlayerState.builder()
                        .username(name)
                        .coins(10)
                        .settehCount(1)
                        .build();
                dbService.savePlayer(p);
            });

            messageService.broadcast("SISTEMA: Portafogli inizializzati (10 Monete, 1 Setteh™).");
        } else {
            messageService.send(sender, "SISTEMA: Servono almeno " + MIN_PLAYERS + " capitalisti.");
        }
    }

    private void handleCarteCommand(String nickname) {
        var allCards = dbService.getAllCards();
        if (allCards.isEmpty()) {
            messageService.send(nickname, "SISTEMA: Il mazzo è vuoto!");
            return;
        }

        StringBuilder sb = new StringBuilder("--- LISTINO CARTE ---\n");
        allCards.forEach(c -> sb.append(String.format("- %s: %s\n",
                c.get("name"), c.get("description"))));

        messageService.send(nickname, sb.toString());
    }

    private void handleDefaultAction(String nick, String msg) {
        if (gameStarted) {
            messageService.broadcast(nick + ": " + msg);
        } else {
            messageService.send(nick, "SISTEMA: La chat è disabilitata fino allo START.");
        }
    }

    private void checkStartCondition() {
        if (clientService.getPlayerCount() >= MIN_PLAYERS) {
            messageService.broadcast("SISTEMA: Numero legale raggiunto. Qualcuno scriva START per iniziare!");
        }
    }

    private void cleanupClient(String nickname) {
        if (nickname != null) {
            clientService.removeClient(nickname);
            messageService.broadcast("SISTEMA: " + nickname + " ha lasciato l'edificio.");
            if (clientService.getPlayerCount() == 0) {
                gameStarted = false;
                log.info("Server vuoto. Partita resettata.");
            }
        }
    }
}