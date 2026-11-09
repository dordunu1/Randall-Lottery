import { FhevmType } from '@fhevm/hardhat-plugin'
import type { HardhatEthersSigner } from '@nomicfoundation/hardhat-ethers/signers'
import { time } from '@nomicfoundation/hardhat-network-helpers'
import { expect } from 'chai'
import type { Contract, ContractTransactionResponse } from 'ethers'
import { ethers, fhevm } from 'hardhat'

const PRICE = 1_000_000n
const HOUSE_BPS = 1500n
const ROUND = 300
const MAX_U48 = 2n ** 48n - 1n
const HCU_TX_CAP = 20_000_000
const HCU_DEPTH_CAP = 5_000_000

const ST = { Open: 0, Drawing: 1, Scoring: 2, Splitting: 3, Crediting: 4, Settled: 5 }

type Fixture = {
  randall: Contract
  token: Contract
  house: HardhatEthersSigner
  players: HardhatEthersSigner[]
  randallAddr: string
  tokenAddr: string
}

async function deploy(): Promise<Fixture> {
  const [house, ...players] = await ethers.getSigners()
  const token = (await ethers.deployContract('MockCUSDC')) as unknown as Contract
  const tokenAddr = await token.getAddress()
  const randall = (await ethers.deployContract('Randall', [tokenAddr, house.address, ROUND])) as unknown as Contract
  const randallAddr = await randall.getAddress()
  await fhevm.assertCoprocessorInitialized(randall, 'Randall')
  return { randall, token, house, players, randallAddr, tokenAddr }
}

async function fund(f: Fixture, who: HardhatEthersSigner, amount: bigint) {
  await (await f.token.mint(who.address, amount)).wait()
  await (await (f.token.connect(who) as Contract).setOperator(f.randallAddr, MAX_U48)).wait()
}

async function enterSlip(f: Fixture, who: HardhatEthersSigner, tiles: number[], mult: number) {
  const input = fhevm.createEncryptedInput(f.randallAddr, who.address)
  for (const t of tiles) input.add8(t)
  input.add8(mult)
  const enc = await input.encrypt()
  const tx: ContractTransactionResponse = await (f.randall.connect(who) as Contract).enter(
    enc.handles.slice(0, 5),
    enc.handles[5],
    enc.inputProof,
  )
  return tx.wait()
}

async function userU64(f: Fixture, handle: string, who: HardhatEthersSigner, contract = f.randallAddr) {
  if (handle === ethers.ZeroHash) return 0n
  return fhevm.userDecryptEuint(FhevmType.euint64, handle, contract, who)
}

async function balanceOf(f: Fixture, who: HardhatEthersSigner) {
  const handle: string = await f.token.confidentialBalanceOf(who.address)
  return userU64(f, handle, who, f.tokenAddr)
}

function clearOf(res: { clearValues: Record<string, unknown> }, handle: string): bigint {
  const key = Object.keys(res.clearValues).find((k) => k.toLowerCase() === handle.toLowerCase())
  if (!key) throw new Error(`no clear value for ${handle}`)
  return BigInt(res.clearValues[key] as bigint)
}

/** Drives draw → reveal → score → finalize → credit for the current round. */
async function settleRound(f: Fixture, batch = 8) {
  const roundId: bigint = await f.randall.currentRoundId()
  await (await f.randall.draw()).wait()

  let r = await f.randall.getRound(roundId)
  const winRes = await fhevm.publicDecrypt([r.encryptedWinning])
  const winning = Number(clearOf(winRes, r.encryptedWinning))
  await (await f.randall.revealWinning(winRes.abiEncodedClearValues, winRes.decryptionProof)).wait()

  const scoreReceipts = []
  do {
    scoreReceipts.push(await (await f.randall.scoreBatch(batch)).wait())
    r = await f.randall.getRound(roundId)
  } while (Number(r.status) === ST.Scoring)

  const hRes = await fhevm.publicDecrypt([r.encryptedWinningTickets])
  const winningTickets = clearOf(hRes, r.encryptedWinningTickets)
  const finalizeReceipt = await (
    await f.randall.finalize(hRes.abiEncodedClearValues, hRes.decryptionProof)
  ).wait()

  const creditReceipts = []
  r = await f.randall.getRound(roundId)
  while (Number(r.status) === ST.Crediting) {
    creditReceipts.push(await (await f.randall.creditBatch(batch)).wait())
    r = await f.randall.getRound(roundId)
  }
  return { roundId, winning, winningTickets, scoreReceipts, finalizeReceipt, creditReceipts }
}

function expectWithinHCU(receipt: unknown, label: string) {
  const info = fhevm.computeTransactionHCU(receipt as never)
  console.log(`      HCU ${label}: total ${info.globalHCU.toLocaleString()} · depth ${info.maxHCUDepth.toLocaleString()}`)
  expect(info.globalHCU).to.be.lessThan(HCU_TX_CAP)
  expect(info.maxHCUDepth).to.be.lessThan(HCU_DEPTH_CAP)
}

describe('Randall', function () {
  before(function () {
    if (!fhevm.isMock) this.skip()
  })

  it('settles a round confidentially: one winner, losers credited zero, exact pot split', async function () {
    const f = await deploy()
    const mults = [1, 2, 3, 5, 1, 2]
    const six = f.players.slice(0, 6)

    for (let i = 0; i < 6; i++) {
      await fund(f, six[i], 100n * PRICE)
      const tiles = [1, 2, 3, 4, 5].map((k) => i * 5 + k)
      const receipt = await enterSlip(f, six[i], tiles, mults[i])
      if (i === 0) expectWithinHCU(receipt, 'enter')
    }

    const pot = mults.reduce((acc, m) => acc + 5n * BigInt(m) * PRICE, 0n)
    for (let i = 0; i < 6; i++) {
      expect(await balanceOf(f, six[i])).to.equal(100n * PRICE - 5n * BigInt(mults[i]) * PRICE)
    }

    await time.increase(ROUND + 1)
    const out = await settleRound(f)
    out.scoreReceipts.forEach((rc, i) => expectWithinHCU(rc, `scoreBatch #${i}`))
    expectWithinHCU(out.finalizeReceipt, 'finalize')
    out.creditReceipts.forEach((rc, i) => expectWithinHCU(rc, `creditBatch #${i}`))

    const winnerIdx = Math.floor((out.winning - 1) / 5)
    expect(out.winningTickets).to.equal(BigInt(mults[winnerIdx]))

    const houseCut = (pot * HOUSE_BPS) / 10_000n
    const perTicket = (pot - houseCut) / out.winningTickets
    const payout = perTicket * out.winningTickets

    for (let i = 0; i < 6; i++) {
      const pending = await userU64(f, await f.randall.pendingOf(six[i].address), six[i])
      expect(pending).to.equal(i === winnerIdx ? payout : 0n)
    }

    const fees = await userU64(f, await f.randall.houseFeesHandle(), f.house)
    expect(fees + payout).to.equal(pot)

    const before = await balanceOf(f, six[winnerIdx])
    await (await (f.randall.connect(six[winnerIdx]) as Contract).claim()).wait()
    expect(await balanceOf(f, six[winnerIdx])).to.equal(before + payout)
    expect(await userU64(f, await f.randall.pendingOf(six[winnerIdx].address), six[winnerIdx])).to.equal(0n)

    const loser = six[(winnerIdx + 1) % 6]
    const loserBefore = await balanceOf(f, loser)
    await (await (f.randall.connect(loser) as Contract).claim()).wait()
    expect(await balanceOf(f, loser)).to.equal(loserBefore)

    const nextId: bigint = await f.randall.currentRoundId()
    expect(nextId).to.equal(out.roundId + 1n)
  })

  it('keeps volume private until the house reveals it', async function () {
    const f = await deploy()
    const [a, b] = f.players
    await fund(f, a, 50n * PRICE)
    await fund(f, b, 50n * PRICE)
    await enterSlip(f, a, [1, 2, 0, 0, 0], 3)
    await enterSlip(f, b, [7, 0, 0, 0, 0], 1)

    const handle: string = await f.randall.volumeHandle()
    expect(await userU64(f, handle, f.house)).to.equal(7n * PRICE)
    await expect(fhevm.publicDecrypt([handle])).to.be.rejected

    await expect((f.randall.connect(a) as Contract).revealVolume()).to.be.revertedWithCustomError(
      f.randall,
      'NotHouse',
    )
    await (await f.randall.revealVolume()).wait()
    const res = await fhevm.publicDecrypt([handle])
    expect(clearOf(res, handle)).to.equal(7n * PRICE)
    expect(await f.randall.lastVolumeRevealHandle()).to.equal(handle)
    await expect(f.randall.revealVolume()).to.be.revertedWithCustomError(f.randall, 'AlreadyRevealed')
  })

  it('voids an underfunded slip without revealing it', async function () {
    const f = await deploy()
    const [rich, poor] = f.players
    await fund(f, rich, 50n * PRICE)
    await fund(f, poor, 2n * PRICE)

    await enterSlip(f, rich, [1, 2, 3, 4, 5], 1)
    await enterSlip(f, poor, [6, 7, 8, 9, 10], 5)

    expect(await balanceOf(f, poor)).to.equal(2n * PRICE)
    const slip = await f.randall.slipOf(1n, poor.address)
    expect(await userU64(f, slip.stake, poor)).to.equal(0n)
    expect(await fhevm.userDecryptEuint(FhevmType.euint8, slip.multiplier, f.randallAddr, poor)).to.equal(0n)
    expect(await userU64(f, await f.randall.volumeHandle(), f.house)).to.equal(5n * PRICE)
  })

  it('treats out-of-range tiles as empty and an invalid multiplier as void', async function () {
    const f = await deploy()
    const [a, b] = f.players
    await fund(f, a, 50n * PRICE)
    await fund(f, b, 50n * PRICE)

    await enterSlip(f, a, [0, 31, 200, 4, 5], 2)
    expect(await balanceOf(f, a)).to.equal(46n * PRICE)

    await enterSlip(f, b, [1, 2, 3, 4, 5], 9)
    expect(await balanceOf(f, b)).to.equal(50n * PRICE)
  })

  it('refunds a solo player and rolls an empty round', async function () {
    const f = await deploy()
    const [a] = f.players
    await fund(f, a, 20n * PRICE)

    await time.increase(ROUND + 1)
    await (await f.randall.closeRound()).wait()
    expect(await f.randall.currentRoundId()).to.equal(2n)

    await enterSlip(f, a, [3, 4, 0, 0, 0], 2)
    expect(await balanceOf(f, a)).to.equal(16n * PRICE)
    await expect(f.randall.draw()).to.be.revertedWithCustomError(f.randall, 'RoundLive')

    await (await (f.randall.connect(a) as Contract).soloExit()).wait()
    expect(await balanceOf(f, a)).to.equal(20n * PRICE)
    expect(await userU64(f, await f.randall.volumeHandle(), f.house)).to.equal(0n)
    expect(await f.randall.currentRoundId()).to.equal(3n)
  })

  it('rolls the whole pot when nobody hits', async function () {
    const f = await deploy()
    const [a, b] = f.players
    await fund(f, a, 50n * PRICE)
    await fund(f, b, 50n * PRICE)

    for (let attempt = 0; attempt < 6; attempt++) {
      await enterSlip(f, a, [1, 0, 0, 0, 0], 1)
      await enterSlip(f, b, [2, 0, 0, 0, 0], 1)
      await time.increase(ROUND + 1)
      const feesBefore = await userU64(f, await f.randall.houseFeesHandle(), f.house)
      const out = await settleRound(f)
      if (out.winningTickets === 0n) {
        const potHandle: string = await f.randall.potHandle(out.roundId + 1n)
        expect(potHandle).to.not.equal(ethers.ZeroHash)
        expect(await userU64(f, await f.randall.houseFeesHandle(), f.house)).to.equal(feesBefore)
        expect(out.creditReceipts).to.have.length(0)
        return
      }
    }
    this.skip()
  })

  it('pause freezes every mutating call except setPaused, house only', async function () {
    const f = await deploy()
    const [a] = f.players
    await fund(f, a, 10n * PRICE)

    await expect((f.randall.connect(a) as Contract).setPaused(true)).to.be.revertedWithCustomError(
      f.randall,
      'NotHouse',
    )
    await (await f.randall.setPaused(true)).wait()

    const input = fhevm.createEncryptedInput(f.randallAddr, a.address)
    for (const t of [1, 2, 3, 4, 5, 1]) input.add8(t)
    const enc = await input.encrypt()
    // staticCall: plugin 0.13.0-1 sometimes asserts while decorating a reverted eth_sendTransaction.
    await expect(
      (f.randall.connect(a) as Contract).enter.staticCall(enc.handles.slice(0, 5), enc.handles[5], enc.inputProof),
    ).to.be.revertedWithCustomError(f.randall, 'Paused')
    await expect(f.randall.closeRound.staticCall()).to.be.revertedWithCustomError(f.randall, 'Paused')
    await expect(f.randall.revealVolume.staticCall()).to.be.revertedWithCustomError(f.randall, 'Paused')
    await expect(f.randall.setRoundDuration.staticCall(120)).to.be.revertedWithCustomError(f.randall, 'Paused')
    await expect((f.randall.connect(a) as Contract).claim.staticCall()).to.be.revertedWithCustomError(
      f.randall,
      'Paused',
    )

    await (await f.randall.setPaused(false)).wait()
    await enterSlip(f, a, [1, 2, 3, 4, 5], 1)
    expect(await balanceOf(f, a)).to.equal(5n * PRICE)
  })

  it('rejects a second slip in the same round', async function () {
    const f = await deploy()
    const [a] = f.players
    await fund(f, a, 50n * PRICE)
    await enterSlip(f, a, [1, 2, 3, 4, 5], 1)
    const input = fhevm.createEncryptedInput(f.randallAddr, a.address)
    for (const t of [6, 7, 8, 9, 10, 1]) input.add8(t)
    const enc = await input.encrypt()
    await expect(
      (f.randall.connect(a) as Contract).enter.staticCall(enc.handles.slice(0, 5), enc.handles[5], enc.inputProof),
    ).to.be.revertedWithCustomError(f.randall, 'AlreadyEntered')
  })

  it('fits a full 8-player batch inside the HCU caps', async function () {
    const f = await deploy()
    const eight = f.players.slice(0, 8)
    for (let i = 0; i < 8; i++) {
      await fund(f, eight[i], 100n * PRICE)
      await enterSlip(f, eight[i], [1, 2, 3, 4, 5].map((k) => ((i * 4 + k - 1) % 30) + 1), 5)
    }
    await time.increase(ROUND + 1)
    const out = await settleRound(f, 8)
    expect(out.scoreReceipts).to.have.length(1)
    expectWithinHCU(out.scoreReceipts[0], 'scoreBatch(8)')
    if (out.creditReceipts.length) expectWithinHCU(out.creditReceipts[0], 'creditBatch(8)')
  })
})
