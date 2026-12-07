package service

import (
	"github.com/QuantumNous/new-api/model"
)

// ResolveChannelRules resolves which rule applies to each channel.
// For each channel, it finds the highest-priority matching rule.
// Returns a map of channel ID to the matched rule (nil if no rule matches).
func ResolveChannelRules(channels []*model.Channel, rules []*model.ChannelTestRule) map[int]*model.ChannelTestRule {
	if len(rules) == 0 || len(channels) == 0 {
		return nil
	}

	// Build rule ID -> rule mapping for quick lookup
	ruleMap := make(map[int]*model.ChannelTestRule, len(rules))
	for _, rule := range rules {
		ruleMap[int(rule.ID)] = rule
	}

	// Sort rules by priority (higher number = higher priority)
	// If priorities are equal, later rules take precedence (stable sort)
	sortedRules := make([]*model.ChannelTestRule, len(rules))
	copy(sortedRules, rules)
	sortRulesByPriority(sortedRules)

	result := make(map[int]*model.ChannelTestRule, len(channels))
	for _, channel := range channels {
		if channel == nil {
			continue
		}
		// Find the highest priority rule that matches this channel
		for _, rule := range sortedRules {
			if ruleAppliesToChannel(rule, channel) {
				result[channel.Id] = rule
				break // highest priority match found
			}
		}
		// If no rule matches, channel stays nil (uses global default)
	}

	return result
}

// sortRulesByPriority sorts rules by priority in descending order.
// Higher priority numbers take precedence. If priorities are equal,
// rules later in the list take precedence (stable sort).
func sortRulesByPriority(rules []*model.ChannelTestRule) {
	// Simple bubble sort (stable, and rule lists are typically small)
	for i := 1; i < len(rules); i++ {
		for j := i; j > 0 && rules[j-1].Priority < rules[j].Priority; j-- {
			rules[j-1], rules[j] = rules[j], rules[j-1]
		}
	}
}

// ruleAppliesToChannel checks if a rule applies to a specific channel.
// The rule's selectors (ChannelIDs, Tags, Groups) must match the channel,
// and the channel must not be in the rule's ExcludeIDs list.
func ruleAppliesToChannel(rule *model.ChannelTestRule, channel *model.Channel) bool {
	if rule == nil || channel == nil {
		return false
	}

	// Exclude list takes precedence: if channel is excluded, rule doesn't apply
	if len(rule.ExcludeIDs) > 0 {
		for _, excludeID := range rule.ExcludeIDs {
			if excludeID == channel.Id {
				return false
			}
		}
	}

	// ChannelID selector: if rule specifies specific channel IDs, channel must match
	if len(rule.ChannelIDs) > 0 {
		matched := false
		for _, ruleID := range rule.ChannelIDs {
			if ruleID == channel.Id {
				matched = true
				break
			}
		}
		if !matched {
			return false
		}
	}

	// Tag selector: if rule specifies tags, channel must have one of them
	if len(rule.Tags) > 0 {
		matched := false
		channelTag := channel.GetTag()
		for _, ruleTag := range rule.Tags {
			if channelTag == ruleTag {
				matched = true
				break
			}
		}
		if !matched {
			return false
		}
	}

	// Group selector: if rule specifies groups, channel must have one of them
	if len(rule.Groups) > 0 {
		matched := false
		channelGroups := channel.GetGroups()
		for _, ruleGroup := range rule.Groups {
			if sliceContains(channelGroups, ruleGroup) {
				matched = true
				break
			}
		}
		if !matched {
			return false
		}
	}

	// If no selectors were provided, rule applies to all channels
	return true
}

// sliceContains checks if a string slice contains a specific string.
func sliceContains(slice []string, str string) bool {
	for _, item := range slice {
		if item == str {
			return true
		}
	}
	return false
}