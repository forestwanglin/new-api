package router

import (
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestCustomSubscriptionAdminOrder(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.AutoMigrate(&model.CustomSubscriptionPlan{}, &model.CustomSubscriptionOrder{}, &model.CustomUserSubscription{}, &model.CustomUserSubscriptionState{}, &model.CustomSubscriptionEvent{}, &model.TopUp{}, &model.PointType{}, &model.PointAccount{}, &model.PointTransaction{}, &model.PointLedger{}, &model.User{}, &model.UserSession{}, &model.UserAccessToken{}, &model.AuditLog{}, &model.Option{}))
	require.NoError(t, db.AutoMigrate(&model.InvitationControl{}, &model.InvitationBinding{}, &model.InvitationCampaign{}, &model.InvitationCampaignVersion{}, &model.InvitationCampaignActivation{}, &model.InvitationCampaignTier{}, &model.InvitationQualification{}, &model.InvitationReward{}, &model.InvitationRewardEvent{}, &model.InvitationRefundOperation{}))
	require.NoError(t, db.Create(&model.InvitationControl{Id: 1}).Error)
	oldDB, oldLogDB, oldType, oldRedis, oldSecret := model.DB, model.LOG_DB, common.MainDatabaseType(), common.RedisEnabled, common.SessionSecret
	oldPayAddress, oldID, oldKey, oldCallback, oldServer, oldPrice := operation_setting.PayAddress, operation_setting.EpayId, operation_setting.EpayKey, operation_setting.CustomCallbackAddress, system_setting.ServerAddress, operation_setting.Price
	oldMethods := operation_setting.PayMethods
	oldSettings := *operation_setting.GetPaymentSetting()
	oldSecure, oldCritical := common.SessionCookieSecure, common.CriticalRateLimitEnable
	oldQuota := common.QuotaPerUnit
	model.DB, model.LOG_DB = db, db
	common.SetMainDatabaseType(common.DatabaseTypeSQLite)
	common.RedisEnabled = false
	common.SessionSecret = "admin-order-test"
	common.SessionCookieSecure = false
	common.CriticalRateLimitEnable = false
	operation_setting.PayAddress = "https://payment.example.com"
	operation_setting.EpayId = "merchant-test"
	operation_setting.EpayKey = "test-key"
	operation_setting.CustomCallbackAddress = "https://merchant.example.com"
	system_setting.ServerAddress = "https://merchant.example.com"
	operation_setting.Price = 1
	common.QuotaPerUnit = 100
	operation_setting.PayMethods = []map[string]string{{"type": "wxpay", "name": "WeChat Pay"}, {"type": "alipay", "name": "Alipay"}}
	*operation_setting.GetPaymentSetting() = operation_setting.PaymentSetting{ComplianceConfirmed: true, ComplianceTermsVersion: operation_setting.CurrentComplianceTermsVersion}
	t.Cleanup(func() {
		model.DB, model.LOG_DB = oldDB, oldLogDB
		common.SetMainDatabaseType(oldType)
		common.RedisEnabled = oldRedis
		common.SessionSecret = oldSecret
		operation_setting.PayAddress, operation_setting.EpayId, operation_setting.EpayKey, operation_setting.CustomCallbackAddress, system_setting.ServerAddress, operation_setting.Price = oldPayAddress, oldID, oldKey, oldCallback, oldServer, oldPrice
		operation_setting.PayMethods = oldMethods
		*operation_setting.GetPaymentSetting() = oldSettings
		common.SessionCookieSecure = oldSecure
		common.CriticalRateLimitEnable = oldCritical
		common.QuotaPerUnit = oldQuota
		require.NoError(t, sqlDB.Close())
	})
	tokens := map[int]string{}
	ids := map[int]int{}
	for _, role := range []int{common.RoleCommonUser, common.RoleAdminUser, common.RoleRootUser} {
		user := model.User{Username: fmt.Sprintf("admin-order-%d", role), Password: "placeholder", Role: role, Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: fmt.Sprintf("admin-order-%d", role)}
		require.NoError(t, db.Create(&user).Error)
		bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "admin-order-test")
		require.NoError(t, err)
		tokens[role] = bundle.AccessToken
		ids[role] = user.Id
	}
	target := model.User{Username: "grant-target", Password: "placeholder", Role: common.RoleCommonUser, Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: "grant-target"}
	require.NoError(t, db.Create(&target).Error)
	targetID := target.Id
	rootPAT := model.AccessTokenPrefix + strings.Repeat("p", 43)
	pat := &model.UserAccessToken{Name: "root PAT", TokenHash: model.AccessTokenFingerprint(rootPAT), TokenHint: model.AccessTokenHint(rootPAT)}
	require.NoError(t, pat.SetScopes([]string{"wallet:read", "wallet:write"}))
	require.NoError(t, model.CreateUserAccessToken(ids[common.RoleRootUser], pat, service.AccessTokenMaxPerUser))
	pointType := model.PointType{Code: "GENERAL", Name: "General points"}
	require.NoError(t, db.Create(&pointType).Error)
	plan := model.CustomSubscriptionPlan{Code: "admin-order", Title: "Enabled", BillingCycle: "month", DurationMonths: 1, Currency: "CNY", PriceAmountMinor: 2900, PaidPoints: 29000, PaidPointTypeId: pointType.Id, BonusPoints: 0, BenefitsJson: "[]", Enabled: true, Version: 1}
	require.NoError(t, db.Create(&plan).Error)
	disabled := plan
	disabled.Id = 0
	disabled.Code = "admin-order-disabled"
	disabled.Enabled = false
	require.NoError(t, db.Create(&disabled).Error)
	engine := gin.New()
	SetApiRouter(engine)
	request := func(method, path, body, token, origin string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)
		return w
	}
	parse := func(w *httptest.ResponseRecorder) pointAdminResponse {
		t.Helper()
		require.Equal(t, 200, w.Code, w.Body.String())
		var result pointAdminResponse
		require.NoError(t, common.Unmarshal(w.Body.Bytes(), &result))
		return result
	}
	const endpoint = "/api/custom_subscription/admin/orders"
	orderBody := func(userID int, planID int64, version int, requestID, amount string) string {
		amountField := ""
		if amount != "" {
			amountField = fmt.Sprintf(`,"amount":%q`, amount)
		}
		return fmt.Sprintf(`{"plan_id":"%d","plan_version":"%d","payment_method":"alipay","request_id":%q,"user_id":"%d"%s}`, planID, version, requestID, userID, amountField)
	}
	// Authentication and role gating.
	assert.Equal(t, 401, request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-auth-1", ""), "", "").Code)
	assert.Equal(t, 403, request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-auth-2", ""), tokens[common.RoleCommonUser], "").Code)
	assert.Equal(t, 403, request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-auth-3", ""), tokens[common.RoleAdminUser], "").Code)
	assert.Equal(t, 403, request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-auth-4", ""), rootPAT, "").Code)
	common.SessionCookieSecure = true
	assert.Equal(t, 403, request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-auth-5", ""), tokens[common.RoleRootUser], "https://evil.example").Code)
	common.SessionCookieSecure = false
	root := tokens[common.RoleRootUser]
	// Strict DTO: unknown fields, null values and missing required fields fail.
	for _, invalid := range []string{
		strings.Replace(orderBody(targetID, plan.Id, 1, "request-dto-1", ""), `"user_id":"`+fmt.Sprint(target.Id)+`"`, `"user_id":null`, 1),
		strings.Replace(orderBody(targetID, plan.Id, 1, "request-dto-2", "0.01"), `"amount":"0.01"`, `"amount":null`, 1),
		orderBody(targetID, plan.Id, 1, "request-dto-3", "") + `{}`,
		fmt.Sprintf(`{"plan_id":"%d","plan_version":"1","payment_method":"alipay","request_id":"request-dto-4","user_id":"%d","operator":"x"}`, plan.Id, target.Id),
		fmt.Sprintf(`{"plan_version":"1","payment_method":"alipay","request_id":"request-dto-5","user_id":"%d"}`, target.Id),
	} {
		assert.False(t, parse(request("POST", endpoint, invalid, root, "")).Success, invalid)
	}
	// Invalid amounts: negative, more than two decimals, above the cap and zero.
	for i, amount := range []string{"-1", "1.234", "1000000.01", "0", "0.00", "abc"} {
		assert.False(t, parse(request("POST", endpoint, orderBody(targetID, plan.Id, 1, fmt.Sprintf("request-amount-%d", i), amount), root, "")).Success, amount)
	}
	// A nonexistent target user fails without creating an order.
	assert.False(t, parse(request("POST", endpoint, orderBody(999999, plan.Id, 1, "request-missing-user", "0.01"), root, "")).Success)
	var orders int64
	require.NoError(t, db.Model(&model.CustomSubscriptionOrder{}).Count(&orders).Error)
	assert.Zero(t, orders)
	// Successful override checkout: the order carries the overridden amount and
	// the payment intent uses it.
	created := parse(request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-grant-1", "0.01"), root, ""))
	require.True(t, created.Success, created.Message)
	var payment struct {
		TradeNo string            `json:"trade_no"`
		URL     string            `json:"url"`
		Params  map[string]string `json:"params"`
	}
	require.NoError(t, common.Unmarshal(created.Data, &payment))
	assert.Equal(t, "https://payment.example.com/submit.php", payment.URL)
	assert.Equal(t, "0.01", payment.Params["money"])
	var saved model.CustomSubscriptionOrder
	require.NoError(t, db.First(&saved, "trade_no = ?", payment.TradeNo).Error)
	assert.EqualValues(t, 1, saved.AmountDueMinor)
	assert.EqualValues(t, 2900, saved.QuotaToCredit)
	assert.EqualValues(t, targetID, saved.UserId)
	// Replay with the same amount returns the existing order; a different amount conflicts.
	replay := parse(request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-grant-1", "0.01"), root, ""))
	require.True(t, replay.Success, replay.Message)
	var replayData map[string]any
	require.NoError(t, common.Unmarshal(replay.Data, &replayData))
	assert.Equal(t, payment.TradeNo, replayData["trade_no"])
	assert.False(t, parse(request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-grant-1", "0.02"), root, "")).Success)
	// Omitted amount falls back to the plan price; disabled plans remain orderable.
	planPrice := parse(request("POST", endpoint, orderBody(targetID, plan.Id, 1, "request-grant-2", ""), root, ""))
	require.True(t, planPrice.Success, planPrice.Message)
	var planPriceData map[string]any
	require.NoError(t, common.Unmarshal(planPrice.Data, &planPriceData))
	var planPriceOrder model.CustomSubscriptionOrder
	require.NoError(t, db.First(&planPriceOrder, "trade_no = ?", planPriceData["trade_no"]).Error)
	assert.EqualValues(t, plan.PriceAmountMinor, planPriceOrder.AmountDueMinor)
	grantDisabled := parse(request("POST", endpoint, orderBody(targetID, disabled.Id, 1, "request-grant-3", "5.00"), root, ""))
	require.True(t, grantDisabled.Success, grantDisabled.Message)
	var disabledData map[string]any
	require.NoError(t, common.Unmarshal(grantDisabled.Data, &disabledData))
	var disabledOrder model.CustomSubscriptionOrder
	require.NoError(t, db.First(&disabledOrder, "trade_no = ?", disabledData["trade_no"]).Error)
	assert.EqualValues(t, 500, disabledOrder.AmountDueMinor)
	// The user-side endpoint still refuses disabled plans and overrides.
	assert.False(t, parse(request("POST", "/api/custom_subscription/orders", fmt.Sprintf(`{"plan_id":"%d","plan_version":"1","payment_method":"alipay","request_id":"request-user-1"}`, disabled.Id), tokens[common.RoleCommonUser], "")).Success)
	require.NoError(t, db.Model(&model.CustomSubscriptionOrder{}).Count(&orders).Error)
	assert.EqualValues(t, 3, orders)
}
