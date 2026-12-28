function requireSecureEndpoint(endpoint) {
  const { protocol, hostname } = new URL(endpoint)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
  if (protocol !== 'https:' && !(local && protocol === 'http:')) {
    throw new Error('Kamp?s API anahtar? i?in HTTPS gerekli. CAMPUS_API_URL veya CAMPUS_API_BASE ayar?n? kontrol edin.')
  }
}

module.exports = { requireSecureEndpoint }
