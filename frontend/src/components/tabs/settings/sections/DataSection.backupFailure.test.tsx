// @vitest-environment jsdom
//
// "Back up now" says why it failed. It used to show only "Backup failed (HTTP 500)" while the
// server's answer named the reason, so neither the person nor their report could tell a full disk
// from a locked file.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as client from '../../../../api/client'
import { clearQueryCache } from '../../../../state/queryCache'
import { DataSection } from './DataSection'

const REASON =
  'Not enough disk space for a backup: it needs about 40 MB. Free some space and retry.'
let runNow: Response

beforeEach(() => {
  clearQueryCache()
  vi.spyOn(client, 'authFetch').mockImplementation(async (input) => {
    const path = String(input)
    if (path === '/api/backup/run-now') return runNow
    const body = path.startsWith('/api/backup/settings')
      ? { enabled: true, retention_days: 30 }
      : path.startsWith('/api/backup')
        ? { backups: [], last_backup_at: null }
        : { uploads: [] }
    return { ok: true, status: 200, json: async () => body } as Response
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('DataSection backup failure', () => {
  it('shows the reason the server gave, and keeps it on the page', async () => {
    runNow = new Response(JSON.stringify({ detail: REASON }), { status: 500 })
    const toast = vi.fn()
    render(<DataSection toast={toast} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Back up now' }))

    expect(await screen.findByText(REASON)).toBeTruthy()
    expect(toast).toHaveBeenCalledWith(REASON)
  })

  it('falls back to the status when the answer has no reason', async () => {
    runNow = new Response('<html>', { status: 502 })
    const toast = vi.fn()
    render(<DataSection toast={toast} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Back up now' }))

    await waitFor(() => expect(toast).toHaveBeenCalledWith('Backup failed (HTTP 502)'))
  })
})
