package org.games7.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.DataOutputStream;
import java.io.IOException;

@Service
@Slf4j
@RequiredArgsConstructor
public class MessageService {

    // Cambiato da ClientManager a ClientService per riflettere il nuovo componente Spring
    private final ClientService clientService;

    /**
     * Invia un messaggio privato a un singolo giocatore.
     */
    public void send(String nickname, String message) {
        if (nickname == null) return;

        DataOutputStream out = clientService.getClients().get(nickname);
        if (out != null) {
            try {
                out.writeUTF(message);
            } catch (IOException e) {
                log.error("Errore nell'invio del messaggio a {}: {}", nickname, e.getMessage());
                // Opzionale: potresti chiamare clientService.removeClient(nickname) qui
                // se l'errore indica che il socket è rotto.
            }
        } else {
            log.warn("Tentativo di invio messaggio a client inesistente: {}", nickname);
        }
    }

    /**
     * Invia un messaggio a tutti i giocatori connessi (Broadcast).
     */
    public void broadcast(String message) {
        log.info("[BROADCAST] {}", message);

        // Prendiamo la mappa dal service dei client
        var clients = clientService.getClients();

        if (clients.isEmpty()) {
            log.debug("Broadcast annullato: nessun client connesso.");
            return;
        }

        clients.forEach((nick, out) -> {
            try {
                out.writeUTF(message);
            } catch (IOException e) {
                log.warn("Impossibile inviare broadcast a {}: {}", nick, e.getMessage());
            }
        });
    }
}