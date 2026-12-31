import { FilesystemEventType, type Sandbox } from 'e2b'
import { describe, expect, it, vi } from 'vitest'
import { createFilesystemStore } from '@/features/dashboard/sandbox/inspect/filesystem/store'
import { SandboxManager } from '@/features/dashboard/sandbox/inspect/sandbox-manager'

describe('sandbox inspect: recreated directories', () => {
  it('loads a directory again after it was deleted and recreated', async () => {
    let emit:
      | ((event: { type: FilesystemEventType; name: string }) => void)
      | undefined

    const listings: Record<string, { type: string; name: string }[]> = {
      '/home/user': [{ type: 'dir', name: 'dist' }],
      '/home/user/dist': [{ type: 'file', name: 'old.js' }],
    }
    const sandbox = {
      files: {
        watchDir: vi.fn(async (_path, callback) => {
          emit = callback
          return { stop: vi.fn() }
        }),
        list: vi.fn(async (path: string) =>
          (listings[path] ?? []).map((entry) => ({
            ...entry,
            path: `${path}/${entry.name}`,
          }))
        ),
      },
    } as unknown as Sandbox

    const store = createFilesystemStore('/home/user')
    store.getState().addNodes('/home', [
      {
        name: 'user',
        path: '/home/user',
        type: 'dir',
        isExpanded: true,
        children: [],
      },
    ])
    const manager = new SandboxManager(store, sandbox, '/home/user')
    await manager.loadDirectory('/home/user')
    await manager.loadDirectory('/home/user/dist')
    expect(store.getState().isLoaded('/home/user/dist')).toBe(true)

    emit?.({ type: FilesystemEventType.REMOVE, name: 'dist' })
    expect(store.getState().getNode('/home/user/dist')).toBeUndefined()

    listings['/home/user/dist'] = [{ type: 'file', name: 'new.js' }]
    emit?.({ type: FilesystemEventType.CREATE, name: 'dist' })
    await vi.waitFor(() =>
      expect(store.getState().getNode('/home/user/dist')).toBeDefined()
    )

    // Expanding a directory only fetches it while it is not marked as loaded.
    expect(store.getState().isLoaded('/home/user/dist')).toBe(false)
  })
})
