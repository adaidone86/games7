package org.games7.model;

import lombok.Builder;
import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
@Builder
public class PlayerState {
    private String username;
    private int coins;           // Inizia con 10 [cite: 46]
    private int settehCount;     // Inizia con 1 [cite: 45]
    private List<String> hand;   // IDs delle 3 carte azione [cite: 44, 67]
    private boolean isMarket;    // Se il giocatore è il Mercato [cite: 30]
    private Map<String, String> shares; // Quote possedute (49% o 50%) [cite: 90-92]
    private boolean inBankruptcy; // [cite: 81-82]
}