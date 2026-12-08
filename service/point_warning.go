package service

import (
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/dto"

	"github.com/bytedance/gopkg/util/gopool"
)

// checkAndSendPointWarningNotify asynchronously notifies the user when a point
// settlement drops a configured point type's available balance below the
// user's threshold. Users without configured thresholds incur no cost: the
// function returns before spawning a goroutine. Replayed settlements carry no
// BalanceChanges, so they never notify twice.
func checkAndSendPointWarningNotify(relayInfo *relaycommon.RelayInfo, changes []model.PointBalanceChange) {
	if relayInfo == nil || len(changes) == 0 {
		return
	}
	userSetting := relayInfo.UserSetting
	if len(userSetting.PointWarningThresholds) == 0 {
		return
	}
	gopool.Go(func() {
		for _, change := range changes {
			if pointWarningDue(userSetting, change) {
				sendPointWarningNotify(relayInfo.UserId, relayInfo.UserEmail, userSetting, change)
			}
		}
	})
}

// checkAndSendPointWarningNotifyForUser is the task-billing entry point, where
// no RelayInfo is in scope. It loads the user's settings inside the goroutine
// and otherwise shares the crossing logic and rendering with the relay path.
func checkAndSendPointWarningNotifyForUser(userId int, changes []model.PointBalanceChange) {
	if userId <= 0 || len(changes) == 0 {
		return
	}
	gopool.Go(func() {
		user, err := model.GetUserById(userId, false)
		if err != nil {
			return
		}
		userSetting := user.GetSetting()
		if len(userSetting.PointWarningThresholds) == 0 {
			return
		}
		for _, change := range changes {
			if pointWarningDue(userSetting, change) {
				sendPointWarningNotify(userId, user.Email, userSetting, change)
			}
		}
	})
}

// pointWarningDue reports whether a settlement moved an account's available
// points from at-or-above the configured threshold to below it. A balance
// already below the threshold earns nothing more until a top-up lifts it back
// above, so a user gets one reminder per drop.
func pointWarningDue(userSetting dto.UserSetting, change model.PointBalanceChange) bool {
	if userSetting.PointWarningEnabled != nil && !*userSetting.PointWarningEnabled {
		return false
	}
	threshold, ok := userSetting.PointWarningThresholds[strconv.FormatInt(change.PointTypeID, 10)]
	if !ok {
		return false
	}
	return float64(change.Before) >= float64(threshold) && float64(change.After) < float64(threshold)
}

func sendPointWarningNotify(userId int, userEmail string, userSetting dto.UserSetting, change model.PointBalanceChange) {
	typeName, err := model.GetPointTypeName(change.PointTypeID)
	if err != nil {
		// A missing type name must not block the reminder; fall back to the ID.
		typeName = strconv.FormatInt(change.PointTypeID, 10)
	}
	lang := userSetting.Language
	prompt := i18n.Translate(lang, i18n.MsgNotifyPointLowTitle)
	remaining := strconv.FormatInt(change.After, 10)
	content, values := pointWarningContent(lang, userSetting.NotifyType, prompt, typeName, remaining)
	if err := NotifyUser(userId, userEmail, userSetting, dto.NewNotify(dto.NotifyTypeQuotaExceed, prompt, content, values)); err != nil {
		common.SysError(common.LogText("failed to send point warning notify to user %d: %s", userId, err.Error()))
	}
}

// pointWarningContent renders a low-points notice in the user's saved language.
// Bark and Gotify get plain text; email and webhook get HTML with the top-up
// link. values stay in the notify payload for webhook receivers.
func pointWarningContent(lang string, notifyType string, prompt string, pointType string, remaining string) (string, []any) {
	switch notifyType {
	case dto.NotifyTypeBark:
		return i18n.Translate(lang, i18n.MsgNotifyPointLowBark, map[string]any{"Prompt": prompt, "PointType": pointType, "Points": remaining}), []any{prompt, pointType, remaining}
	case dto.NotifyTypeGotify:
		return i18n.Translate(lang, i18n.MsgNotifyPointLowGotify, map[string]any{"Prompt": prompt, "PointType": pointType, "Points": remaining}), []any{prompt, pointType, remaining}
	default:
		topUpLink := PaymentReturnURL("/wallet")
		return i18n.Translate(lang, i18n.MsgNotifyPointLowEmail, map[string]any{"Prompt": prompt, "PointType": pointType, "Points": remaining, "Link": topUpLink}), []any{prompt, pointType, remaining, topUpLink, topUpLink}
	}
}