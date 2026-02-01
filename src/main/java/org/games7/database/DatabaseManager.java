package org.games7.database;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.MongoDatabase;
import com.mongodb.client.model.ReplaceOptions;
import org.bson.Document;
import org.games7.model.PlayerState;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static com.mongodb.client.model.Filters.eq;


public class DatabaseManager {
    private static final ObjectMapper mapper = new ObjectMapper();
    private final MongoCollection<PlayerState> playerCollection;
    private final MongoCollection<Document> cardCollection;

    public DatabaseManager(MongoDatabase db) {
        // Usiamo i POJO per mappare direttamente la classe PlayerState che abbiamo creato
        this.playerCollection = db.getCollection("players", PlayerState.class);
        this.cardCollection = db.getCollection("games");
    }

    // Recupera lo stato di un giocatore (monete, setteh, ecc.)
    public PlayerState getPlayer(String id) {
        return playerCollection.find(eq("username", id)).first();
    }

    // Salva o aggiorna il giocatore dopo un'azione (es. pagamento tasse)
    public void savePlayer(PlayerState player) {
        playerCollection.replaceOne(eq("username", player.getUsername()), player, new ReplaceOptions().upsert(true));
    }


    // Nel tuo DatabaseManager
    public List<Document> getAllCards() {
        return cardCollection.find().into(new ArrayList<>());
    }


    // Dentro DatabaseManager
    public void seedCardsFromJson() {
        try {
            // 1. Verifica esistenza file
            Path path = Paths.get("src/main/resources/cards.json");
            if (!Files.exists(path)) {
                System.err.println("[ERRORE] File cards.json non trovato!");
                return;
            }

            byte[] jsonData = Files.readAllBytes(path);
            List<Map<String, Object>> cards = mapper.readValue(jsonData,
                    new TypeReference<List<Map<String, Object>>>() {});

            int nuoveInserite = 0;

            // 2. Controllo e inserimento incrementale
            for (Map<String, Object> cardMap : cards) {
                String cardId = (String) cardMap.get("id");

                // Verifica se l'ID esiste già
                Document existing = cardCollection.find(new Document("id", cardId)).first();

                if (existing == null) {
                    cardCollection.insertOne(new Document(cardMap));
                    nuoveInserite++;
                }
            }

            // 3. Log finale con statistiche
            long totalOnDb = cardCollection.countDocuments();

            if (nuoveInserite > 0) {
                System.out.println("[DB] Sincronizzazione completata: " + nuoveInserite + " nuove carte aggiunte.");
            }

            System.out.println("[DB] Totale carte presenti nel database: " + totalOnDb);

        } catch (Exception e) {
            System.err.println("[ERRORE] Caricamento carte fallito: " + e.getMessage());
        }
    }
}