package model

import (
	"fmt"

	"github.com/QuantumNous/new-api/common"
)

// PointsDistributionBucket 按小时 + 模型聚合的积分消耗。
// Bucket 为小时起始 Unix 秒；Points 为该小时该模型的积分合计。
type PointsDistributionBucket struct {
	ModelName string `json:"model_name"`
	Bucket    int64  `json:"bucket"`
	Points    int64  `json:"points"`
}

// pointsHourBucketExpr 将毫秒级 created_at 截断为小时起始 Unix 秒。
// MySQL 整数除法结果为浮点，需 FLOOR；其余方言整数除法直接截断。
func pointsHourBucketExpr() string {
	if common.UsingMainDatabase(common.DatabaseTypeMySQL) {
		return "FLOOR(created_at / 3600000) * 3600"
	}
	return "(created_at / 3600000) * 3600"
}

// GetPointsDistribution 聚合 point_call_billing 的积分消耗（仅已计费 charged 调用）。
// userID=0 表示全量；start/end 为 Unix 秒，查询时换算为毫秒区间。
func GetPointsDistribution(userID int, start, end int64) ([]PointsDistributionBucket, error) {
	bucketExpr := pointsHourBucketExpr()
	rows := []PointsDistributionBucket{}
	query := DB.Model(&PointCallBilling{}).
		Select(fmt.Sprintf("model as model_name, %s as bucket, COALESCE(SUM(points), 0) as points", bucketExpr)).
		Where("state = ?", "charged").
		Where("model <> ''").
		Where("created_at >= ? AND created_at <= ?", start*1000, end*1000).
		Group(fmt.Sprintf("model, %s", bucketExpr)).
		Order("bucket ASC, model_name ASC")
	if userID > 0 {
		query = query.Where("user_id = ?", userID)
	}
	err := query.Find(&rows).Error
	return rows, err
}
