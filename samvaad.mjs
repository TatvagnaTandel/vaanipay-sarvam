import { randomUUID } from 'node:crypto'

function fail(status, message) {
  return Object.assign(new Error(message), { status })
}

export function supportsCall(config) {
  const { SARVAM_VOICE_ORG_ID: org, SARVAM_VOICE_WORKSPACE_ID: workspace,
    SARVAM_VOICE_APP_ID: app, SARVAM_VOICE_API_KEY: key } = config ?? {}
  return [org, workspace, app].every(id => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id))
    && typeof key === 'string' && /^\S+$/.test(key.trim())
}

export async function callSession(config) {
  if (!supportsCall(config)) {
    throw fail(503, 'Configure the Sarvam Voice Agents IDs and API key to start a call.')
  }

  const { SARVAM_VOICE_ORG_ID: org, SARVAM_VOICE_WORKSPACE_ID: workspace,
    SARVAM_VOICE_APP_ID: app, SARVAM_VOICE_API_KEY: key } = config
  const endpoint = `https://apps.sarvam.ai/api/app-runtime/orgs/${org}/workspaces/${workspace}/apps/${app}/url?interaction_type=call`
  const signal = AbortSignal.timeout(10_000)
  let response
  try {
    response = await fetch(endpoint, { headers: { 'X-API-Key': key.trim() }, redirect: 'error', signal })
  } catch {
    if (signal.aborted) throw fail(504, 'Sarvam Voice Agents took too long to respond.')
    throw fail(502, 'Could not connect to Sarvam Voice Agents.')
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    if ([401, 403, 404].includes(response.status)) {
      throw fail(503, 'Check the Sarvam Voice Agents configuration and commit the agent version.')
    }
    if (response.status === 429) throw fail(429, 'Sarvam Voice Agents is busy. Try again shortly.')
    throw fail(502, 'Sarvam Voice Agents could not start a session.')
  }

  const result = await response.json().catch(() => null)
  if (signal.aborted) throw fail(504, 'Sarvam Voice Agents took too long to respond.')
  const url = typeof result?.url === 'string' ? result.url.trim() : ''
  const socket = URL.parse(url)
  if (socket?.protocol !== 'wss:' || socket.username || socket.password || url.includes('#') ||
      (socket.hostname !== 'sarvam.ai' && !socket.hostname.endsWith('.sarvam.ai'))) {
    throw fail(502, 'Sarvam Voice Agents returned an invalid session URL.')
  }

  // Preserve the query signing bytes and append the parameters used by Sarvam’s voice SDK.
  const params = `user_identifier=${randomUUID()}&user_identifier_type=custom&input_sample_rate=16000&output_sample_rate=16000&interaction_type=call`
  const separator = socket.search ? '&' : url.endsWith('?') ? '' : '?'
  return { url: `${url}${separator}${params}` }
}
