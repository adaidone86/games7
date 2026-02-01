package org.games7.service;

import lombok.Getter;
import org.springframework.stereotype.Service;

import java.io.DataOutputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Getter
@Service
public class ClientService {

    private final Map<String, DataOutputStream> clients = new ConcurrentHashMap<>();

    private static final int MAX_PLAYERS = 7;

    public boolean addClient(String nickname, DataOutputStream out) {
        if (clients.size() >= MAX_PLAYERS || clients.containsKey(nickname)) {
            return false;
        }
        clients.put(nickname, out);
        return true;
    }

    public void removeClient(String nickname) {
        if (nickname != null) {
            clients.remove(nickname);
        }
    }

    public int getPlayerCount() {
        return clients.size();
    }

    public boolean isFull() {
        return clients.size() >= MAX_PLAYERS;
    }

    public boolean exists(String nickname) {
        return clients.containsKey(nickname);
    }
}