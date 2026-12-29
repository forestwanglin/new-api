package model

import (
	"os"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

func setupFlowPointsTestDB(t *testing.T, dialect string) *gorm.DB {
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
	db, err := gorm.Open(driver, &gorm.Config{NamingStrategy: schema.NamingStrategy{TablePrefix: "flow_points_test_"}})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	previousDB, previousType := DB, common.MainDatabaseType()
	DB = db
	common.SetMainDatabaseType(common.DatabaseType(dialect))
	initCol()
	t.Cleanup(func() {
		require.NoError(t, db.Migrator().DropTable(&PointCallBilling{}, &User{}, &Token{}, &Channel{}))
		db.Exec("DROP TABLE IF EXISTS channels")
		DB = previousDB
		common.SetMainDatabaseType(previousType)
		initCol()
		require.NoError(t, sqlDB.Close())
	})
	require.NoError(t, db.AutoMigrate(&PointCallBilling{}, &User{}, &Token{}, &Channel{}))
	// fillFlowChannelNames queries the unprefixed "channels" table by name.
	require.NoError(t, db.Exec("CREATE TABLE IF NOT EXISTS channels (id INTEGER PRIMARY KEY, name TEXT)").Error)
	return db
}

func newFlowPointCall(id string, userID, tokenID, channelID int, group, model, state string, createdAt int64, points int64) PointCallBilling {
	return PointCallBilling{
		ID:          id,
		UserID:      userID,
		TokenID:     tokenID,
		ChannelID:   channelID,
		Group:       group,
		Model:       model,
		Rate:        "1",
		Unit:        "1",
		Allocations: "[]",
		Points:      points,
		State:       state,
		CreatedAt:   createdAt,
	}
}

func TestGetFlowPointsData(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			db := setupFlowPointsTestDB(t, dialect)
			start := int64(1700000000)
			end := start + 3600

			require.NoError(t, db.Create(&User{Id: 1, Username: "alice", AffCode: "aff-alice"}).Error)
			require.NoError(t, db.Create(&User{Id: 2, Username: "bob", AffCode: "aff-bob"}).Error)
			require.NoError(t, db.Exec("INSERT INTO channels (id, name) VALUES (1, 'east'), (2, 'west')").Error)
			require.NoError(t, db.Create(&Token{Id: 11, UserId: 1, Key: "sk-1", Name: "primary"}).Error)
			require.NoError(t, db.Create(&Token{Id: 22, UserId: 2, Key: "sk-2", Name: "backup"}).Error)

			rows := []PointCallBilling{
				newFlowPointCall("p1", 1, 11, 1, "vip", "gpt-a", "charged", start*1000, 100),
				newFlowPointCall("p2", 1, 11, 1, "vip", "gpt-a", "charged", end*1000, 50),
				newFlowPointCall("p3", 1, 11, 2, "vip", "gpt-a", "charged", (start+100)*1000, 25),
				newFlowPointCall("p4", 2, 22, 1, "default", "gpt-b", "charged", (start+100)*1000, 70),
				// refunded excluded
				newFlowPointCall("p5", 1, 11, 1, "vip", "gpt-a", "refunded", (start+100)*1000, 999),
				// empty group excluded
				newFlowPointCall("p6", 1, 11, 1, "", "gpt-a", "charged", (start+100)*1000, 999),
				// outside ms range excluded
				newFlowPointCall("p7", 1, 11, 1, "vip", "gpt-a", "charged", (start-1)*1000, 999),
				newFlowPointCall("p8", 1, 11, 1, "vip", "gpt-a", "charged", (end+1)*1000, 999),
			}
			require.NoError(t, db.Create(&rows).Error)

			selfRows, err := GetFlowPointsData(start, end, "", 1, common.RoleCommonUser)
			require.NoError(t, err)
			require.Len(t, selfRows, 1)
			require.Equal(t, 11, selfRows[0].TokenID)
			require.Equal(t, "primary", selfRows[0].TokenName)
			require.Equal(t, "vip", selfRows[0].UseGroup)
			require.Equal(t, "gpt-a", selfRows[0].ModelName)
			require.Equal(t, 3, selfRows[0].Count)
			require.Equal(t, int64(175), selfRows[0].Points)
			require.Equal(t, 0, selfRows[0].ChannelID)

			adminRows, err := GetFlowPointsData(start, end, "alice", 0, common.RoleAdminUser)
			require.NoError(t, err)
			require.Len(t, adminRows, 2)
			require.Equal(t, "alice", adminRows[0].Username)
			require.Equal(t, 1, adminRows[0].UserID)
			require.Equal(t, 1, adminRows[0].ChannelID)
			require.Equal(t, "east", adminRows[0].ChannelName)
			require.Equal(t, int64(150), adminRows[0].Points)
			require.Equal(t, 2, adminRows[1].ChannelID)
			require.Equal(t, "west", adminRows[1].ChannelName)
			require.Equal(t, int64(25), adminRows[1].Points)

			adminAll, err := GetFlowPointsData(start, end, "", 0, common.RoleAdminUser)
			require.NoError(t, err)
			require.Len(t, adminAll, 3)

			adminUnknown, err := GetFlowPointsData(start, end, "nobody", 0, common.RoleAdminUser)
			require.NoError(t, err)
			require.Empty(t, adminUnknown)

			rootRows, err := GetFlowPointsData(start, end, "", 0, common.RoleRootUser)
			require.NoError(t, err)
			require.Len(t, rootRows, 3)
			require.Equal(t, "alice", rootRows[0].Username)
			require.Equal(t, 11, rootRows[0].TokenID)
			require.Equal(t, "primary", rootRows[0].TokenName)
			require.Equal(t, int64(150), rootRows[0].Points)

			emptyRows, err := GetFlowPointsData(end+10000, end+20000, "", 0, common.RoleRootUser)
			require.NoError(t, err)
			require.NotNil(t, emptyRows)
			require.Empty(t, emptyRows)
		})
	}
}
