FROM golang:1.23-alpine AS builder

RUN apk add --no-cache gcc musl-dev

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -o graph-service -ldflags '-s -w' ./cmd/main.go

FROM scratch

COPY --from=builder /app/graph-service /graph-service

EXPOSE 8085

ENTRYPOINT ["/graph-service"]