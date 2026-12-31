/** What a headless server relays to its paired clients: the SSH hosts it manages, and nothing else. */
import { listEnvironments } from '#shared/remote-runtime/host-store/runtime-environment-store'
import { getManagedOrcadSshTargetId } from '#shared/execution-host/managed-orcad-execution-host'
import type { MobileDesktopRelayHosts } from '../../mobile-desktop-relay/mobile-desktop-relay-hosts'
import { getRuntimeEnvironmentRegistryRoot } from '../catalog/runtime-environment-registry-root'
import { findRelayableEnvironment } from './relayable-runtime-environments'

/** Servers this one is itself paired to are someone else's: they are neither listed nor reached. */
export function createSharedSshRelayHosts(base: MobileDesktopRelayHosts): MobileDesktopRelayHosts {
  const userDataPath = getRuntimeEnvironmentRegistryRoot()
  const isShared = async (environmentId: string): Promise<boolean> => {
    const found = await findRelayableEnvironment(userDataPath, environmentId)
    return found !== undefined && getManagedOrcadSshTargetId(found.environment) !== null
  }
  return {
    ...base,
    sharesSshHosts: true,
    list: async () => {
      const listing = await base.list()
      return {
        ...listing,
        environments: listing.environments
          .filter((environment) => getManagedOrcadSshTargetId(environment) !== null)
          .map((environment) => ({ ...environment, sharedSshHost: true as const }))
      }
    },
    isOwnWslHost: isShared,
    configuredIds: async () =>
      (await listEnvironments(userDataPath))
        .filter((environment) => getManagedOrcadSshTargetId(environment) !== null)
        .map((environment) => environment.id),
    resolve: async (environmentId, ...request) =>
      (await isShared(environmentId)) ? base.resolve(environmentId, ...request) : null
  }
}
