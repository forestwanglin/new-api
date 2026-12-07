package model

import (
	"database/sql/driver"

	"github.com/QuantumNous/new-api/common"
)

// IntList 是一个以 JSON 数组形式存储于 json 列的整数集合。
// 直接暴露 []int 会让 GORM 把 Go slice 原样交给驱动,产生非法 JSON
// (MySQL 报 3140 Invalid JSON text)。实现 driver.Valuer / sql.Scanner
// 后,写入时序列化为合法 JSON string,读取时兼容 []byte 与 string 两种
// 驱动返回类型。
type IntList []int

// Value 实现 driver.Valuer 接口,用于数据库写入。
// 必须返回 string 而非 []byte:PG simple protocol 下 []byte 参数按 bytea
// 编码,写 json 列会触发 SQLSTATE 22P02。
func (l IntList) Value() (driver.Value, error) {
	if l == nil {
		return nil, nil
	}
	b, err := common.Marshal(l)
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

// Scan 实现 sql.Scanner 接口,兼容不同驱动返回的类型。
func (l *IntList) Scan(value any) error {
	bytesValue := jsonScanBytes(value)
	if len(bytesValue) == 0 {
		*l = nil
		return nil
	}
	return common.Unmarshal(bytesValue, l)
}

// StringList 是一个以 JSON 数组形式存储于 json 列的字符串集合。
// 与 IntList 同理,避免裸 []string 交给驱动产生非法 JSON。
type StringList []string

// Value 实现 driver.Valuer 接口,用于数据库写入。
func (l StringList) Value() (driver.Value, error) {
	if l == nil {
		return nil, nil
	}
	b, err := common.Marshal(l)
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

// Scan 实现 sql.Scanner 接口,兼容不同驱动返回的类型。
func (l *StringList) Scan(value any) error {
	bytesValue := jsonScanBytes(value)
	if len(bytesValue) == 0 {
		*l = nil
		return nil
	}
	return common.Unmarshal(bytesValue, l)
}