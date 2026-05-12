package com.vigilant.audit_service.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.elasticsearch.client.ClientConfiguration;
import org.springframework.data.elasticsearch.client.elc.ElasticsearchConfiguration;
import org.springframework.data.elasticsearch.support.HttpHeaders;
import org.springframework.lang.NonNull;

@Configuration
public class ElasticsearchConfig extends ElasticsearchConfiguration {

    @Value("${spring.elasticsearch.uris:localhost:9200}")
    private String esUri;

    @Override
    @NonNull
    public ClientConfiguration clientConfiguration() {
        // Strip http:// and https:// as connectedTo() does not accept them
        String strippedUri = esUri.replace("http://", "").replace("https://", "");

        HttpHeaders headers = new HttpHeaders();
        headers.add("Accept", "application/vnd.elasticsearch+json;compatible-with=8");
        headers.add("Content-Type", "application/vnd.elasticsearch+json;compatible-with=8");

        return ClientConfiguration.builder()
                .connectedTo(strippedUri)
                .withDefaultHeaders(headers)
                .build();
    }
}
