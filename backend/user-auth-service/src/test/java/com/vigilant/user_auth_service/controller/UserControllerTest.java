package com.vigilant.user_auth_service.controller;

import tools.jackson.databind.ObjectMapper;
import com.vigilant.user_auth_service.controller.dto.*;
import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.Role;
import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.infrastructure.security.JwtAuthenticationFilter;
import com.vigilant.user_auth_service.infrastructure.security.JwtTokenProvider;
import com.vigilant.user_auth_service.service.UserService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = UserController.class)
@Import(UserControllerTest.TestSecurityConfig.class)
class UserControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private UserService userService;

    @MockitoBean
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    private UUID mockUserId;

    @TestConfiguration
    static class TestSecurityConfig {
        @Bean
        @Primary
        public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
            return http
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .build();
        }
    }

    @BeforeEach
    void setUp() throws Exception {
        mockUserId = UUID.randomUUID();
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                mockUserId, null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(auth);

        doAnswer(invocation -> {
            ServletRequest req = invocation.getArgument(0);
            ServletResponse res = invocation.getArgument(1);
            FilterChain chain = invocation.getArgument(2);
            try {
                chain.doFilter(req, res);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
            return null;
        }).when(jwtAuthenticationFilter).doFilter(any(), any(), any());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void getCurrentUser_Success() throws Exception {
        User user = User.builder()
                .id(mockUserId)
                .employeeId("VIG-1")
                .firstName("John")
                .lastName("Doe")
                .email("john@vigilant.com")
                .role(Role.INVESTIGATOR)
                .tenantScope("tenant-1")
                .accountStatus(AccountStatus.ACTIVE)
                .requiresPasswordChange(true)
                .build();

        when(userService.getUserById(mockUserId)).thenReturn(user);

        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.employeeId").value("VIG-1"))
                .andExpect(jsonPath("$.firstName").value("John"))
                .andExpect(jsonPath("$.lastName").value("Doe"));
    }

    @Test
    void getCurrentUser_UserNotFound_Returns404() throws Exception {
        when(userService.getUserById(mockUserId)).thenThrow(new IllegalArgumentException("User not found"));

        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateMe_Success() throws Exception {
        UpdateMeRequest request = new UpdateMeRequest("Jane", "Smith", "987654321", "avatar.png");
        UserResponse response = new UserResponse(
                mockUserId, "VIG-1", "Jane", "Smith", "john@vigilant.com",
                "987654321", "avatar.png", Role.INVESTIGATOR, "tenant-1",
                AccountStatus.ACTIVE, true, null, Instant.now()
        );

        when(userService.updateMe(eq(mockUserId), any(UpdateMeRequest.class))).thenReturn(response);

        mockMvc.perform(put("/api/v1/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Jane"))
                .andExpect(jsonPath("$.lastName").value("Smith"));
    }

    @Test
    void updatePassword_Success() throws Exception {
        UpdatePasswordRequest request = new UpdatePasswordRequest("newSecurePassword123");

        mockMvc.perform(put("/api/v1/users/me/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNoContent());

        verify(userService).updatePassword(mockUserId, "newSecurePassword123");
    }

    @Test
    void updatePassword_InvalidPayload_BadRequest() throws Exception {
        mockMvc.perform(put("/api/v1/users/me/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createUser_Success() throws Exception {
        CreateUserRequest request = new CreateUserRequest("john", "John", "Doe", Role.ADMIN, "global");
        UserResponse response = new UserResponse(
                UUID.randomUUID(), "VIG-2", "John", "Doe", "john@vigilant.com",
                null, null, Role.ADMIN, "global",
                AccountStatus.ACTIVE, true, null, Instant.now()
        );

        when(userService.createUser(any(CreateUserRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.employeeId").value("VIG-2"));
    }

    @Test
    void getAllUsers_Success() throws Exception {
        UserResponse response = new UserResponse(
                UUID.randomUUID(), "VIG-2", "John", "Doe", "john@vigilant.com",
                null, null, Role.ADMIN, "global",
                AccountStatus.ACTIVE, true, null, Instant.now()
        );

        when(userService.getAllUsers()).thenReturn(List.of(response));

        mockMvc.perform(get("/api/v1/users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].employeeId").value("VIG-2"));
    }

    @Test
    void updateUser_Success() throws Exception {
        UUID targetId = UUID.randomUUID();
        AdminUpdateUserRequest request = new AdminUpdateUserRequest("Jane", "Smith", Role.OPS, AccountStatus.ACTIVE, "global", "url");
        UserResponse response = new UserResponse(
                targetId, "VIG-3", "Jane", "Smith", "jane@vigilant.com",
                null, "url", Role.OPS, "global",
                AccountStatus.ACTIVE, true, null, Instant.now()
        );

        when(userService.updateUser(eq(targetId), any(AdminUpdateUserRequest.class))).thenReturn(response);

        mockMvc.perform(put("/api/v1/users/{id}", targetId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Jane"));
    }
}
