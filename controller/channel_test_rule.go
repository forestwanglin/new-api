package controller

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"

	"github.com/gin-gonic/gin"
)

// GetAllChannelTestRules handles GET /api/channel_test_rule
func GetAllChannelTestRules(c *gin.Context) {
	rules, err := model.GetAllChannelTestRules()
	if err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    rules,
	})
}

// GetChannelTestRule handles GET /api/channel_test_rule/:id
func GetChannelTestRule(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	rule, err := model.GetChannelTestRuleByID(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    rule,
	})
}

// CreateChannelTestRule handles POST /api/channel_test_rule
func CreateChannelTestRule(c *gin.Context) {
	var rule model.ChannelTestRule
	if err := c.ShouldBindJSON(&rule); err != nil {
		common.ApiError(c, err)
		return
	}
	rule.ID = 0 // Ensure ID is set to 0 for creation
	rule.Priority = 0 // Default priority
	if rule.IntervalMin <= 0 {
		rule.IntervalMin = 10 // Default interval
	}
	if rule.NotifyOn == "" {
		rule.NotifyOn = "state_change"
	}
	if err := model.CreateChannelTestRule(&rule); err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    rule,
	})
}

// UpdateChannelTestRule handles PUT /api/channel_test_rule/:id
func UpdateChannelTestRule(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	existing, err := model.GetChannelTestRuleByID(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	var rule model.ChannelTestRule
	if err := c.ShouldBindJSON(&rule); err != nil {
		common.ApiError(c, err)
		return
	}
	rule.ID = existing.ID
	if err := model.UpdateChannelTestRule(&rule); err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    rule,
	})
}

// DeleteChannelTestRule handles DELETE /api/channel_test_rule/:id
func DeleteChannelTestRule(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if err := model.DeleteChannelTestRule(id); err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
	})
}

// TestChannelRule handles POST /api/channel_test_rule/test
// This triggers a channel test for the rule's target channels.
func TestChannelRule(c *gin.Context) {
	var rule model.ChannelTestRule
	if err := c.ShouldBindJSON(&rule); err != nil {
		common.ApiError(c, err)
		return
	}
	if rule.ChannelIDs == nil || len(rule.ChannelIDs) == 0 {
		common.ApiError(c, fmt.Errorf("no channels selected for test"))
		return
	}
	// Create a test task and enqueue it
	task, created, err := service.EnqueueSystemTask(model.SystemTaskTypeChannelTest, channelTestTaskPayload{
		Mode:      "automatic",
		ChannelIDs: rule.ChannelIDs,
	})
	if err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data": gin.H{
			"task_id":  task.TaskID,
			"status":   task.Status,
			"created":  created,
		},
	})
}