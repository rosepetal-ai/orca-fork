import {
  ORCAD_SHARED_SSH_HOST_ENV,
  ORCAD_WSL_HOST_ENV
} from '#shared/remote-runtime/serve-supervisor/orcad-server-launch-env'

/** Runtime children live only on an orcad a headless server started on an SSH host it shares, or one
 *  a Windows desktop launched in its own WSL distro: it sets the WSL host marker, and WSL sets the
 *  distro variables (env only, never a blocking probe). */
export function hostsRuntimeChildren(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): boolean {
  if (env[ORCAD_SHARED_SSH_HOST_ENV] === '1' && env[ORCAD_WSL_HOST_ENV] !== '1') {
    return true
  }
  return (
    platform === 'linux' &&
    env[ORCAD_WSL_HOST_ENV] === '1' &&
    Boolean(env.WSL_DISTRO_NAME?.trim() || env.WSL_INTEROP?.trim())
  )
}
