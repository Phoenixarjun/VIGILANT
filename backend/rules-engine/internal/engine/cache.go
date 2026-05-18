package engine

import (
	"context"
	"log"
	"sync"

	"github.com/redis/go-redis/v9"
	"github.com/vigilant/rules-engine/internal/domain"
)

type RuleCache struct {
	mu    sync.RWMutex
	rules domain.RulesByTenant
}

func NewRuleCache() *RuleCache {
	return &RuleCache{
		rules: make(domain.RulesByTenant),
	}
}

func (c *RuleCache) Get(tenantID string) []domain.Rule {
	c.mu.RLock()
	defer c.mu.RUnlock()

	if rules, ok := c.rules[tenantID]; ok {
		return rules
	}
	if rules, ok := c.rules["global"]; ok {
		return rules
	}
	return nil
}

func (c *RuleCache) Replace(rules domain.RulesByTenant) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.rules = rules
	log.Printf("cache: replaced with %d tenant groups", len(rules))
}

func (c *RuleCache) StartPubSub(ctx context.Context, redisURL, channel string, repo interface {
	LoadAllRules() (domain.RulesByTenant, error)
}) {
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		log.Printf("cache: invalid redis URL %s: %v", redisURL, err)
		return
	}
	rdb := redis.NewClient(opts)

	pubsub := rdb.Subscribe(ctx, channel)
	defer pubsub.Close()

	_, err = pubsub.Receive(ctx)
	if err != nil {
		log.Printf("cache: failed to subscribe to %s: %v", channel, err)
		return
	}

	log.Printf("cache: listening on Redis channel '%s' for hot-reload", channel)

	ch := pubsub.Channel()
	for {
		select {
		case <-ctx.Done():
			log.Println("cache: PubSub listener stopped")
			return
		case msg := <-ch:
			log.Printf("cache: received reload signal on '%s': %s", channel, msg.Payload)
			rules, err := repo.LoadAllRules()
			if err != nil {
				log.Printf("cache: failed to reload rules: %v", err)
				continue
			}
			c.Replace(rules)
			log.Printf("cache: hot-reload complete — %d tenant groups updated", len(rules))
		}
	}
}
