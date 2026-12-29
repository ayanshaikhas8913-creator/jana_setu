import {setTimeout as sleep} from 'node:timers/promises'

// Next proxies /v1 immediately on bind. Keep the public port closed until
// the API has started and its database health check passes.
const deadline = Date.now() + 120_000
while (true) {
  try {
    const response = await fetch('http://127.0.0.1:4310/v1/health', {
      signal: AbortSignal.timeout(3000)
    })
    if (response.ok && (await response.json()).status === 'ok') {
      console.log('API ready, starting web server')
      break
    }
  } catch {
    // The API process is still starting.
  }
  if (Date.now() >= deadline) throw new Error('API did not become healthy within two minutes')
  await sleep(500)
}
