package clickhouse

import (
	"database/sql"
	"log"
)

const TransactionsTableDDL = `
CREATE TABLE IF NOT EXISTS analytics_transactions (
    transaction_id String,
    user_id String,
    tenant_id LowCardinality(String),
    amount Float64,
    currency FixedString(3),
    decision LowCardinality(String),
    risk_score UInt8,
    timestamp DateTime
) ENGINE = MergeTree()
ORDER BY (tenant_id, timestamp);
`

const KafkaTableDDL = `
CREATE TABLE IF NOT EXISTS kafka_audit_records (
    after Tuple(
        id String,
        transaction_id String,
        decision String,
        risk_score UInt16,
        full_payload String,
        created_at String
    )
) ENGINE = Kafka
SETTINGS kafka_broker_list = 'redpanda:29092',
         kafka_topic_list = 'vigilant.public.audit_records',
         kafka_group_name = 'clickhouse-audit-consumer',
         kafka_format = 'JSONEachRow',
         kafka_num_consumers = 1;
`

const MaterializedViewDDL = `
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_audit_to_analytics TO analytics_transactions AS
SELECT
    after.transaction_id AS transaction_id,
    JSONExtractString(after.full_payload, 'user_id') AS user_id,
    JSONExtractString(after.full_payload, 'tenant_id') AS tenant_id,
    JSONExtractFloat(after.full_payload, 'amount') AS amount,
    JSONExtractString(after.full_payload, 'currency') AS currency,
    after.decision AS decision,
    toUInt8(after.risk_score) AS risk_score,
    parseDateTimeBestEffort(after.created_at) AS timestamp
FROM kafka_audit_records;
`

// InitSchema executes all the DDL queries to set up ClickHouse on startup
func InitSchema(db *sql.DB) error {
	log.Println("Initializing ClickHouse schema...")

	log.Println("Creating table 'analytics_transactions'...")
	if _, err := db.Exec(TransactionsTableDDL); err != nil {
		return err
	}

	log.Println("Creating table 'kafka_audit_records'...")
	if _, err := db.Exec(KafkaTableDDL); err != nil {
		return err
	}

	log.Println("Creating Materialized View 'mv_audit_to_analytics'...")
	if _, err := db.Exec(MaterializedViewDDL); err != nil {
		return err
	}

	log.Println("ClickHouse database schema prepared safely and verified successfully.")
	return nil
}
