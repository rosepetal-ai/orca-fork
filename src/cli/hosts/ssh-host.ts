import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { parseHostFlag } from './execution-host-flag'
import {
  ambiguousSshTargets,
  fetchSshTargetSummaries,
  findSshTargetByName,
  type SshTargetSummary
} from './host-selector-alternatives'
import { MANAGED_SERVER_ACTION_TIMEOUT_MS } from './managed-server'

/** Saves and connects SSH hosts of this machine's own Orca, with this machine's SSH credentials. */
export const SSH_HOST_HANDLERS: Record<string, CommandHandler> = {
  'host add': async ({ client, flags, json }) => {
    rejectRemote(flags, 'host add')
    const label = getRequiredStringFlag(flags, 'name')
    const { username, host } = parseAddress(getRequiredStringFlag(flags, 'address'))
    const identityFile = getOptionalStringFlag(flags, 'identity-file')
    const { targets } = await fetchSshTargetSummaries(client)
    if (findSshTargetByName(targets, label) || ambiguousSshTargets(targets, label).length > 0) {
      throw new RuntimeClientError(
        'invalid_argument',
        `An SSH host named "${label}" is already saved.`
      )
    }
    const response = await client.call('ssh.addTarget', {
      target: {
        label,
        host,
        configHost: host,
        port: parsePort(getOptionalStringFlag(flags, 'port')),
        username,
        ...(identityFile ? { identityFile, identitiesOnly: true } : {})
      }
    })
    const saved = summarize(response.result.target)
    printResult(
      { ...response, result: { host: saved } },
      json,
      () => `Saved ${saved.name}. Connect it with \`orca host connect --host ssh:${saved.id}\`.`
    )
  },
  'host connect': async ({ client, flags, json }) => {
    rejectRemote(flags, 'host connect')
    const target = await requireSavedHost(client, flags)
    const response = await client.call(
      'ssh.connect',
      { targetId: target.id },
      { timeoutMs: MANAGED_SERVER_ACTION_TIMEOUT_MS }
    )
    printResult(
      { ...response, result: { host: summarize(target), ...response.result } },
      json,
      () => `Connected to ${target.label}.`
    )
  }
}

async function requireSavedHost(
  client: Parameters<CommandHandler>[0]['client'],
  flags: Map<string, string | boolean>
): Promise<SshTargetSummary> {
  const host = parseHostFlag(flags)
  const { targets } = await fetchSshTargetSummaries(client)
  const named =
    host?.kind === 'ssh' ? host.targetId : host?.kind === 'alias' ? host.alias : undefined
  const target = named === undefined ? undefined : findSshTargetByName(targets, named)
  if (!target) {
    throw new RuntimeClientError(
      'invalid_argument',
      named === undefined
        ? 'Missing required --host <name|ssh:target-id>'
        : `No single saved SSH host matches "${named}".`,
      { nextSteps: ['Run `orca host list` to see each SSH target and its --host flag.'] }
    )
  }
  return target
}

function summarize({ id, label }: SshTargetSummary): { kind: 'ssh'; id: string; name: string } {
  return { kind: 'ssh', id, name: label }
}

function parseAddress(address: string): { username: string; host: string } {
  const at = address.lastIndexOf('@')
  const host = address.slice(at + 1)
  // A leading dash would reach ssh as an option.
  if (!host || host.startsWith('-') || /\s/.test(address) || at === 0) {
    throw new RuntimeClientError('invalid_argument', '--address must be <host> or <user>@<host>')
  }
  return { username: at === -1 ? '' : address.slice(0, at), host }
}

function parsePort(value: string | undefined): number {
  const port = value === undefined ? 22 : Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new RuntimeClientError('invalid_argument', '--port must be a number from 1 to 65535')
  }
  return port
}

function rejectRemote(flags: Map<string, string | boolean>, command: string): void {
  rejectRemoteSelectionFlags(
    flags,
    `\`orca ${command}\`. It uses this machine’s own SSH hosts and credentials.`,
    { nextSteps: [`Run \`orca ${command}\` on that machine, or drop the flag.`] }
  )
}
