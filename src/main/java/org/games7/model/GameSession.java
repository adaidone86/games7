package org.games7.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GameSession {
    private String id;
    private String status; // ES: "WAITING", "RUNNING", "FINISHED"

    // Mercato [cite: 25, 26, 51]
    private int currentMarketPrice; // Valore del D6 per il giro [cite: 52]
    private String activeMarketCardId; // ID della carta mercato scoperta [cite: 131]
    private int massettoniaTreasure; // Accumulo monete per la Massetteria [cite: 165]

    // Giocatori [cite: 17, 19]
    private List<PlayerState> players;
    private int currentTurnPlayerIndex; // Indice del giocatore di turno [cite: 49, 50]
    private int actionsLeft; // Solitamente 2 azioni per turno [cite: 57, 60]

    // Mazzi
    private List<String> actionDeck; // Carte rimanenti nel mazzo azione [cite: 18]
    private List<String> marketDeck; // Carte rimanenti nel mazzo mercato [cite: 18]
}