package com.vigilant.api_gateway.config;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.data.redis.core.script.RedisScript;

import java.util.List;

@TestConfiguration
public class TestRedisScriptConfig {

    @Bean("redisRequestRateLimiterScript")
    @SuppressWarnings({"unchecked", "rawtypes"})
    public RedisScript<List> redisRequestRateLimiterScript() {
        return org.mockito.Mockito.mock(RedisScript.class);
    }
}
