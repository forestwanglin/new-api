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
import { useTranslation } from 'react-i18next'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { User } from '@/features/users/types'
import { getUserAvatarFallback, getUserAvatarStyle } from '@/lib/avatar'

import { StepCard } from './step-card'

type UserSelectCardProps = {
  selectedUser: User | null
  keyword: string
  onKeywordChange: (value: string) => void
  onSelectUser: (user: User) => void
  onChangeUser: () => void
  searchError: boolean
  // Undefined until the search response loads; empty means no matches.
  candidates: User[] | undefined
}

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

  return (
    <StepCard
      step={1}
      title={t('Target user')}
      sub={t('Search by username or display name')}
    >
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
            placeholder={t('Search users by username or display name')}
            aria-label={t('Target user')}
          />
          {props.searchError && (
            <p className='text-destructive text-sm'>
              {t('Failed to search users')}
            </p>
          )}
          {props.candidates?.length === 0 && (
            <p className='text-muted-foreground text-sm'>
              {t('No users found')}
            </p>
          )}
          {props.candidates != null && props.candidates.length > 0 && (
            <div className='border-border divide-border overflow-hidden rounded-lg border'>
              {props.candidates.map((user) => (
                <button
                  key={user.id}
                  type='button'
                  className='hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm'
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
          )}
        </>
      )}
    </StepCard>
  )
}
