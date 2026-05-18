# Build stage
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

# Install maven
RUN apk add --no-cache maven

# Copy ONLY the pom.xml first
COPY pom.xml .
# Download all dependencies
RUN mvn dependency:go-offline -B

# NOW copy the source code
COPY src ./src
# Build the jar
RUN mvn package -DskipTests -B

# Runtime stage
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Install curl for health check
RUN apk add --no-cache curl

# Create non-root user
RUN addgroup -g 1000 appgroup && adduser -u 1000 -G appgroup -s /bin/sh -D appuser

# Copy jar from build stage
COPY --from=build /app/target/*.jar app.jar

# Set ownership
RUN chown -R appuser:appgroup /app

USER appuser

ENV JAVA_OPTS="-Xms128m -Xmx256m"

# Expose port
EXPOSE 8083

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:8083/actuator/health || exit 1

# Run application
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
