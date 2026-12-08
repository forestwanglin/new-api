/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { Bell, ChevronDown, Loader2, Mail, Server, Webhook } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { getPointsWallet } from '@/features/points-wallet/api'
import {
  SettingsControlChildren,
  SettingsControlGroup,
  SettingsSwitchField,
} from '@/features/system-settings/components/settings-form-layout'
import { getCurrencyDisplay, getCurrencyLabel } from '@/lib/currency'
import {
  formatQuota,
  parseQuotaFromDollars,
  quotaUnitsToDollars,
} from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'
import { ROLE } from '@/lib/roles'
import { cn } from '@/lib/utils'

import { updateUserSettings } from '../../profile/api'
import { NOTIFICATION_METHODS } from '../../profile/constants'
import { normalizeUserSettings } from '../../profile/lib/user-settings'
import type { NotifyType, UserProfile } from '../../profile/types'

const NOTIFICATION_ICONS: Record<NotifyType, typeof Mail> = {
  email: Mail,
  webhook: Webhook,
  bark: Bell,
  gotify: Server,
}

interface NotificationSettingsProps {
  profile: UserProfile | null
  onUpdate: () => void
  /** Whether the site sends low balance reminders at all */
  quotaRemindEnabled: boolean
  /** The site default reminder threshold, in quota units */
  quotaRemindThreshold: number
}

/**
 * Notification settings panel for the personal profile page.
 *
 * The state and save logic mirror the legacy profile page's notification tab
 * one-for-one; only the layout uses the personal-profile field grid.
 */
export function NotificationSettings({
  profile,
  onUpdate,
  quotaRemindEnabled,
  quotaRemindThreshold,
}: NotificationSettingsProps) {
  const { t } = useTranslation()
  const role = profile?.role ?? 0
  const isAdmin = role >= ROLE.ADMIN
  const [loading, setLoading] = useState(false)
  const [settings, setSettings] = useState(() => normalizeUserSettings())
  const [thresholdInput, setThresholdInput] = useState('')
  const [pointTypes, setPointTypes] = useState<
    { id: string; name: string }[]
  >([])
  const [pointTypesError, setPointTypesError] = useState(false)
  // Collapsing the per-type thresholds is a view preference only; the master
  // switch below is the persisted setting.
  const [pointSettingsOpen, setPointSettingsOpen] = useState(true)

  const updateField = useCallback(
    <K extends keyof typeof settings>(
      field: K,
      value: (typeof settings)[K]
    ) => {
      setSettings((prev) => ({ ...prev, [field]: value }))
    },
    []
  )

  const updatePointThreshold = useCallback(
    (typeId: string, value: string) => {
      setSettings((prev) => {
        const thresholds = { ...prev.point_warning_thresholds }
        if (value.trim() === '') {
          delete thresholds[typeId]
        } else {
          const num = Number(value)
          if (Number.isFinite(num)) {
            thresholds[typeId] = Math.floor(num)
          }
        }
        return { ...prev, point_warning_thresholds: thresholds }
      })
    },
    []
  )

  useEffect(() => {
    let active = true
    getPointsWallet()
      .then((wallet) => {
        if (!active) return
        setPointTypes(
          (wallet.balances ?? []).map((balance) => ({
            id: balance.point_type_id,
            name: balance.name,
          }))
        )
        setPointTypesError(false)
      })
      .catch(() => {
        if (!active) return
        setPointTypes([])
        setPointTypesError(true)
      })
    return () => {
      active = false
    }
  }, [profile?.id])

  useEffect(() => {
    if (profile?.setting) {
      const next = normalizeUserSettings(profile.setting)
      setSettings(next)
      // 0 means the site default and shows as an empty input.
      setThresholdInput(
        next.quota_warning_threshold
          ? String(quotaUnitsToDollars(next.quota_warning_threshold))
          : ''
      )
    }
  }, [profile])

  const handleSave = async () => {
    try {
      setLoading(true)
      const { record_ip_log: _recordIpLog, ...notificationSettings } = settings
      // 空字符串表示该类型不提醒，保存时移除对应 key。
      const thresholds = Object.fromEntries(
        Object.entries(notificationSettings.point_warning_thresholds ?? {}).filter(
          ([, value]) => value !== undefined && value !== null
        )
      )
      const response = await updateUserSettings({
        ...notificationSettings,
        point_warning_thresholds: thresholds,
      })

      if (response.success) {
        toast.success(t('Settings updated successfully'))
        onUpdate()
      } else {
        handleServerError(response, t('Failed to update settings'))
      }
    } catch (error) {
      handleServerError(error, t('Failed to update settings'))
    } finally {
      setLoading(false)
    }
  }

  const notifyType = settings.notify_type
  // Switches the user never chose: reminders stay on, and root alone gets
  // channel notifications.
  const quotaWarningEnabled = settings.quota_warning_enabled ?? true
  const pointWarningEnabled = settings.point_warning_enabled ?? true
  const pointSettingsVisible = pointWarningEnabled && pointSettingsOpen
  const channelNotifyEnabled =
    settings.channel_notify_enabled ?? role >= ROLE.SUPER_ADMIN
  const tokensOnly = getCurrencyDisplay().meta.kind === 'tokens'

  return (
    <div className='pp-ns'>
      {/* Notification Method */}
      <div className='pp-field'>
        <span className='pp-label'>{t('Notification Method')}</span>
        <div>
          <ToggleGroup
            value={[notifyType]}
            onValueChange={(value) => {
              const nextValue = value.find((item) => item !== notifyType)
              if (nextValue) {
                updateField('notify_type', nextValue as NotifyType)
              }
            }}
            aria-label={t('Notification Method')}
            variant='outline'
            size='lg'
            spacing={2}
            className='grid w-full max-w-[520px] grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3'
          >
            {NOTIFICATION_METHODS.map((method) => {
              const Icon = NOTIFICATION_ICONS[method.value]
              return (
                <ToggleGroupItem
                  key={method.value}
                  value={method.value}
                  className='h-auto min-h-14 w-full flex-col gap-1.5 px-3 py-3 sm:min-h-16'
                >
                  <Icon className='h-4 w-4 sm:h-5 sm:w-5' />
                  <span className='max-w-full truncate text-xs font-medium sm:text-sm'>
                    {t(method.label)}
                  </span>
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>
        </div>
      </div>

      {/* Email Settings */}
      {notifyType === 'email' && (
        <div className='pp-field'>
          <Label className='pp-label' htmlFor='pp-notify-email'>
            {t('Notification Email')}
          </Label>
          <div>
            <Input
              className='pp-input'
              id='pp-notify-email'
              type='email'
              value={settings.notification_email}
              onChange={(e) =>
                updateField('notification_email', e.target.value)
              }
              placeholder={t('Leave empty to use account email')}
            />
          </div>
        </div>
      )}

      {/* Webhook Settings */}
      {notifyType === 'webhook' && (
        <>
          <div className='pp-field'>
            <Label className='pp-label' htmlFor='pp-webhook-url'>
              {t('Webhook URL')}
            </Label>
            <div>
              <Input
                className='pp-input'
                id='pp-webhook-url'
                type='url'
                value={settings.webhook_url}
                onChange={(e) => updateField('webhook_url', e.target.value)}
                placeholder={t('https://example.com/webhook')}
              />
            </div>
          </div>
          <div className='pp-field'>
            <Label className='pp-label' htmlFor='pp-webhook-secret'>
              {t('Webhook Secret')}
            </Label>
            <div>
              <PasswordInput
                id='pp-webhook-secret'
                value={settings.webhook_secret}
                onChange={(e) => updateField('webhook_secret', e.target.value)}
                placeholder={t('Enter secret key')}
              />
            </div>
          </div>
        </>
      )}

      {/* Bark Settings */}
      {notifyType === 'bark' && (
        <div className='pp-field'>
          <Label className='pp-label' htmlFor='pp-bark-url'>
            {t('Bark Push URL')}
          </Label>
          <div>
            <Input
              className='pp-input'
              id='pp-bark-url'
              type='url'
              value={settings.bark_url}
              onChange={(e) => updateField('bark_url', e.target.value)}
              placeholder={t(
                'https://api.day.app/yourkey/{{title}}/{{content}}'
              )}
            />
            <p className='pp-hint'>
              {t('Template variables:')} {'{{title}}'}, {'{{content}}'}
            </p>
          </div>
        </div>
      )}

      {/* Gotify Settings */}
      {notifyType === 'gotify' && (
        <>
          <div className='pp-field'>
            <Label className='pp-label' htmlFor='pp-gotify-url'>
              {t('Gotify Server URL')}
            </Label>
            <div>
              <Input
                className='pp-input'
                id='pp-gotify-url'
                type='url'
                value={settings.gotify_url}
                onChange={(e) => updateField('gotify_url', e.target.value)}
                placeholder={t('https://gotify.example.com')}
              />
              <p className='pp-hint'>
                {t('Enter the full URL of your Gotify server')}
              </p>
            </div>
          </div>
          <div className='pp-field'>
            <Label className='pp-label' htmlFor='pp-gotify-token'>
              {t('Gotify Application Token')}
            </Label>
            <div>
              <PasswordInput
                id='pp-gotify-token'
                value={settings.gotify_token}
                onChange={(e) => updateField('gotify_token', e.target.value)}
                placeholder={t('Enter application token')}
              />
              <p className='pp-hint'>
                {t('Token obtained from your Gotify application')}
              </p>
            </div>
          </div>
          <div className='pp-field'>
            <Label className='pp-label' htmlFor='pp-gotify-priority'>
              {t('Message Priority')}
            </Label>
            <div>
              <Input
                className='pp-input'
                id='pp-gotify-priority'
                type='number'
                min='0'
                max='10'
                value={settings.gotify_priority}
                onChange={(e) =>
                  updateField('gotify_priority', Number(e.target.value))
                }
                placeholder='5'
              />
              <p className='pp-hint'>
                {t(
                  'Priority level from 0 (lowest) to 10 (highest), default is 5'
                )}
              </p>
            </div>
          </div>
          <div className='pp-field'>
            <span />
            <div className='bg-muted/50 rounded-lg border p-3 sm:p-4'>
              <h5 className='mb-1.5 text-sm font-medium sm:mb-2'>
                {t('Setup Instructions')}
              </h5>
              <ol className='text-muted-foreground space-y-1 text-xs'>
                <li>{t('1. Create an application in your Gotify server')}</li>
                <li>{t('2. Copy the application token')}</li>
                <li>{t('3. Enter your Gotify server URL and token above')}</li>
              </ol>
              <p className='text-muted-foreground mt-3 text-xs'>
                {t('Learn more:')}{' '}
                <a
                  href='https://gotify.net/'
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-primary underline underline-offset-4'
                >
                  {t('Gotify Documentation')}
                </a>
              </p>
            </div>
          </div>
        </>
      )}

      {/* Notifications to receive */}
      <div className='pp-ns-section'>
        <h4 className='text-sm font-medium'>{t('Notifications to receive')}</h4>
        <SettingsControlGroup>
          {quotaRemindEnabled && (
            <>
              <SettingsSwitchField
                controlId='pp-quota-warning-enabled'
                label={t('Low balance reminder')}
                description={t(
                  'Remind me once when my balance drops below the threshold'
                )}
                checked={quotaWarningEnabled}
                onCheckedChange={(checked) =>
                  updateField('quota_warning_enabled', checked)
                }
              />
              {quotaWarningEnabled && (
                <SettingsControlChildren className='space-y-1.5 pb-1'>
                  <Label htmlFor='pp-threshold'>
                    {t('Reminder threshold')} ({getCurrencyLabel()})
                  </Label>
                  <Input
                    className='pp-input'
                    id='pp-threshold'
                    type='number'
                    min={0}
                    step={tokensOnly ? 1 : 0.000001}
                    value={thresholdInput}
                    onChange={(e) => {
                      const value = e.target.value
                      setThresholdInput(value)
                      updateField(
                        'quota_warning_threshold',
                        value.trim() === ''
                          ? 0
                          : parseQuotaFromDollars(Number(value))
                      )
                    }}
                    placeholder={String(
                      quotaUnitsToDollars(quotaRemindThreshold)
                    )}
                  />
                  <p className='text-muted-foreground text-xs'>
                    {t('Leave empty to use the site default ({{amount}})', {
                      amount: formatQuota(quotaRemindThreshold),
                    })}
                  </p>
                </SettingsControlChildren>
              )}
            </>
          )}
          <div className='space-y-2.5'>
            <div className='flex min-w-0 flex-row items-center justify-between gap-4 py-2.5'>
              <button
                type='button'
                onClick={() => setPointSettingsOpen((open) => !open)}
                aria-expanded={pointSettingsVisible}
                aria-controls='pp-point-warning-thresholds'
                className='min-w-0 space-y-0.5 text-left'
              >
                <span className='flex items-center gap-1.5 text-sm font-medium'>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 transition-transform',
                      !pointSettingsVisible && '-rotate-90'
                    )}
                  />
                  {t('Low points reminder')}
                </span>
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Set a reminder threshold (points) for each point type. Leave empty to disable reminders for that type.'
                  )}
                </p>
              </button>
              <Switch
                id='pp-point-warning-enabled'
                aria-label={t('Low points reminder')}
                className='shrink-0'
                checked={pointWarningEnabled}
                onCheckedChange={(checked) =>
                  updateField('point_warning_enabled', checked)
                }
              />
            </div>
            {pointSettingsVisible && (
              <SettingsControlChildren
                id='pp-point-warning-thresholds'
                className='space-y-1.5 pb-1'
              >
                {pointTypesError && (
                  <p className='text-muted-foreground text-xs'>
                    {t('Failed to load point types')}
                  </p>
                )}
                {pointTypes.map((pointType) => (
                  <div key={pointType.id} className='space-y-1.5'>
                    <Label htmlFor={`pp-point-threshold-${pointType.id}`}>
                      {pointType.name}
                    </Label>
                    <Input
                      className='pp-input'
                      id={`pp-point-threshold-${pointType.id}`}
                      type='number'
                      min={0}
                      step={1}
                      value={settings.point_warning_thresholds[pointType.id] ?? ''}
                      onChange={(e) =>
                        updatePointThreshold(pointType.id, e.target.value)
                      }
                      placeholder={t('Threshold')}
                    />
                  </div>
                ))}
              </SettingsControlChildren>
            )}
          </div>
          <SettingsSwitchField
            controlId='pp-channel-test-rule-notify'
            label={t('Channel test rule notifications')}
            description={t(
              'When a channel test rule reports a failure or a recovery, notify me via my selected method'
            )}
            checked={settings.channel_test_rule_notify_enabled}
            onCheckedChange={(checked) =>
              updateField('channel_test_rule_notify_enabled', checked)
            }
          />
          {isAdmin && (
            <>
              <SettingsSwitchField
                controlId='pp-channel-notify'
                label={t('Channel notifications')}
                description={t(
                  'When a channel is disabled or re-enabled automatically, or a test of all channels finishes'
                )}
                checked={channelNotifyEnabled}
                onCheckedChange={(checked) =>
                  updateField('channel_notify_enabled', checked)
                }
              />
              <SettingsSwitchField
                controlId='pp-upstream-model-update-notify'
                label={t('Upstream Model Updates')}
                description={t(
                  'Only available for admins. When enabled, you will receive a summary notification via your selected method when the scheduled model check detects upstream model changes or check failures.'
                )}
                checked={settings.upstream_model_update_notify_enabled}
                onCheckedChange={(checked) =>
                  updateField('upstream_model_update_notify_enabled', checked)
                }
              />
            </>
          )}
        </SettingsControlGroup>
      </div>

      {/* Preferences Section */}
      <div className='pp-ns-section'>
        <div>
          <h4 className='text-sm font-medium'>{t('Preferences')}</h4>
          <p className='text-muted-foreground mt-1 text-xs'>
            {t('Configure your account behavior preferences')}
          </p>
        </div>

        <div className='flex items-start justify-between gap-3 rounded-lg border p-3 sm:items-center sm:p-4'>
          <div className='space-y-0.5'>
            <Label htmlFor='pp-accept-unset-price'>
              {t('Accept Unpriced Models')}
            </Label>
            <p className='text-muted-foreground text-xs sm:text-sm'>
              {t('Allow using models without price configuration')}
            </p>
          </div>
          <Switch
            id='pp-accept-unset-price'
            className='shrink-0'
            checked={settings.accept_unset_model_ratio_model}
            onCheckedChange={(checked) =>
              updateField('accept_unset_model_ratio_model', checked)
            }
          />
        </div>
      </div>

      {/* Save Button */}
      <div className='pp-field pp-save-row'>
        <span />
        <div className='flex justify-end'>
          <Button
            className='pp-button pp-primary'
            onClick={handleSave}
            disabled={loading}
          >
            {loading && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
            {loading ? t('Saving...') : t('Save Settings')}
          </Button>
        </div>
      </div>
    </div>
  )
}
