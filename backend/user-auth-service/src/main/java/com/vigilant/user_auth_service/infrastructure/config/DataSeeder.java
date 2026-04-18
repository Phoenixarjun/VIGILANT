package com.vigilant.user_auth_service.infrastructure.config;

import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.Role;
import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.domain.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DataSeeder(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) throws Exception {
        if (userRepository.count() == 0) {
            User defaultAdmin = User.builder()
                    .employeeId("VIG-0000")
                    .firstName("System")
                    .lastName("Admin")
                    .email("admin@vigilant.com")
                    .passwordHash(passwordEncoder.encode("Hello@123"))
                    .role(Role.ADMIN)
                    .accountStatus(AccountStatus.ACTIVE)
                    .requiresPasswordChange(false)
                    .build();

            userRepository.save(defaultAdmin);
            logger.info("Default Admin seeded.");
        }
    }
}