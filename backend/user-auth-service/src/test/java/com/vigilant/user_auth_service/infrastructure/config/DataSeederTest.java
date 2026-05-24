package com.vigilant.user_auth_service.infrastructure.config;

import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.domain.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DataSeederTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private DataSeeder dataSeeder;

    @Test
    void run_AdminExists_UpdatesPasswordHash() throws Exception {
        User admin = User.builder().email("admin@vigilant.com").build();
        when(userRepository.findByEmail("admin@vigilant.com")).thenReturn(Optional.of(admin));
        when(passwordEncoder.encode("Hello@123")).thenReturn("updatedHash");

        dataSeeder.run();

        verify(userRepository).save(admin);
        verify(passwordEncoder).encode("Hello@123");
    }

    @Test
    void run_AdminDoesNotExist_SeedsNewAdmin() throws Exception {
        when(userRepository.findByEmail("admin@vigilant.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("Hello@123")).thenReturn("newHash");

        dataSeeder.run();

        verify(userRepository).save(any(User.class));
        verify(passwordEncoder).encode("Hello@123");
    }
}
