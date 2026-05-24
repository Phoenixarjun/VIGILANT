package com.vigilant.user_auth_service.infrastructure.security;

import com.vigilant.user_auth_service.domain.model.Role;
import com.vigilant.user_auth_service.domain.model.User;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

import java.io.IOException;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SecurityComponentTest {

    private JwtTokenProvider jwtTokenProvider;

    @Mock
    private HttpServletRequest httpServletRequest;

    @Mock
    private HttpServletResponse httpServletResponse;

    @Mock
    private FilterChain filterChain;

    @BeforeEach
    void setUp() {
        jwtTokenProvider = new JwtTokenProvider();
        ReflectionTestUtils.setField(jwtTokenProvider, "secret", "mySecretKeyMustBeVeryLongToSatisfyHS256Requirement!");
        ReflectionTestUtils.setField(jwtTokenProvider, "expirationMs", 3600000L);
        SecurityContextHolder.clearContext();
    }

    @Test
    void testTokenProvider_HappyPath() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .email("john@vigilant.com")
                .role(Role.ADMIN)
                .build();

        String token = jwtTokenProvider.generateToken(user);
        assertNotNull(token);

        assertTrue(jwtTokenProvider.isTokenValid(token));
        assertEquals(userId, jwtTokenProvider.extractUserId(token));
        assertEquals("john@vigilant.com", jwtTokenProvider.extractEmail(token));
        assertEquals(Role.ADMIN, jwtTokenProvider.extractRole(token));
    }

    @Test
    void testTokenProvider_InvalidToken() {
        assertFalse(jwtTokenProvider.isTokenValid("malformedToken"));
    }

    @Test
    void testJwtAuthenticationFilter_MissingHeader() throws ServletException, IOException {
        when(httpServletRequest.getHeader("Authorization")).thenReturn(null);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtTokenProvider);

        filter.doFilterInternal(httpServletRequest, httpServletResponse, filterChain);

        verify(filterChain).doFilter(httpServletRequest, httpServletResponse);
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void testJwtAuthenticationFilter_WrongHeaderPrefix() throws ServletException, IOException {
        when(httpServletRequest.getHeader("Authorization")).thenReturn("Basic user:pass");
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtTokenProvider);

        filter.doFilterInternal(httpServletRequest, httpServletResponse, filterChain);

        verify(filterChain).doFilter(httpServletRequest, httpServletResponse);
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void testJwtAuthenticationFilter_ValidToken() throws ServletException, IOException {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .email("john@vigilant.com")
                .role(Role.ADMIN)
                .build();
        String token = jwtTokenProvider.generateToken(user);

        when(httpServletRequest.getHeader("Authorization")).thenReturn("Bearer " + token);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtTokenProvider);

        filter.doFilterInternal(httpServletRequest, httpServletResponse, filterChain);

        verify(filterChain).doFilter(httpServletRequest, httpServletResponse);
        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
        assertEquals(userId, SecurityContextHolder.getContext().getAuthentication().getPrincipal());
    }

    @Test
    void testJwtAuthenticationFilter_InvalidToken() throws ServletException, IOException {
        when(httpServletRequest.getHeader("Authorization")).thenReturn("Bearer invalidToken");
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwtTokenProvider);

        filter.doFilterInternal(httpServletRequest, httpServletResponse, filterChain);

        verify(filterChain).doFilter(httpServletRequest, httpServletResponse);
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void testSecurityConfig() {
        SecurityConfig config = new SecurityConfig(new JwtAuthenticationFilter(jwtTokenProvider));
        assertNotNull(config.passwordEncoder());

        CorsConfigurationSource source = config.corsConfigurationSource();
        assertNotNull(source);
    }
}
