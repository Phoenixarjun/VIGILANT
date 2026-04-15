# Multi-stage Dockerfile for VIGILANT API Gateway
# Stage 1: Build stage with Maven and Java 21 JDK
FROM eclipse-temurin:21-jdk-alpine AS builder

# Set working directory
WORKDIR /app

# Install Maven and other build dependencies
RUN apk add --no-cache maven bash curl

# Copy Maven wrapper and pom.xml
COPY mvnw .
COPY mvnw.cmd .
COPY .mvn .mvn
COPY pom.xml .

# Copy source code
COPY src ./src

# Build the application with Maven
RUN chmod +x mvnw && \
    ./mvnw clean package -DskipTests -B && \
    mv target/*.jar app.jar

# Stage 2: Runtime stage with Java 21 JRE
FROM eclipse-temurin:21-jre-alpine

# Set working directory
WORKDIR /app

# Install additional runtime dependencies
RUN apk add --no-cache \
    curl \
    && rm -rf /var/cache/apk/*

# Create non-root user and group for security
RUN addgroup -g 1001 appgroup && \
    adduser -u 1001 -G appgroup -D appuser && \
    adduser -u 1002 -G appgroup -D redisuser

# Create log directory
RUN mkdir -p /var/log/vigilant && \
    chown -R appuser:appgroup /var/log/vigilant

# Copy the JAR file from builder stage
COPY --from=builder /app/app.jar app.jar

# Set ownership
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose the gateway port
EXPOSE 8080

# Set JVM options for optimal performance
ENV JAVA_OPTS="-Xms512m -Xmx1024m \
    -XX:+UseG1GC \
    -XX:MaxGCPauseMillis=200 \
    -XX:+ParallelRefProcEnabled \
    -XX:+UnlockExperimentalVMOptions \
    -XX:+UseStringDeduplication \
    -XX:+ExitOnOutOfMemoryError"

# Set gateway specific environment variables
ENV SPRING_PROFILES_ACTIVE=production
ENV SERVER_PORT=8080
ENV JAVA_TOOL_OPTIONS="-Djava.security.egd=file:/dev/./urandom"

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8080/actuator/health || exit 1

# Application entrypoint
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
