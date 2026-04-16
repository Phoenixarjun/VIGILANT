package com.vigilant.user_auth_service.service;

import com.vigilant.user_auth_service.domain.model.User;
import java.util.UUID;

public interface UserService {
    User getUserById(UUID userId);
}