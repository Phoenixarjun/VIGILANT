# Build stage
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

# Install maven
RUN apk add --no-cache maven

# Copy pom and source
COPY pom.xml .
COPY src ./src

# Build with maven
RUN mvn dependency:go-offline -B
RUN mvn package -DskipTests -B

# Runtime stage
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Create non-root user
RUN addgroup -g 1000 appgroup && adduser -u 1000 -G appgroup -s /bin/sh -D appuser

# Copy jar from build stage
COPY --from=build /app/target/*.jar app.jar

# Set ownership
RUN chown -R appuser:appgroup /app

USER appuser

# Expose port
EXPOSE 8101

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost:8101/actuator/health || exit 1

# Run application
ENTRYPOINT ["java", "-jar", "app.jar"]