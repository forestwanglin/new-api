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
import { afterEach, describe, expect, it, vi } from 'vitest'

import { submitPaymentForm } from '../payment'

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
const SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15'
const WECHAT_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.68(0x28004443) NetType/WIFI Language/zh_CN'
const ALIPAY_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AliApp(AP/10.5.36) AlipayClient/10.5.36'

function setUserAgent(ua: string): void {
  Object.defineProperty(navigator, 'userAgent', {
    value: ua,
    configurable: true,
  })
}

/** Capture the form element passed to form.submit() (jsdom does not implement it). */
function captureSubmittedForm(): { target: string; inputs: [string, string][] } {
  let captured: HTMLFormElement | null = null
  vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {
    captured = document.body.querySelector('form')
  })
  return {
    get target() {
      return captured?.target ?? ''
    },
    get inputs() {
      return captured
        ? [...captured.querySelectorAll('input')].map(
            (input) => [input.name, input.value] as [string, string],
          )
        : []
    },
  }
}

describe('submitPaymentForm', () => {
  afterEach(() => {
    setUserAgent(DESKTOP_CHROME_UA)
  })

  it('submits in the same tab inside WeChat (new windows are blocked in-app)', () => {
    setUserAgent(WECHAT_UA)
    const form = captureSubmittedForm()
    submitPaymentForm('https://gw.example/pay/submit.php', { pid: 'p1' })
    expect(form.target).toBe('')
  })

  it('submits in the same tab inside Alipay', () => {
    setUserAgent(ALIPAY_UA)
    const form = captureSubmittedForm()
    submitPaymentForm('https://gw.example/pay/submit.php', { pid: 'p1' })
    expect(form.target).toBe('')
  })

  it('opens a new tab on desktop Chrome', () => {
    setUserAgent(DESKTOP_CHROME_UA)
    const form = captureSubmittedForm()
    submitPaymentForm('https://gw.example/pay/submit.php', { pid: 'p1' })
    expect(form.target).toBe('_blank')
  })

  it('submits in the same tab on Safari', () => {
    setUserAgent(SAFARI_UA)
    const form = captureSubmittedForm()
    submitPaymentForm('https://gw.example/pay/submit.php', { pid: 'p1' })
    expect(form.target).toBe('')
  })

  it('posts all params as hidden inputs', () => {
    setUserAgent(DESKTOP_CHROME_UA)
    const form = captureSubmittedForm()
    submitPaymentForm('https://gw.example/pay/submit.php', {
      pid: 'p1',
      sign: 's&<1>',
    })
    expect(form.inputs).toEqual([
      ['pid', 'p1'],
      ['sign', 's&<1>'],
    ])
  })
})