package org.games7.model;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class Card {
    private String id;
    private String name;
    private String type; // ACTION o MARKET
    private String description;
    private int cost; // Monete da pagare per attivarla, se previsto [cite: 102]
    private String effectIdentifier; // ID che il server usa per eseguire la logica
}