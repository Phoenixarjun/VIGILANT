package com.vigilant.user_auth_service.service.impl;

import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.domain.repository.UserRepository;
import com.vigilant.user_auth_service.service.TokenProvider;
import com.vigilant.user_auth_service.service.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceImplTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private TokenProvider tokenProvider;

    @Mock
    private UserService userService;

    @InjectMocks
    private AuthServiceImpl authService;

    @Test
    void login_EmailNotFound_ThrowsBadCredentialsException() {
        when(userRepository.findByEmail("wrong@vigilant.com")).thenReturn(Optional.empty());

        assertThrows(BadCredentialsException.class, () -> authService.login("wrong@vigilant.com", "password"));
    }

    @Test
    void login_PasswordIncorrect_ThrowsBadCredentialsException() {
        User user = User.builder().email("john@vigilant.com").passwordHash("hashedPass").build();
        when(userRepository.findByEmail("john@vigilant.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrongPass", "hashedPass")).thenReturn(false);

        assertThrows(BadCredentialsException.class, () -> authService.login("john@vigilant.com", "wrongPass"));
    }

    @Test
    void login_Successful_ReturnsToken() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).email("john@vigilant.com").passwordHash("hashedPass").build();
        when(userRepository.findByEmail("john@vigilant.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("correctPass", "hashedPass")).thenReturn(true);
        when(tokenProvider.generateToken(user)).thenReturn("mockedToken");

        String token = authService.login("john@vigilant.com", "correctPass");

        assertEquals("mockedToken", token);
        verify(userService).updateLastLogin(userId);
    }
}
