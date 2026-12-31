// The WSL hosts one paired machine's `mobileRelay.hosts.list` answer names as its own. Read by the
// desktop window's catalog and by `orca host list`, so both list the same hosts under the same ids.
import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { parseExecutionHostId } from '../../execution-host/execution-host'
import { toRelayedWslHostEnvironmentId } from './relayed-wsl-host-id'
import type { RelayedWslHostView } from './relayed-wsl-host-view'

// The paired machine's answer is untrusted: only well-formed WSL and SSH rows are kept, the rest dropped.
const RelayHostRowSchema = lazyZodSchema(() =>
  z.object({
    hostId: z.string().min(1).max(1024),
    label: z.string().max(512),
    relay: z.enum(['ready', 'update-needed', 'unavailable']),
    stoppedOnDesktop: z.literal(true).optional(),
    // Identity for folding a copy this client also pairs directly; an ill-formed one is dropped.
    installationId: z.string().min(1).max(256).optional().catch(undefined),
    runtimeId: z.string().min(1).max(256).optional().catch(undefined),
    wsl: z
      .object({
        distro: z.string().min(1).max(255),
        clientsNeedUpdate: z.literal(true).optional(),
        idle: z.literal(true).optional()
      })
      .optional(),
    ssh: z
      .object({
        name: z.string().min(1).max(512),
        platform: z.enum(['linux', 'darwin', 'win32']).optional().catch(undefined),
        clientsNeedUpdate: z.literal(true).optional()
      })
      .optional()
  })
)
const RelayHostsListSchema = lazyZodSchema(() => z.object({ hosts: z.array(z.unknown()) }))

/** The rows one paired machine's answer names as its own WSL hosts. */
export function relayedWslHostsFrom(
  paired: { id: string; name: string },
  result: unknown
): RelayedWslHostView[] {
  const hosts = RelayHostsListSchema.safeParse(result).data?.hosts ?? []
  return hosts.flatMap((raw) => {
    const row = RelayHostRowSchema.safeParse(raw).data
    const host = parseExecutionHostId(row?.hostId)
    const shared = row?.wsl ?? row?.ssh
    if (!row || !shared || host?.kind !== 'runtime') {
      return []
    }
    const ssh = row.wsl ? undefined : row.ssh
    return [
      {
        environmentId: toRelayedWslHostEnvironmentId({
          pairedEnvironmentId: paired.id,
          hostEnvironmentId: host.environmentId
        }),
        pairedEnvironmentId: paired.id,
        pairedName: paired.name,
        label: row.label,
        distro: row.wsl?.distro ?? ssh?.name ?? row.label,
        ...(ssh ? { ssh: true as const } : {}),
        ...(ssh?.platform ? { platform: ssh.platform } : {}),
        relay: row.relay,
        ...(row.stoppedOnDesktop ? { stopped: true as const } : {}),
        ...(shared.clientsNeedUpdate ? { needsUpdate: true as const } : {}),
        ...(row.wsl?.idle ? { idle: true as const } : {}),
        ...(row.installationId ? { installationId: row.installationId } : {}),
        ...(row.runtimeId ? { runtimeId: row.runtimeId } : {})
      }
    ]
  })
}
