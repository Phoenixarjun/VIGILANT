package utils

import (
	"encoding/json"
	"os"

	"github.com/vigilant/rules-engine/internal/domain"
)

func LoadRules(filename string) (domain.RulesByCategory, error) {
	data, err := os.ReadFile(filename)
	if err != nil {
		return nil, err
	}

	var rules []domain.Rule
	if err := json.Unmarshal(data, &rules); err != nil {
		return nil, err
	}

	rulesByCategory := make(domain.RulesByCategory)
	for _, rule := range rules {
		rulesByCategory[rule.Category] = append(rulesByCategory[rule.Category], rule)
	}

	return rulesByCategory, nil
}
