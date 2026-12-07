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
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { MultiSelect } from '@/components/multi-select'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Switch } from '@/components/ui/switch'
import { getChannels } from '@/features/channels/api'
import { getUsers } from '@/features/users/api'
import { handleServerError } from '@/lib/handle-server-error'
import {
  type ChannelTestRule,
  createChannelTestRule,
  deleteChannelTestRule,
  getChannelTestRules,
  testChannelRule,
  updateChannelTestRule,
} from './api'

type ChannelTestRuleSectionProps = {
  disabled?: boolean
}

export function ChannelTestRuleSection({ disabled = false }: ChannelTestRuleSectionProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<ChannelTestRule | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [ruleToDelete, setRuleToDelete] = useState<ChannelTestRule | null>(null)
  const [testDialogOpen, setTestDialogOpen] = useState(false)
  const [ruleToTest, setRuleToTest] = useState<ChannelTestRule | null>(null)

  // Fetch rules
  const { data: rules, isLoading } = useQuery({
    queryKey: ['channel-test-rules'],
    queryFn: getChannelTestRules,
  })

  const handleCreate = () => {
    setEditingRule(null)
    setDialogOpen(true)
  }

  const handleEdit = (rule: ChannelTestRule) => {
    setEditingRule(rule)
    setDialogOpen(true)
  }

  const handleDelete = (rule: ChannelTestRule) => {
    setRuleToDelete(rule)
    setDeleteDialogOpen(true)
  }

  const handleTest = (rule: ChannelTestRule) => {
    setRuleToTest(rule)
    setTestDialogOpen(true)
  }

  const confirmDelete = async () => {
    if (!ruleToDelete) return
    try {
      await deleteChannelTestRule(ruleToDelete.id)
      toast.success(t('Channel test rule deleted successfully'))
      queryClient.invalidateQueries({ queryKey: ['channel-test-rules'] })
    } catch (err) {
      handleServerError(err, t('Failed to delete channel test rule'))
    } finally {
      setDeleteDialogOpen(false)
      setRuleToDelete(null)
    }
  }

  const handleTestConfirm = async () => {
    if (!ruleToTest) return
    try {
      await testChannelRule({ channel_ids: ruleToTest.channel_ids })
      toast.success(t('Channel test task started'))
      setTestDialogOpen(false)
      setRuleToTest(null)
    } catch (err) {
      handleServerError(err, t('Failed to start channel test'))
    }
  }

  const handleToggleEnabled = async (rule: ChannelTestRule, enabled: boolean) => {
    try {
      await updateChannelTestRule(rule.id, { ...rule, enabled })
      toast.success(t('Channel test rule updated successfully'))
      queryClient.invalidateQueries({ queryKey: ['channel-test-rules'] })
    } catch (err) {
      handleServerError(err, t('Failed to update channel test rule'))
    }
  }

  const getNotifyLabel = (notifyOn: string | undefined) => {
    if (notifyOn === 'state_change') return t('State change')
    if (notifyOn === 'every_failure') return t('Every failure')
    return t('Never')
  }

  const renderRulesContent = () => {
    if (isLoading) return <div className='text-center py-8'>{t('Loading...')}</div>
    if (rules && rules.length > 0) {
      return (
        <div className='border rounded-lg'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Channels')}</TableHead>
                <TableHead>{t('Tags')}</TableHead>
                <TableHead>{t('Priority')}</TableHead>
                <TableHead>{t('Interval')}</TableHead>
                <TableHead>{t('Notify')}</TableHead>
                <TableHead>{t('Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className='font-medium'>{rule.name || 'N/A'}</TableCell>
                  <TableCell>
                    {rule.channel_ids.length > 0
                      ? `${rule.channel_ids.length} ${t('channels')}`
                      : t('All channels')}
                  </TableCell>
                  <TableCell>
                    {rule.tags && rule.tags.length > 0
                      ? rule.tags.join(', ')
                      : t('All tags')}
                  </TableCell>
                  <TableCell>{rule.priority ?? 0}</TableCell>
                  <TableCell>{rule.interval_minutes ?? 10} {t('min')}</TableCell>
                  <TableCell>
                    <div className='flex items-center gap-2'>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) =>
                          handleToggleEnabled(rule, checked)
                        }
                        disabled={disabled}
                      />
                      <span className='text-sm'>
                        {getNotifyLabel(rule.notify_on)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className='flex items-center gap-2'>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => handleEdit(rule)}
                        disabled={disabled}>
                        {t('Edit')}
                      </Button>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => handleTest(rule)}
                        disabled={disabled}>
                        {t('Test')}
                      </Button>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => handleDelete(rule)}
                        disabled={disabled}>
                        {t('Delete')}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )
    }
    return (
      <div className='text-center py-8 text-muted-foreground'>
        {t('No channel test rules configured')}
      </div>
    )
  }

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-between'>
        <div>
          <h3 className='text-lg font-semibold'>{t('Channel Test Rules')}</h3>
          <p className='text-sm text-muted-foreground'>
            {t('Configure per-channel test rules with custom intervals and targeted notifications')}
          </p>
        </div>
        <Button onClick={handleCreate} disabled={disabled}>
          {t('Create Rule')}
        </Button>
      </div>

      {renderRulesContent()}

      {/* Create/Edit Rule Dialog */}
      <RuleDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        rule={editingRule}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['channel-test-rules'] })
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Delete Channel Test Rule')}</DialogTitle>
            <DialogDescription>
              {t('Are you sure? This action cannot be undone.')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => setDeleteDialogOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button
              variant='destructive'
              onClick={confirmDelete}>
              {t('Delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Test Confirmation Dialog */}
      <Dialog open={testDialogOpen} onOpenChange={setTestDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Test Channel Rule')}</DialogTitle>
            <DialogDescription>
              {t('Are you sure? This will trigger a channel test for the selected rule.')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => setTestDialogOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button
              onClick={handleTestConfirm}>
              {t('Start Test')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}



// Rule Dialog Component
type RuleDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  rule: ChannelTestRule | null
  onSuccess: () => void
}

function RuleDialog({ open, onOpenChange, rule, onSuccess }: RuleDialogProps) {
  const { t } = useTranslation()
  const [form, setForm] = useState<Partial<ChannelTestRule>>({
    name: '',
    channel_ids: [],
    tags: [],
    groups: [],
    exclude_ids: [],
    enabled: false,
    interval_minutes: 10,
    notify_on: 'state_change',
    notify_user_ids: [],
    priority: 0,
  })

  // Option sources for the channel / recipient pickers. Fetched lazily while
  // the dialog is open so the settings page does not pay for them on load.
  const { data: channelsData, isLoading: channelsLoading } = useQuery({
    queryKey: ['channel-test-rule-channel-options'],
    queryFn: () => getChannels({ page_size: 500 }),
    enabled: open,
  })
  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['channel-test-rule-user-options'],
    queryFn: () => getUsers({ page_size: 500 }),
    enabled: open,
  })

  const channelOptions = useMemo(() => {
    const items = channelsData?.data?.items ?? []
    return items.map((channel) => ({
      value: String(channel.id),
      label: channel.name ? `${channel.name} (#${channel.id})` : `#${channel.id}`,
    }))
  }, [channelsData])

  const userOptions = useMemo(() => {
    const items = usersData?.data?.items ?? []
    return items.map((user) => ({
      value: String(user.id),
      label: user.display_name || user.username || `#${user.id}`,
    }))
  }, [usersData])

  const setChannelIds = (values: string[]) => {
    setForm({
      ...form,
      channel_ids: values.map((value) => Number.parseInt(value, 10)).filter((n) => !Number.isNaN(n)),
    })
  }

  const setExcludeIds = (values: string[]) => {
    setForm({
      ...form,
      exclude_ids: values.map((value) => Number.parseInt(value, 10)).filter((n) => !Number.isNaN(n)),
    })
  }

  const setNotifyUserIds = (values: string[]) => {
    setForm({
      ...form,
      notify_user_ids: values.map((value) => Number.parseInt(value, 10)).filter((n) => !Number.isNaN(n)),
    })
  }

  useEffect(() => {
    if (rule) {
      setForm(rule)
    } else {
      setForm({
        name: '',
        channel_ids: [],
        tags: [],
        groups: [],
        exclude_ids: [],
        enabled: false,
        interval_minutes: 10,
        notify_on: 'state_change',
        notify_user_ids: [],
        priority: 0,
      })
    }
  }, [rule])

  const handleSubmit = async () => {
    try {
      if (rule) {
        await updateChannelTestRule(rule.id, form)
        toast.success(t('Channel test rule updated successfully'))
      } else {
        await createChannelTestRule(form as Omit<ChannelTestRule, 'id' | 'created_at' | 'updated_at'>)
        toast.success(t('Channel test rule created successfully'))
      }
      onOpenChange(false)
      onSuccess()
    } catch (err) {
      handleServerError(err, t('Failed to save channel test rule'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='w-full max-w-4xl sm:max-w-4xl max-h-[85vh] overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>
            {rule ? t('Edit Channel Test Rule') : t('Create Channel Test Rule')}
          </DialogTitle>
          <DialogDescription>
            {t('Configure channel test rules with custom intervals and targeted notifications')}
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4'>
          {/* Basic Info */}
          <div className='grid grid-cols-2 gap-4'>
            <div className='space-y-2'>
              <label className='text-sm font-medium'>{t('Name')}</label>
              <Input
                placeholder={t('Rule name (optional)')}
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className='space-y-2'>
              <label className='text-sm font-medium'>{t('Priority')}</label>
              <Input
                type='number'
                value={form.priority || 0}
                onChange={(e) => setForm({ ...form, priority: Number.parseInt(e.target.value) || 0 })}
              />
            </div>
          </div>

          {/* Channel Selection */}
          <div className='space-y-2'>
            <label className='text-sm font-medium'>{t('Target Channels')}</label>
            <p className='text-sm text-muted-foreground'>
              {t('Select specific channels or leave empty to match all')}
            </p>
            {channelsLoading ? (
              <div className='text-sm text-muted-foreground'>{t('Loading...')}</div>
            ) : (
              <MultiSelect
                options={channelOptions}
                selected={(form.channel_ids ?? []).map(String)}
                onChange={setChannelIds}
                placeholder={t('Select channels...')}
              />
            )}
          </div>

          {/* Channel Exclusion */}
          <div className='space-y-2'>
            <label className='text-sm font-medium'>{t('Exclude channels')}</label>
            <p className='text-sm text-muted-foreground'>
              {t('Select channels to exclude from this rule')}
            </p>
            {channelsLoading ? (
              <div className='text-sm text-muted-foreground'>{t('Loading...')}</div>
            ) : (
              <MultiSelect
                options={channelOptions}
                selected={(form.exclude_ids ?? []).map(String)}
                onChange={setExcludeIds}
                placeholder={t('Select channels...')}
              />
            )}
          </div>

          {/* Interval */}
          <div className='space-y-2'>
            <label className='text-sm font-medium'>{t('Test Interval (minutes)')}</label>
            <Input
              type='number'
              min={1}
              max={1440}
              value={form.interval_minutes || 10}
              onChange={(e) => setForm({ ...form, interval_minutes: Number.parseInt(e.target.value) || 10 })}
            />
          </div>

          {/* Notification Settings */}
          <div className='space-y-2'>
            <div className='flex items-center space-x-2'>
              <Switch
                checked={form.enabled ?? false}
                onCheckedChange={(checked) => setForm({ ...form, enabled: checked })}
              />
              <label className='text-sm font-medium'>
                {t('Enable this rule')}
              </label>
            </div>
            
            <div className='space-y-2'>
              <label className='text-sm font-medium'>{t('Notifications')}</label>
              <Select
                value={form.notify_on || 'state_change'}
                onValueChange={(value) => setForm({ ...form, notify_on: value ?? undefined })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='never'>{t('Never')}</SelectItem>
                  <SelectItem value='failure'>{t('Every failure')}</SelectItem>
                  <SelectItem value='state_change'>{t('State change')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-2'>
              <label className='text-sm font-medium'>{t('Recipient User IDs')}</label>
              {usersLoading ? (
                <div className='text-sm text-muted-foreground'>{t('Loading...')}</div>
              ) : (
                <MultiSelect
                  options={userOptions}
                  selected={(form.notify_user_ids ?? []).map(String)}
                  onChange={setNotifyUserIds}
                  placeholder={t('Select users...')}
                />
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button
            onClick={handleSubmit}>
            {rule ? t('Save Changes') : t('Create Rule')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}