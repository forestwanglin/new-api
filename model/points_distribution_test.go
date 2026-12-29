package model

import (
	"os"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

// setupPointsDistributionTestDB 打开隔离测试库（表前缀隔离），仅迁移 PointCallBilling。
func setupPointsDistributionTestDB(t *testing.T, dialect string) *gorm.DB {
	t.Helper()
	var driver gorm.Dialector
	switch dialect {
	case "sqlite":
		driver = sqlite.Open(":memory:")
	case "mysql":
		dsn := os.Getenv("TEST_MYSQL_DSN")
		if dsn == "" {
			t.Skip("TEST_MYSQL_DSN not configured")
		}
		driver = mysql.Open(dsn)
	case "postgres":
		dsn := os.Getenv("TEST_POSTGRES_DSN")
		if dsn == "" {
			t.Skip("TEST_POSTGRES_DSN not configured")
		}
		driver = postgres.Open(dsn)
	default:
		t.Fatalf("unknown dialect %q", dialect)
	}
	db, err := gorm.Open(driver, &gorm.Config{NamingStrategy: schema.NamingStrategy{TablePrefix: "points_dist_test_"}})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	previousDB, previousType := DB, common.MainDatabaseType()
	DB = db
	common.SetMainDatabaseType(common.DatabaseType(dialect))
	initCol()
	t.Cleanup(func() {
		require.NoError(t, db.Migrator().DropTable(&PointCallBilling{}))
		DB = previousDB
		common.SetMainDatabaseType(previousType)
		initCol()
		require.NoError(t, sqlDB.Close())
	})
	require.NoError(t, db.AutoMigrate(&PointCallBilling{}))
	return db
}

func TestGetPointsDistributionDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			db := setupPointsDistributionTestDB(t, dialect)
			// 小时对齐的起始秒：1699999200 = 472222 * 3600
			start := int64(1699999200)
			end := start + 2*3600

			rows := []PointCallBilling{
				// 第一小时：同一模型两条 charged 应合并求和
				newTestPointCall("p1", 1, 100, "gpt-4", "charged", (start+100)*1000, 100),
				newTestPointCall("p2", 1, 100, "gpt-4", "charged", (start+200)*1000, 50),
				// 第一小时：另一模型
				newTestPointCall("p3", 1, 100, "claude", "charged", (start+300)*1000, 200),
				// 第二小时：同一模型
				newTestPointCall("p4", 1, 100, "gpt-4", "charged", (start+3600+100)*1000, 70),
				// 另一用户
				newTestPointCall("p5", 2, 200, "gpt-4", "charged", (start+100)*1000, 500),
				// refunded 不计入
				newTestPointCall("p6", 1, 100, "gpt-4", "refunded", (start+100)*1000, 999),
				// 空 model 排除
				newTestPointCall("p7", 1, 100, "", "charged", (start+100)*1000, 999),
				// 区间外排除
				newTestPointCall("p8", 1, 100, "gpt-4", "charged", (start-100)*1000, 999),
				newTestPointCall("p9", 1, 100, "gpt-4", "charged", (end+100)*1000, 999),
			}
			require.NoError(t, db.Create(&rows).Error)

			t.Run("all_users", func(t *testing.T) {
				got, err := GetPointsDistribution(0, start, end)
				require.NoError(t, err)
				assert.Equal(t, []PointsDistributionBucket{
					{ModelName: "claude", Bucket: start, Points: 200},
					{ModelName: "gpt-4", Bucket: start, Points: 650},
					{ModelName: "gpt-4", Bucket: start + 3600, Points: 70},
				}, got)
			})

			t.Run("user_1", func(t *testing.T) {
				got, err := GetPointsDistribution(1, start, end)
				require.NoError(t, err)
				assert.Equal(t, []PointsDistributionBucket{
					{ModelName: "claude", Bucket: start, Points: 200},
					{ModelName: "gpt-4", Bucket: start, Points: 150},
					{ModelName: "gpt-4", Bucket: start + 3600, Points: 70},
				}, got)
			})

			t.Run("user_2", func(t *testing.T) {
				got, err := GetPointsDistribution(2, start, end)
				require.NoError(t, err)
				assert.Equal(t, []PointsDistributionBucket{
					{ModelName: "gpt-4", Bucket: start, Points: 500},
				}, got)
			})

			t.Run("empty_range", func(t *testing.T) {
				got, err := GetPointsDistribution(0, end+10000, end+20000)
				require.NoError(t, err)
				assert.Empty(t, got)
			})
		})
	}
}
