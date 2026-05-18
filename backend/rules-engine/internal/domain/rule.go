package domain

import "encoding/json"

type RulesByTenant map[string][]Rule
type RulesByCategory map[string][]Rule

type Rule struct {
	ID            string `json:"id" gorm:"primaryKey;size:50"`
	TenantID      string `json:"tenant_id" gorm:"column:tenant_id;size:100;not null;index;default:'global'"`
	Name          string `json:"name" gorm:"size:255;not null"`
	Category      string `json:"category" gorm:"size:100;not null"`
	ConditionJSON string `json:"condition_json" gorm:"column:condition_json;type:text;not null"`
	ScoreModifier int    `json:"score_modifier" gorm:"column:score_modifier;not null;default:0"`
	Action        Action `json:"action" gorm:"type:int;not null;default:0"`
	IsActive      bool   `json:"is_active" gorm:"column:is_active;not null;default:true"`
	Description   string `json:"description" gorm:"size:500"`
}

func (Rule) TableName() string {
	return "rules"
}

func (r *Rule) Condition() (*Condition, error) {
	var c Condition
	if err := json.Unmarshal([]byte(r.ConditionJSON), &c); err != nil {
		return nil, err
	}
	return &c, nil
}

type Condition struct {
	Field    string      `json:"field"`
	Operator string      `json:"operator"`
	Value    interface{} `json:"value"`
}

type Severity int
type Action int

const (
	SeverityLow      Severity = 0
	SeverityMedium   Severity = 1
	SeverityHigh     Severity = 2
	SeverityCritical Severity = 3
)

const (
	ActionAllow     Action = 0
	ActionChallenge Action = 1
	ActionReview    Action = 2
	ActionBlock     Action = 3
)

func (a Action) IsBlock() bool {
	return a == ActionBlock
}
