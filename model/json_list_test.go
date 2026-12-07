package model

import (
	"path/filepath"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// 保护契约:json 列的 list 类型 Value() 必须返回 string(或 nil),避免把 Go
// slice 原样交给驱动产生非法 JSON(MySQL 3140 / PG 22P02)。
func TestJSONListValuersReturnString(t *testing.T) {
	intValue, err := IntList{1, 2, 3}.Value()
	require.NoError(t, err)
	str, ok := intValue.(string)
	require.True(t, ok, "Value() must return string, got %T", intValue)
	assert.JSONEq(t, `[1,2,3]`, str)

	strValue, err := StringList{"a", "b"}.Value()
	require.NoError(t, err)
	str, ok = strValue.(string)
	require.True(t, ok, "Value() must return string, got %T", strValue)
	assert.JSONEq(t, `["a","b"]`, str)
}

// 空值仍返回 nil,保持列的 NULL 语义。
func TestJSONListValuersZeroValueIsNil(t *testing.T) {
	var intList IntList
	value, err := intList.Value()
	require.NoError(t, err)
	assert.Nil(t, value)

	var strList StringList
	value, err = strList.Value()
	require.NoError(t, err)
	assert.Nil(t, value)
}

// 保护契约:json 列的 list 类型 Scan 必须同时接受 []byte 与 string——不同
// 驱动/协议模式返回类型不同,静默丢弃 string 会把已有数据清零。
func TestJSONListScannersAcceptStringAndBytes(t *testing.T) {
	toInput := func(kind string, payload string) any {
		if kind == "bytes" {
			return []byte(payload)
		}
		return payload
	}

	for _, kind := range []string{"bytes", "string"} {
		t.Run(kind, func(t *testing.T) {
			var intList IntList
			require.NoError(t, intList.Scan(toInput(kind, `[1,2]`)))
			assert.Equal(t, IntList{1, 2}, intList)

			var strList StringList
			require.NoError(t, strList.Scan(toInput(kind, `["a"]`)))
			assert.Equal(t, StringList{"a"}, strList)
		})
	}
}

// 空列表(nil)Scan 后保持 nil,不 panic。
func TestJSONListScannersNil(t *testing.T) {
	var intList IntList
	require.NoError(t, intList.Scan(nil))
	assert.Nil(t, intList)

	var strList StringList
	require.NoError(t, strList.Scan(nil))
	assert.Nil(t, strList)
}

// 数据库往返:list 类型写入 json 列后读回应保持元素顺序与类型。
func TestJSONListDatabaseRoundTrip(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "json_list.db")), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { require.NoError(t, sqlDB.Close()) })

	const tableName = "json_list_round_trip"
	table := db.Model(&ChannelTestRule{}).Table(tableName).Session(&gorm.Session{})
	require.NoError(t, table.AutoMigrate(&ChannelTestRule{}))
	t.Cleanup(func() { require.NoError(t, db.Migrator().DropTable(tableName)) })

	rule := &ChannelTestRule{
		Name:          "round-trip",
		ChannelIDs:    IntList{1, 2, 3},
		Tags:          StringList{"tag-a", "tag-b"},
		Groups:        StringList{"group-a"},
		ExcludeIDs:    IntList{9},
		NotifyUserIDs: IntList{42},
	}
	require.NoError(t, table.Create(rule).Error)

	var got ChannelTestRule
	require.NoError(t, table.Where("name = ?", "round-trip").First(&got).Error)
	assert.Equal(t, IntList{1, 2, 3}, got.ChannelIDs)
	assert.Equal(t, StringList{"tag-a", "tag-b"}, got.Tags)
	assert.Equal(t, StringList{"group-a"}, got.Groups)
	assert.Equal(t, IntList{9}, got.ExcludeIDs)
	assert.Equal(t, IntList{42}, got.NotifyUserIDs)
}