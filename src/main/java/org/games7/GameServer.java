package org.games7;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.bson.Document;
import org.games7.database.DatabaseManager;
import org.games7.model.Command;
import org.games7.model.GameAction;
import org.games7.model.PlayerState;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class GameServer {

    private static final int MIN_PLAYERS = 2;
    private static final int MAX_PLAYERS = 7;
    private static boolean gameStarted = false;

    public static DatabaseManager dbManager; // Assicurati di inizializzarlo nel main
    private static final int PORT = 12345;
    private static final String TOKEN = "Segreto123";

    // Ora usiamo il Nickname (String) come chiave invece dell'IP
    private static final Map<String, DataOutputStream> clients = new ConcurrentHashMap<>();
    private static final ObjectMapper mapper = new ObjectMapper();

    public static void main(String[] args) throws IOException {
        var mongoClient = com.mongodb.client.MongoClients.create("mongodb://localhost:27017");
        var database = mongoClient.getDatabase("setteh_db");
        dbManager = new DatabaseManager(database);

        // 2. Caricamento Carte (Popolamento iniziale)
        dbManager.seedCardsFromJson();

        System.out.println("[SERVER] In ascolto sulla porta " + PORT);
        try (var serverSocket = new ServerSocket(PORT)) {
            while (true) {
                Socket socket = serverSocket.accept();
                Thread.ofVirtual().start(() -> handleClient(socket));
            }
        }
    }

    private static void handleClient(Socket socket) {
        String nickname = null;
        try (var in = new DataInputStream(socket.getInputStream());
             var out = new DataOutputStream(socket.getOutputStream())) {

            // 1. Auth & Nickname
            if (!TOKEN.equals(in.readUTF())) { socket.close(); return; }
            nickname = in.readUTF();

            if (gameStarted || clients.containsKey(nickname) || clients.size() >= MAX_PLAYERS) {
                out.writeUTF("ERRORE: Accesso negato.");
                socket.close(); return;
            }

            clients.put(nickname, out);
            broadcast("SISTEMA: " + nickname + " è entrato!");
            checkStartCondition();

            // 2. Loop dei Comandi Automatizzato
            boolean connected = true;
            while (connected) {
                String msg = in.readUTF().trim();
                GameAction action = mapper.readValue(msg, GameAction.class);
                String cmdKey = action.type().toUpperCase();

                if (cmdKey.equals("EXIT")) {
                    connected = false;
                } else if (commands.containsKey(cmdKey)) {
                    // Esecuzione automatica del comando registrato
                    commands.get(cmdKey).execute(nickname, action);
                } else {
                    handleDefaultAction(nickname, msg);
                }
            }

        } catch (IOException e) {
            System.out.println("Disconnessione: " + e.getMessage());
        } finally {
            cleanupClient(nickname);
        }
    }

    private static void handleDefaultAction(String nickname, String rawMessage) {
        if (gameStarted) {
            // Se la partita è in corso, ogni messaggio non riconosciuto
            // come comando tecnico viene trattato come chat.
            broadcast(nickname + ": " + rawMessage);
        } else {
            // Se la partita non è iniziata, informiamo l'utente che
            // deve aspettare o usare START.
            sendMessage(nickname, "SISTEMA: Comando non riconosciuto o partita non ancora avviata.");
        }
    }

    private static final Map<String, Command> commands = new HashMap<>();

    static {
        commands.put("START", (nick, act) -> handleStartCommand(nick));
        commands.put("SAVE", (nick, act) -> handleSaveCommand(nick));
        commands.put("CARTE", (nick, act) -> handleCarteCommand(nick));
        // EXIT lo gestiamo nel loop per via della variabile 'connected'
    }

    private static void checkStartCondition() {
        if (clients.size() >= MIN_PLAYERS) {
            broadcast("SISTEMA: Raggiunto il numero minimo di giocatori! Qualcuno scriva 'START' per iniziare.");
        }
    }
    private static void handleCarteCommand(String nickname) {
        List<Document> allCards = dbManager.getAllCards();
        String lista = allCards.stream()
                .map(c -> String.format("[%s] %s: %s",
                        c.getString("type"),
                        c.getString("name"),
                        c.getString("description")))
                .reduce("", (a, b) -> a + "\n" + b);

        sendMessage(nickname, "--- MAZZO SETTEH™ ---\n" + lista);
    }

    private static void tryStartGame(String sender) {
        if (clients.size() >= MIN_PLAYERS) {
            gameStarted = true;
            broadcast("SISTEMA: " + sender + " ha avviato la partita! Inizializzazione mazzi e risorse...");
            initializeGame();
        } else {
            broadcast("SISTEMA: Impossibile avviare. Servono almeno " + MIN_PLAYERS + " giocatori.");
        }
    }

    private static void initializeGame() {
        // Qui chiamerai il dbManager per creare i PlayerState su MongoDB
        // E caricherai le carte mercato/azione dal mazzo
        broadcast("SISTEMA: La speculazione ha inizio. Ogni giocatore riceve 10 monete e 1 Setteh™.");
    }

    private static void broadcast(String message) {
        System.out.println(message);
        clients.values().forEach(out -> {
            try {
                out.writeUTF(message);
            } catch (IOException ignored) {
            }
        });
    }

    private static void handleStartCommand(String sender) {
        if (gameStarted) {
            sendMessage(sender, "SISTEMA: La partita è già in corso!");
            return;
        }

        if (clients.size() >= MIN_PLAYERS) {
            gameStarted = true;
            broadcast("SISTEMA: " + sender + " ha avviato la partita! Ingressi chiusi.");

            // Inizializza ogni giocatore nel DB
            clients.keySet().forEach(name -> {
                PlayerState p = PlayerState.builder()
                        .username(name)
                        .coins(10)
                        .settehCount(1)
                        .inBankruptcy(false)
                        .build();

                // NOTA: Assicurati che dbManager non sia null!
                if (dbManager != null) {
                    dbManager.savePlayer(p);
                }
            });

            broadcast("SISTEMA: Speculazione avviata! Ogni capitalista ha 10 monete e 1 Setteh™.");
            broadcast("SISTEMA: Digita i comandi di gioco per procedere.");
        } else {
            sendMessage(sender, "SISTEMA: Impossibile avviare. Mancano giocatori (Minimo " + MIN_PLAYERS + ").");
        }
    }

    private static void handleSaveCommand(String sender) {
        if (gameStarted) {
            // Qui crei un oggetto GameSession con i dati attuali del server
            // e lo passi al dbManager
            broadcast("SISTEMA: Partita salvata da " + sender + ".");
        } else {
            sendMessage(sender, "SISTEMA: Nulla da salvare, la partita non è iniziata.");
        }
    }

    private static void sendMessage(String nickname, String message) {
        try {
            DataOutputStream out = clients.get(nickname);
            if (out != null) out.writeUTF(message);
        } catch (IOException ignored) {
        }
    }

    private static void cleanupClient(String nickname) {
        if (nickname != null) {
            clients.remove(nickname);
            broadcast("SISTEMA: " + nickname + " ha lasciato la partita.");

            // Se il server rimane vuoto, resettiamo lo stato
            if (clients.isEmpty()) {
                gameStarted = false;
                System.out.println("[SERVER] Partita resettata per assenza di giocatori.");
            }
        }
    }
}