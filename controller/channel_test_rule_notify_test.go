package controller

import (
	"testing"

	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/stretchr/testify/assert"
)

func ruleWithNotifyOn(notifyOn string, userIDs ...int) *model.ChannelTestRule {
	return &model.ChannelTestRule{
		ID:            7,
		Name:          "rule-7",
		NotifyOn:      notifyOn,
		NotifyUserIDs: model.IntList(userIDs),
	}
}

func TestChannelTestRuleNotifyEvent(t *testing.T) {
	tests := []struct {
		name        string
		rule        *model.ChannelTestRule
		failed      bool
		disabledNow bool
		enabledNow  bool
		wantEvent   string
		wantOK      bool
	}{
		{
			name:   "nil rule never notifies",
			rule:   nil,
			failed: true,
			wantOK: false,
		},
		{
			name:   "rule without recipients never notifies",
			rule:   ruleWithNotifyOn("every_failure"),
			failed: true,
			wantOK: false,
		},
		{
			name:      "state_change notifies on disable",
			rule:      ruleWithNotifyOn("state_change", 1),
			failed:    true,
			disabledNow: true,
			wantEvent: service.ChannelTestRuleEventFailure,
			wantOK:    true,
		},
		{
			name:      "state_change notifies on recovery",
			rule:      ruleWithNotifyOn("state_change", 1),
			enabledNow: true,
			wantEvent: service.ChannelTestRuleEventRecovery,
			wantOK:    true,
		},
		{
			name:   "state_change stays quiet on failure without status change",
			rule:   ruleWithNotifyOn("state_change", 1),
			failed: true,
			wantOK: false,
		},
		{
			name:   "state_change stays quiet on success",
			rule:   ruleWithNotifyOn("state_change", 1),
			wantOK: false,
		},
		{
			name:      "every_failure notifies on every failure",
			rule:      ruleWithNotifyOn("every_failure", 1),
			failed:    true,
			wantEvent: service.ChannelTestRuleEventFailure,
			wantOK:    true,
		},
		{
			name:   "every_failure stays quiet on success",
			rule:   ruleWithNotifyOn("every_failure", 1),
			wantOK: false,
		},
		{
			name:   "unknown notify_on never notifies",
			rule:   ruleWithNotifyOn("something_else", 1),
			failed: true,
			wantOK: false,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			event, ok := channelTestRuleNotifyEvent(tt.rule, tt.failed, tt.disabledNow, tt.enabledNow)
			assert.Equal(t, tt.wantOK, ok)
			assert.Equal(t, tt.wantEvent, event)
		})
	}
}