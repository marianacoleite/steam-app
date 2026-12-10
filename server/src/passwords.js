import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb)

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = (await scrypt(password, salt, 32)).toString('hex')
  return { salt, hash }
}

export async function verifyPassword(password, salt, hash) {
  const next = await scrypt(password, salt, 32)
  const prev = Buffer.from(hash, 'hex')
  if (next.length !== prev.length) return false
  return timingSafeEqual(next, prev)
}

export function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}
