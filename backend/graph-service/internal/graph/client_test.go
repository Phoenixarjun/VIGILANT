package graph

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestClient_InvalidURI(t *testing.T) {
	cfg := Config{
		URI: "invalid-uri-scheme://127.0.0.1",
	}
	_, err := NewClient(context.Background(), cfg)
	assert.Error(t, err)
}
