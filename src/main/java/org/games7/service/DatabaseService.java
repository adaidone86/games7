package org.games7.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.Document;
import org.games7.model.PlayerState;
import org.games7.repository.PlayerRepository;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.util.List;
import java.util.Map;

@Service
@Slf4j
@RequiredArgsConstructor
public class DatabaseService {

    private final PlayerRepository playerRepository;
    private final MongoTemplate mongoTemplate; // Sostituisce MongoDatabase/Collection manuale
    private final ObjectMapper mapper;

    // --- GESTIONE GIOCATORI ---

    public PlayerState getPlayer(String username) {
        return playerRepository.findByUsername(username).orElse(null);
    }

    public void savePlayer(PlayerState player) {
        playerRepository.save(player); // Spring gestisce l'upsert automaticamente
    }

    // --- GESTIONE CARTE ---

    public List<Document> getAllCards() {
        return mongoTemplate.findAll(Document.class, "cards");
    }

    public void seedCardsFromJson() {
        try {
            // Uso del ClassLoader per caricare il file dalle risorse (metodo corretto in Spring)
            InputStream is = getClass().getResourceAsStream("/cards.json");
            if (is == null) {
                log.error("File cards.json non trovato nelle risorse!");
                return;
            }

            List<Map<String, Object>> cards = mapper.readValue(is, new TypeReference<>() {});
            int nuoveInserite = 0;

            for (Map<String, Object> cardMap : cards) {
                String cardId = (String) cardMap.get("id");

                // Query rapida usando MongoTemplate
                Query query = new Query(Criteria.where("id").is(cardId));
                boolean exists = mongoTemplate.exists(query, "cards");

                if (!exists) {
                    mongoTemplate.insert(cardMap, "cards");
                    nuoveInserite++;
                }
            }

            log.info("[DB] Sincronizzazione completata: {} nuove carte. Totale: {}",
                    nuoveInserite, mongoTemplate.count(new Query(), "cards"));

        } catch (Exception e) {
            log.error("[DB] Errore caricamento carte: {}", e.getMessage());
        }
    }
}