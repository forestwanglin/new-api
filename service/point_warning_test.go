package service

import (
	"testing"

	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relaykit/dto"

	"github.com/stretchr/testify/assert"
)

func boolPtr(b bool) *bool { return &b }

func TestPointWarningDue(t *testing.T) {
	setting := func(thresholds map[string]int64) dto.UserSetting {
		return dto.UserSetting{PointWarningThresholds: thresholds}
	}
	thresholds := map[string]int64{"1": 100, "2": 0}

	cases := []struct {
		name   string
		setting dto.UserSetting
		change model.PointBalanceChange
		want   bool
	}{
		{"crosses threshold", setting(thresholds), model.PointBalanceChange{PointTypeID: 1, Before: 150, After: 50}, true},
		{"before equals threshold still crosses", setting(thresholds), model.PointBalanceChange{PointTypeID: 1, Before: 100, After: 0}, true},
		{"after equals threshold does not cross", setting(thresholds), model.PointBalanceChange{PointTypeID: 1, Before: 200, After: 100}, false},
		{"already below threshold does not cross", setting(thresholds), model.PointBalanceChange{PointTypeID: 1, Before: 50, After: 10}, false},
		{"balance rising does not cross", setting(thresholds), model.PointBalanceChange{PointTypeID: 1, Before: 10, After: 500}, false},
		{"unconfigured type does not cross", setting(thresholds), model.PointBalanceChange{PointTypeID: 99, Before: 150, After: 50}, false},
		{"zero threshold crosses into negative", setting(thresholds), model.PointBalanceChange{PointTypeID: 2, Before: 5, After: -1}, true},
		{"zero threshold at zero does not cross", setting(thresholds), model.PointBalanceChange{PointTypeID: 2, Before: 10, After: 0}, false},
		{"no thresholds configured", setting(nil), model.PointBalanceChange{PointTypeID: 1, Before: 150, After: 50}, false},
		{"master switch off suppresses reminder", dto.UserSetting{PointWarningThresholds: thresholds, PointWarningEnabled: boolPtr(false)}, model.PointBalanceChange{PointTypeID: 1, Before: 150, After: 50}, false},
		{"master switch on keeps reminder", dto.UserSetting{PointWarningThresholds: thresholds, PointWarningEnabled: boolPtr(true)}, model.PointBalanceChange{PointTypeID: 1, Before: 150, After: 50}, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, pointWarningDue(tc.setting, tc.change))
		})
	}
}

func TestCheckAndSendPointWarningNotifyGuards(t *testing.T) {
	// These paths must not panic and must not require a database or notifier.
	checkAndSendPointWarningNotify(nil, []model.PointBalanceChange{{PointTypeID: 1, Before: 10, After: 1}})
	checkAndSendPointWarningNotify(&relaycommon.RelayInfo{}, nil)
	// A user without configured thresholds returns before spawning work.
	checkAndSendPointWarningNotify(&relaycommon.RelayInfo{}, []model.PointBalanceChange{{PointTypeID: 1, Before: 10, After: 1}})
}