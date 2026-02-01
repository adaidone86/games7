package org.games7;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SettehServerApplication {
    public static void main(String[] args) {
        SpringApplication.run(SettehServerApplication.class, args);

        // Questo impedisce al main di uscire subito
        try {
            Thread.currentThread().join();
        } catch (InterruptedException e) {
            e.printStackTrace();
        }
    }
}