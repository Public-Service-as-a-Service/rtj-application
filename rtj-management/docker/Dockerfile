# syntax=docker/dockerfile:1
# ---- build stage: compile the bootable fat jar from source ----
# Required for source-based builders (Dokploy/CI) that clone the repo without a pre-built target/.
FROM maven:3.9-eclipse-temurin-25 AS build
# Bygg från repots rot, eftersom förbundens filer ligger där:
#   docker build -f rtj-management/docker/Dockerfile .
WORKDIR /build/rtj-management
COPY forbund /build/forbund
COPY rtj-management .
# Tests skipped for the image build; run `mvn clean verify` separately in CI.
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp clean package -Dmaven.test.skip=true

# ---- runtime stage ----
FROM eclipse-temurin:25-jre
WORKDIR /app

RUN useradd -u 10001 -r -s /usr/sbin/nologin appuser

COPY --from=build /build/rtj-management/target/api-service-rtj-management-*.jar /app/app.jar

RUN chown -R appuser:appuser /app
USER appuser

ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:InitialRAMPercentage=25 -XX:+ExitOnOutOfMemoryError"

EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/app.jar"]
