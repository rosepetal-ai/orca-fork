/** Set in a headless server that manages SSH hosts: nobody there reads a host key fingerprint or
 *  answers a prompt, and it shares those hosts with its paired clients. */
let unattended = false

export function setSshUnattended(value: boolean): void {
  unattended = value
}

export function isSshUnattended(): boolean {
  return unattended
}
