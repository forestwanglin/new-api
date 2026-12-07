package model

import (
	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

// ChannelTestRule defines a rule for channel health checks.
// Each rule specifies which channels it applies to (via selectors) and
// how to test them (interval, notification settings).
type ChannelTestRule struct {
	ID   int64  `json:"id" gorm:"primaryKey;autoIncrement"`
	Name string `json:"name" gorm:"type:varchar(128);default:''"`

	// Selectors determine which channels this rule applies to.
	// Empty lists mean "no restriction" (all channels match).
	ChannelIDs IntList    `json:"channel_ids" gorm:"type:json"`
	Tags       StringList `json:"tags" gorm:"type:json"`
	Groups     StringList `json:"groups" gorm:"type:json"`
	ExcludeIDs IntList    `json:"exclude_ids" gorm:"type:json"`

	// Settings control the test behavior.
	Enabled       bool     `json:"enabled" gorm:"default:true"`
	IntervalMin   int      `json:"interval_minutes" gorm:"default:10"`
	NotifyOn      string   `json:"notify_on" gorm:"type:varchar(32);default:'state_change'"`
	NotifyUserIDs IntList  `json:"notify_user_ids" gorm:"type:json"`

	// Optional overrides for test requests.
	TestModel    *string `json:"test_model" gorm:"type:varchar(128)"`
	EndpointType *string `json:"endpoint_type" gorm:"type:varchar(64)"`

	// Metadata.
	Priority  int   `json:"priority" gorm:"default:0"`
	CreatedAt int64 `json:"created_at" gorm:"bigint;index"`
	UpdatedAt int64 `json:"updated_at" gorm:"bigint;index"`
}

// TableName specifies the table name for GORM.
func (ChannelTestRule) TableName() string {
	return "channel_test_rules"
}

// BeforeCreate sets timestamps before creating a rule.
func (r *ChannelTestRule) BeforeCreate(_ *gorm.DB) error {
	now := common.GetTimestamp()
	if r.CreatedAt == 0 {
		r.CreatedAt = now
	}
	r.UpdatedAt = now
	return nil
}

// BeforeUpdate updates the timestamp before updating a rule.
func (r *ChannelTestRule) BeforeUpdate(_ *gorm.DB) error {
	r.UpdatedAt = common.GetTimestamp()
	return nil
}

// GetAllChannelTestRules returns all channel test rules.
func GetAllChannelTestRules() ([]*ChannelTestRule, error) {
	var rules []*ChannelTestRule
	if err := DB.Find(&rules).Error; err != nil {
		return nil, err
	}
	return rules, nil
}

// GetEnabledChannelTestRules returns all enabled channel test rules.
func GetEnabledChannelTestRules() ([]*ChannelTestRule, error) {
	var rules []*ChannelTestRule
	if err := DB.Where("enabled = ?", true).Find(&rules).Error; err != nil {
		return nil, err
	}
	return rules, nil
}

// GetChannelTestRuleByID returns a channel test rule by ID.
func GetChannelTestRuleByID(id int64) (*ChannelTestRule, error) {
	var rule ChannelTestRule
	if err := DB.First(&rule, id).Error; err != nil {
		return nil, err
	}
	return &rule, nil
}

// CreateChannelTestRule creates a new channel test rule.
func CreateChannelTestRule(rule *ChannelTestRule) error {
	return DB.Create(rule).Error
}

// UpdateChannelTestRule updates an existing channel test rule.
func UpdateChannelTestRule(rule *ChannelTestRule) error {
	return DB.Save(rule).Error
}

// DeleteChannelTestRule deletes a channel test rule by ID.
func DeleteChannelTestRule(id int64) error {
	return DB.Delete(&ChannelTestRule{}, id).Error
}

// GetMinIntervalMin returns the minimum interval across all enabled rules.
// If no rules exist, returns the default interval (10 minutes).
func GetMinIntervalMin() int {
	var rules []*ChannelTestRule
	if err := DB.Where("enabled = ?", true).Find(&rules).Error; err != nil {
		return 10 // default
	}
	if len(rules) == 0 {
		return 10 // default
	}
	min := rules[0].IntervalMin
	for _, rule := range rules {
		if rule.IntervalMin < min {
			min = rule.IntervalMin
		}
	}
	if min < 1 {
		min = 1
	}
	return min
}