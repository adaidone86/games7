package org.games7.server;

import java.io.DataOutputStream;
import java.io.IOException;
import java.util.Map;

public class Message {
    public static void sendMessage(Map<String, DataOutputStream> clients, String nickname, String message) {
        try {
            DataOutputStream out = clients.get(nickname);
            if (out != null) out.writeUTF(message);
        } catch (IOException ignored) {
        }
    }
}
