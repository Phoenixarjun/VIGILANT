package com.vigilant.api_gateway.config;

import org.junit.jupiter.api.Test;

class GatewayConfigTest {

    @Test
    void constructor_InitializesWithoutError() {
        GatewayConfig config = new GatewayConfig("2.0.0", "api-gateway");
        org.assertj.core.api.Assertions.assertThat(config).isNotNull();
    }
}
