package com.vigilant.user_auth_service.domain.repository;

import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.Role;
import com.vigilant.user_auth_service.domain.model.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
class UserRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Test
    void testQueries() {
        User user = User.builder()
                .employeeId("VIG-8888")
                .firstName("John")
                .lastName("Doe")
                .email("john@vigilant.com")
                .passwordHash("pass")
                .role(Role.INVESTIGATOR)
                .tenantScope("global")
                .accountStatus(AccountStatus.ACTIVE)
                .requiresPasswordChange(true)
                .build();

        User saved = userRepository.save(user);
        assertNotNull(saved.getId());

        // findByEmail
        Optional<User> found = userRepository.findByEmail("john@vigilant.com");
        assertTrue(found.isPresent());
        assertEquals("VIG-8888", found.get().getEmployeeId());

        // existsByEmail
        assertTrue(userRepository.existsByEmail("john@vigilant.com"));
        assertFalse(userRepository.existsByEmail("wrong@vigilant.com"));

        // existsByEmployeeId
        assertTrue(userRepository.existsByEmployeeId("VIG-8888"));
        assertFalse(userRepository.existsByEmployeeId("VIG-0000"));
    }
}
