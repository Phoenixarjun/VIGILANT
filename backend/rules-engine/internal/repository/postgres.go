package repository

import (
	"log"

	"github.com/vigilant/rules-engine/internal/domain"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type RuleRepository struct {
	db *gorm.DB
}

func NewRuleRepository(dsn string) (*RuleRepository, error) {
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Warn),
	})
	if err != nil {
		return nil, err
	}

	if err := db.AutoMigrate(&domain.Rule{}); err != nil {
		return nil, err
	}

	return &RuleRepository{db: db}, nil
}

func (r *RuleRepository) LoadAllRules() (domain.RulesByTenant, error) {
	var rules []domain.Rule
	result := r.db.Where("is_active = ?", true).Order("category ASC").Find(&rules)
	if result.Error != nil {
		return nil, result.Error
	}

	rulesByTenant := make(domain.RulesByTenant)
	for _, rule := range rules {
		tenant := rule.TenantID
		rulesByTenant[tenant] = append(rulesByTenant[tenant], rule)
	}

	log.Printf("repository: loaded %d active rules across %d tenants", len(rules), len(rulesByTenant))
	return rulesByTenant, nil
}

func (r *RuleRepository) DB() *gorm.DB {
	return r.db
}
