package com.vigilant.user_auth_service.service.impl;

import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.domain.repository.UserRepository;
import com.vigilant.user_auth_service.service.AuthService;
import com.vigilant.user_auth_service.service.TokenProvider;
import com.vigilant.user_auth_service.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenProvider tokenProvider;
    private final UserService userService;

    @Override
    public String login(String email, String password) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid credentials");
        }

        userService.updateLastLogin(user.getId());

        return tokenProvider.generateToken(user);
    }
}