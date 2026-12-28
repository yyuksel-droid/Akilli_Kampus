const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const readline = require('node:readline/promises')

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    const username = (await rl.question('Sabit kullanıcı adı: ')).trim()
    const password = await rl.question('Sabit şifre (en az 6 karakter): ')
    if (!username || password.length < 6) {
      throw Error('Kullanıcı adı zorunlu ve şifre en az 6 karakter olmalıdır.')
    }
    const apiUrl = (await rl.question('REST API adresi [https://10.1.52.69:1880/api/v1/admin]: ')).trim() || 'https://10.1.52.69:1880/api/v1/admin'
    const apiModeRaw = (await rl.question('İstek biçimi (flux/json) [flux]: ')).trim().toLowerCase()
    const apiMode = apiModeRaw === 'json' ? 'json' : 'flux'
    const token = (await rl.question('Admin Token (yerel runtime.config.json içine yazılır): ')).trim()

    const salt = crypto.randomBytes(16).toString('hex')
    const hash = crypto.scryptSync(password, salt, 64).toString('hex')
    const outPath = path.join(__dirname, 'runtime.config.json')
    fs.writeFileSync(outPath, JSON.stringify({ username, salt, hash, apiUrl, apiMode, token }, null, 2), { mode: 0o600 })
    console.log('\nKaydedildi:', outPath)
    console.log('Uyarı: Bu dosya repoya eklenmemelidir (.gitignore içindedir).')
    console.log('Not: Kurulum paketinin içine eklenen token, paket içeriğini inceleyen kişilerce okunabilir.')
  } finally {
    rl.close()
  }
}

main().catch(err => {
  console.error('Hata:', err.message)
  process.exit(1)
})
