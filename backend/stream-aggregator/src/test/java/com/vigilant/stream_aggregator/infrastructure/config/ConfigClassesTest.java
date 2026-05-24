package com.vigilant.stream_aggregator.infrastructure.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.lettuce.core.resource.ClientResources;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.kafka.config.ConcurrentKafkaListenerContainerFactory;
import org.springframework.kafka.core.ConsumerFactory;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ConfigClassesTest {

    @Test
    void testAppConfig() {
        AppConfig config = new AppConfig();
        ObjectMapper mapper = config.objectMapper();
        assertNotNull(mapper);
    }

    @Test
    void testKafkaConsumerConfig() {
        KafkaConsumerConfig config = new KafkaConsumerConfig();
        ReflectionTestUtils.setField(config, "bootstrapServers", "localhost:9092");

        ConsumerFactory<String, String> factory = config.consumerFactory();
        assertNotNull(factory);

        ConcurrentKafkaListenerContainerFactory<String, String> listenerFactory =
                config.batchKafkaListenerContainerFactory();
        assertNotNull(listenerFactory);
    }

    @Test
    void testRedisConfig() {
        RedisConfig config = new RedisConfig();
        ReflectionTestUtils.setField(config, "host", "localhost");
        ReflectionTestUtils.setField(config, "port", 6379);

        ClientResources clientResources = config.clientResources();
        assertNotNull(clientResources);

        LettuceConnectionFactory connectionFactory = config.redisConnectionFactory(clientResources);
        assertNotNull(connectionFactory);

        RedisTemplate<String, String> template = config.redisTemplate(connectionFactory);
        assertNotNull(template);

        clientResources.shutdown();
    }
}
