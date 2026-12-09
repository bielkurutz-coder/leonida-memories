const { VITE_SUPABASE_URL: endpoint, VITE_SUPABASE_PUBLISHABLE_KEY: key = '' } = process.env

function hasPublicEndpoint(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
  } catch {
    return false
  }
}

function hasPublicKey(value) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true
  const parts = value.split('.')
  if (parts.length !== 3) return false
  try {
    // Older projects also expose a browser key as a JWT with the anon role.
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return payload.role === 'anon'
  } catch {
    return false
  }
}

if (!hasPublicEndpoint(endpoint)) {
  throw new Error('Set VITE_SUPABASE_URL to the public HTTPS endpoint of the album project.')
}
if (!hasPublicKey(key)) {
  throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY to the public browser key of the album project.')
}
