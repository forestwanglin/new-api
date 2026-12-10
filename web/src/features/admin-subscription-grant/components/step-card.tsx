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
import type { ReactNode } from 'react'

import { Card } from '@/components/ui/card'

type StepCardProps = {
  step: number
  title: string
  sub?: string
  children: ReactNode
}

// Numbered step card shared by the three form sections of the grant page.
export function StepCard(props: StepCardProps) {
  return (
    <Card className='gap-3 px-4 py-4 sm:px-5'>
      <div className='flex items-center gap-2.5'>
        <span
          aria-hidden='true'
          className='bg-accent text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold'
        >
          {props.step}
        </span>
        <h2 className='text-sm font-semibold'>{props.title}</h2>
        {props.sub != null && (
          <span className='text-muted-foreground ml-auto text-xs'>
            {props.sub}
          </span>
        )}
      </div>
      {props.children}
    </Card>
  )
}
