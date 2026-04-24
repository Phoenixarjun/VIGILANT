package domain

type RulesByCategory map[string][]Rule

type Rule struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Category    string    `json:"category"`
	Condition   Condition `json:"condition"`
	Severity    Severity  `json:"severity"`
	Action      Action    `json:"action"`
	Description string    `json:"description"`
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

func (s Severity) Score() int {
	switch s {
	case SeverityLow:
		return 10
	case SeverityMedium:
		return 25
	case SeverityHigh:
		return 50
	case SeverityCritical:
		return 100
	default:
		return 0
	}
}

func (a Action) IsBlock() bool {
	return a == ActionBlock
}
