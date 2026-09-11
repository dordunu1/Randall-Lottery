import { NUMBER_COUNT } from './config'

/**
 * Local stand-in for the on-chain Zama draw.
 *
 * Matches `RandallPool._drawUniformWinning()`:
 *   - Four samples in [0, 63]; accept when raw < 60
 *   - winning = (raw % 30) + 1
 *   - First valid sample wins (r0 → r3)
 */
export function drawEncryptedNumber(): { ciphertext: string; number: number } {
  const samples: number[] = []
  for (let i = 0; i < 4; i += 1) {
    const entropy = new Uint8Array(1)
    crypto.getRandomValues(entropy)
    samples.push(entropy[0]! % 64)
  }

  let number = (samples[3]! % NUMBER_COUNT) + 1
  for (const raw of samples) {
    if (raw < 60) {
      number = (raw % NUMBER_COUNT) + 1
      break
    }
  }

  const tag = new Uint32Array(2)
  crypto.getRandomValues(tag)
  const ciphertext = `0x${tag[0]!.toString(16).padStart(8, '0')}${tag[1]!
    .toString(16)
    .padStart(8, '0')}…fhe`
  return { ciphertext, number }
}
