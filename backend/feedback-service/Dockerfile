# Build stage
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app
COPY . .
RUN ./mvnw clean package -DskipTests

# Run stage
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/feedback-service-0.0.1-SNAPSHOT.jar app.jar

EXPOSE 8105

ENTRYPOINT ["java", "-jar", "app.jar"]
