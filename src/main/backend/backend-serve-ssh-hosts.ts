/** The SSH hosts a headless Orca Server manages itself and shares with its paired clients. */
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import type { BackendServiceCleanup } from './service-composition'
import { startSshApplication } from '../ssh/application/ssh-application'
import { clearPublishedManagedServer } from '../ssh/application/ssh-renderer-broadcast'
import { setSshUnattended } from '../ssh/host-keys/unattended-ssh'
import { beginSshShutdown } from '../ssh/application/ssh-shutdown-drain'
import { getRuntimeEnvironmentRegistryRoot } from '../runtime/environments/catalog/runtime-environment-registry-root'
import { createManagedOrcadActions } from '../runtime/environments/managed-orcad/managed-orcad-actions'
import { clearManagedServerNotes } from '../runtime/environments/managed-orcad/runtime-environment-managed-tunnel'
import {
  createRuntimeEnvironmentMobileRelayHosts,
  retireMobileDesktopRelayEnvironment
} from '../runtime/environments/mobile-relay/runtime-environment-mobile-relay-hosts'
import { createSharedSshRelayHosts } from '../runtime/environments/mobile-relay/shared-ssh-relay-hosts'
import {
  invalidateRuntimeEnvironmentTransport,
  setSavedServerDesktopRetirement,
  startSavedRuntimeEnvironments
} from '../runtime/environments/saved-runtime-environments'
import { registerManagedServerActions } from '../runtime/hosts/management/managed-server-actions-registry'

export type ServeSshHostsOptions = {
  store: Store
  runtime: OrcaRuntimeService
  rpc: Pick<OrcaRuntimeRpcServer, 'setMobileDesktopRelayHosts'>
  registerCleanup: (cleanup: BackendServiceCleanup) => void
}

/** Call before the RPC server starts, so the first paired client already sees the hosts. */
export async function startServeSshHosts({
  store,
  runtime,
  rpc,
  registerCleanup
}: ServeSshHostsOptions): Promise<void> {
  setSshUnattended(true)
  registerCleanup(async () => {
    rpc.setMobileDesktopRelayHosts(null)
    registerManagedServerActions(null)
    await beginSshShutdown()
  })
  // No window sends requests here: the CLI and paired clients reach SSH through RPC.
  await startSshApplication({ store, runtime, register: () => {} })
  registerManagedServerActions(
    createManagedOrcadActions({
      getUserDataPath: getRuntimeEnvironmentRegistryRoot,
      getActiveEnvironmentId: () => store.getSettings().activeRuntimeEnvironmentId,
      invalidateTransport: invalidateRuntimeEnvironmentTransport,
      clearHostServerStatus: clearPublishedManagedServer,
      clearHostServerNotes: clearManagedServerNotes,
      store
    })
  )
  setSavedServerDesktopRetirement({ retireMobileDesktopRelayEnvironment })
  rpc.setMobileDesktopRelayHosts(
    createSharedSshRelayHosts(createRuntimeEnvironmentMobileRelayHosts(() => store))
  )
  // Reconnects every saved host; one that is down must not hold up this server's start.
  void startSavedRuntimeEnvironments(store, () => {}).catch((error: unknown) => {
    console.warn('[serve] Could not start the saved SSH hosts', error)
  })
}
