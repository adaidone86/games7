package org.games7.repository;

import org.games7.model.PlayerState;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;

@Repository
public interface PlayerRepository extends MongoRepository<PlayerState, String> {
    // Spring genera automaticamente la query cercandola per il campo username!
    Optional<PlayerState> findByUsername(String username);
}