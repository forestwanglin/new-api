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
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import type { User } from '@/features/users/types'
import { getUserAvatarFallback, getUserAvatarStyle } from '@/lib/avatar'

import type { RecentUser } from '../lib/recent-users'
import { StepCard } from './step-card'

type UserSelectCardProps = {
  selectedUser: RecentUser | null
  keyword: string
  // True once the debounced keyword is non-empty; drives list vs. collapsed.
  searchActive: boolean
  onKeywordChange: (value: string) => void
  onSelectUser: (user: RecentUser) => void
  onChangeUser: () => void
  searchError: boolean
  isLoading: boolean
  // Undefined until the search response loads; empty means no matches.
  candidates: User[] | undefined
  total: number
  canLoadMore: boolean
  onLoadMore: () => void
  recentUsers: RecentUser[]
}

const OPTION_ID_PREFIX = 'grant-user-option'

function UserAvatar(props: { name: string; small?: boolean }) {
  return (
    <Avatar size={props.small ? 'sm' : 'default'} aria-hidden='true'>
      <AvatarFallback style={getUserAvatarStyle(props.name)}>
        {getUserAvatarFallback(props.name)}
      </AvatarFallback>
    </Avatar>
  )
}

export function UserSelectCard(props: UserSelectCardProps) {
  const { t } = useTranslation()
  const [activeIndex, setActiveIndex] = useState(-1)
  const listRef = useRef<HTMLDivElement>(null)
  const candidates = props.candidates

  // Reset the keyboard cursor whenever the candidate set changes.
  useEffect(() => {
    setActiveIndex(-1)
  }, [props.candidates])

  useEffect(() => {
    if (activeIndex < 0) return
    listRef.current
      ?.querySelector(`#${OPTION_ID_PREFIX}-${activeIndex}`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      props.onKeywordChange('')
      return
    }
    if (candidates == null || candidates.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((prev) => {
        if (prev === -1) return delta === 1 ? 0 : candidates.length - 1
        return (prev + delta + candidates.length) % candidates.length
      })
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      props.onSelectUser(candidates[activeIndex])
    }
  }

  // Collapsed state: no keyword yet, so offer recent grants instead of a list.
  const renderCollapsed = (): ReactNode => (
    <>
      {props.recentUsers.length > 0 && (
        <div className='flex flex-wrap items-center gap-2'>
          <span className='text-muted-foreground text-xs'>
            {t('Recent grants')}
          </span>
          {props.recentUsers.map((recent) => (
            <button
              key={recent.id}
              type='button'
              className='border-border hover:bg-accent hover:border-primary flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs'
              onClick={() => props.onSelectUser(recent)}
            >
              <UserAvatar name={recent.username} small />
              <span className='max-w-40 truncate'>
                {recent.display_name || recent.username}
              </span>
            </button>
          ))}
        </div>
      )}
      <p className='text-muted-foreground text-xs'>
        {t('Type to search, or pick a recent user.')}
      </p>
    </>
  )

  const renderSearchState = (): ReactNode => {
    if (props.isLoading) {
      return (
        <div className='border-border divide-border divide-y overflow-hidden rounded-lg border'>
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className='flex items-center gap-2.5 px-3 py-2'
              aria-hidden='true'
            >
              <Skeleton className='size-6 shrink-0 rounded-full' />
              <Skeleton className='h-3.5 flex-1' />
              <Skeleton className='h-3.5 w-8 shrink-0' />
            </div>
          ))}
        </div>
      )
    }
    if (props.searchError) {
      return (
        <p className='text-destructive text-sm'>
          {t('Failed to search users')}
        </p>
      )
    }
    if (candidates == null || candidates.length === 0) {
      return (
        <p className='text-muted-foreground text-sm'>
          {t('No users found')}
        </p>
      )
    }
    return (
      <div className='border-border overflow-hidden rounded-lg border'>
        <div
          ref={listRef}
          id='grant-user-listbox'
          role='listbox'
          aria-label={t('Target user')}
          className='divide-border divide-y max-h-64 overflow-y-auto'
        >
          {candidates.map((user, index) => (
            <button
              key={user.id}
              id={`${OPTION_ID_PREFIX}-${index}`}
              type='button'
              role='option'
              aria-selected={index === activeIndex}
              tabIndex={-1}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${
                index === activeIndex
                  ? 'bg-accent'
                  : 'hover:bg-accent hover:text-accent-foreground'
              }`}
              onClick={() => props.onSelectUser(user)}
            >
              <UserAvatar name={user.username} small />
              <span className='min-w-0 truncate font-medium'>
                {user.display_name
                  ? `${user.username} (${user.display_name})`
                  : user.username}
              </span>{' '}
              <span className='text-muted-foreground ml-auto shrink-0 font-mono text-xs'>
                #{user.id}
              </span>
            </button>
          ))}
        </div>
        <div className='border-border text-muted-foreground flex items-center gap-2 border-t px-3 py-1.5 text-xs'>
          <span>
            {t('Showing {{shown}} of {{total}} users', {
              shown: candidates.length,
              total: props.total,
            })}
          </span>
          {props.canLoadMore && (
            <Button
              variant='ghost'
              size='sm'
              className='ml-auto h-6 px-2 text-xs'
              onClick={props.onLoadMore}
            >
              {t('Load more')}
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <StepCard step={1} title={t('Target user')}>
      {props.selectedUser ? (
        <div className='border-primary/40 bg-accent flex items-center gap-3 rounded-lg border px-3 py-2.5'>
          <UserAvatar name={props.selectedUser.username} />
          <div className='min-w-0'>
            <div className='truncate text-sm font-semibold'>
              {props.selectedUser.username}
              {props.selectedUser.display_name && (
                <span className='text-muted-foreground font-normal'>
                  {' '}
                  ({props.selectedUser.display_name})
                </span>
              )}
            </div>
            <div className='text-muted-foreground font-mono text-xs'>
              {t('User ID #{{id}}', { id: props.selectedUser.id })}
            </div>
          </div>
          <Button
            variant='ghost'
            size='sm'
            className='ml-auto shrink-0'
            onClick={props.onChangeUser}
          >
            {t('Change user')}
          </Button>
        </div>
      ) : (
        <>
          <Input
            value={props.keyword}
            onChange={(event) => props.onKeywordChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t(
              'Search users by username, display name, phone, or user ID'
            )}
            aria-label={t('Target user')}
            role='combobox'
            aria-expanded={props.searchActive}
            aria-controls='grant-user-listbox'
            aria-activedescendant={
              activeIndex >= 0
                ? `${OPTION_ID_PREFIX}-${activeIndex}`
                : undefined
            }
          />
          {props.searchActive ? renderSearchState() : renderCollapsed()}
          {props.searchActive && (
            <p className='text-muted-foreground text-xs'>
              {t('Use ↑ / ↓ to select, Enter to confirm, Esc to clear.')}
            </p>
          )}
        </>
      )}
    </StepCard>
  )
}