import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, expect } from '../../helpers/browser.js'
import { getWebHidExtension } from '../../helpers/harness.js'

test('HID permission query honors the document policy on HTTP responses', async ({
  page,
  extensions
}) => {
  if (process.env.WEBHID_EXPECT_PRIVILEGED === '1') {
    const extension = getWebHidExtension(extensions)
    await expect
      .poll(() => extension.background!.evaluate(() => browser.permissions.web.getBackend('hid')))
      .toBe('privileged')
  }
  const server = createServer((request, response) => {
    if (request.url === '/blocked') response.setHeader('Permissions-Policy', 'hid=()')
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end('<!doctype html><title>HID policy</title>')
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const { port } = server.address() as AddressInfo
    for (const [route, expected] of [
      ['/allowed', 'prompt'],
      ['/blocked', 'denied']
    ] as const) {
      await page.goto(`http://127.0.0.1:${port}${route}`)
      await expect
        .poll(() =>
          page.evaluate(async () => {
            const permission = await navigator.permissions.query({ name: 'hid' as PermissionName })
            return permission.state
          })
        )
        .toBe(expected)
    }
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }
})
