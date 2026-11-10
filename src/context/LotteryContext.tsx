import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react'
import {
  DRAW_SPIN_MS,
  LOCK_MS,
  MAX_PICKS,
  NUMBERS,
  RESULT_HOLD_MS,
  ROUND_SECONDS,
  STARTING_BALANCE,
  TICKET_PRICE,
  YOU,
  type Multiplier,
} from '@/lib/config'
import { drawEncryptedNumber } from '@/lib/fhe'
import {
  coldNumbers,
  hotNumbers,
  occupancyMap,
  potValue,
  settleRound,
  yoursMap,
  type Activity,
  type Phase,
  type RoundResult,
  type Ticket,
} from '@/lib/game'
import { randomHex, shuffle, uid, vibrate } from '@/lib/utils'
import { isPoolLive, usePoolState } from '@/hooks/usePoolState'

type Wallet = {
  connected: boolean
  address: string
  balance: number
  source: 'demo' | 'wallet'
}

type State = {
  round: number
  phase: Phase
  roundEndsAt: number
  tickets: Ticket[]
  selected: number[]
  multiplier: Multiplier
  flashNumber: number | null
  winningNumber: number | null
  ciphertext: string | null
  /** Live round whose ball is spinning / on the payline. */
  drawRound: number | null
  drawNonce: number
  history: RoundResult[]
  activity: Activity[]
  wallet: Wallet
  lastPayout: number
  pendingClaim: number
  rollover: number
  totalVolume: number
  roundDeposited: number
  now: number
  toast: string | null
}

type Action =
  | { type: 'tick'; now: number }
  | { type: 'toggle'; number: number }
  | { type: 'setSelected'; numbers: number[] }
  | { type: 'setMultiplier'; multiplier: Multiplier }
  | { type: 'clear' }
  | { type: 'connect'; address?: string; source?: Wallet['source'] }
  | { type: 'disconnect' }
  | { type: 'buy' }
  | { type: 'lock' }
  | { type: 'startDraw'; winningNumber: number; ciphertext: string; round?: number }
  | {
      type: 'reveal'
      chain?: { round: number; winningTickets: number | null }
    }
  | { type: 'settleBall'; round: number; winningTickets: number }
  | { type: 'claim' }
  | { type: 'nextRound' }
  | { type: 'syncOpen'; round: number; endsAt: number }
  | { type: 'dismissToast' }
  | { type: 'showToast'; text: string }

const WALLET_KEY = 'randall.wallet'

function loadWallet(): Wallet {
  try {
    const raw = sessionStorage.getItem(WALLET_KEY)
    if (!raw) {
      return { connected: false, address: '', balance: STARTING_BALANCE, source: 'demo' }
    }
    const parsed = JSON.parse(raw) as Wallet
    return {
      connected: Boolean(parsed.connected),
      address: parsed.address || '',
      balance: typeof parsed.balance === 'number' ? parsed.balance : STARTING_BALANCE,
      source: parsed.source === 'wallet' ? 'wallet' : 'demo',
    }
  } catch {
    return { connected: false, address: '', balance: STARTING_BALANCE, source: 'demo' }
  }
}

function persistWallet(wallet: Wallet) {
  sessionStorage.setItem(WALLET_KEY, JSON.stringify(wallet))
}

function pushActivity(list: Activity[], item: Omit<Activity, 'id' | 'at'> & { at?: number }): Activity[] {
  const next: Activity = {
    id: uid('act'),
    at: item.at ?? Date.now(),
    text: item.text,
    kind: item.kind,
  }
  return [next, ...list].slice(0, 28)
}

function capPicks(numbers: number[]) {
  const unique = [...new Set(numbers)].sort((a, b) => a - b)
  return unique.slice(0, MAX_PICKS)
}

function initialState(): State {
  const now = Date.now()
  const waiting = !isPoolLive()
  return {
    round: 1,
    phase: waiting ? 'waiting' : 'waiting',
    roundEndsAt: 0,
    tickets: [],
    selected: [],
    multiplier: 1,
    flashNumber: null,
    winningNumber: null,
    ciphertext: null,
    drawRound: null,
    drawNonce: 0,
    history: [],
    activity: [
      {
        id: uid('act'),
        at: now,
        text: waiting
          ? 'Deploy the pool and start the keeper to open the table.'
          : 'Syncing round from chain…',
        kind: 'system',
      },
    ],
    wallet: loadWallet(),
    lastPayout: 0,
    pendingClaim: 0,
    rollover: 0,
    totalVolume: 0,
    roundDeposited: 0,
    now,
    toast: null,
  }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'tick': {
      if (state.phase === 'open' && action.now >= state.roundEndsAt) {
        return { ...state, now: action.now, phase: 'locking', flashNumber: null }
      }
      return { ...state, now: action.now }
    }
    case 'toggle': {
      const has = state.selected.includes(action.number)
      if (!has && state.selected.length >= MAX_PICKS) {
        return { ...state, toast: 'Five numbers max on a slip.' }
      }
      const selected = has
        ? state.selected.filter((n) => n !== action.number)
        : [...state.selected, action.number].sort((a, b) => a - b)
      return { ...state, selected }
    }
    case 'setSelected':
      return { ...state, selected: capPicks(action.numbers) }
    case 'setMultiplier':
      return { ...state, multiplier: action.multiplier }
    case 'clear':
      return { ...state, selected: [] }
    case 'connect': {
      const source = action.source ?? state.wallet.source ?? 'demo'
      const wallet: Wallet = {
        connected: true,
        address: action.address || state.wallet.address || `0x${randomHex(8)}`,
        balance: state.wallet.balance || STARTING_BALANCE,
        source,
      }
      persistWallet(wallet)
      // Don't push a fake "seated with 500 USDC" demo line into the floor ticker.
      return { ...state, wallet }
    }
    case 'disconnect': {
      const wallet = { ...state.wallet, connected: false }
      persistWallet(wallet)
      return { ...state, wallet }
    }
    case 'buy': {
      if (state.phase !== 'open' || !state.wallet.connected || state.selected.length === 0) {
        return state
      }
      if (state.selected.length > MAX_PICKS) {
        return { ...state, toast: 'Five numbers max on a slip.' }
      }
      const cost = state.selected.length * TICKET_PRICE * state.multiplier
      if (cost > state.wallet.balance) {
        return { ...state, toast: 'Not enough USDC for that slip.' }
      }
      const tickets: Ticket[] = []
      for (const number of state.selected) {
        for (let i = 0; i < state.multiplier; i += 1) {
          tickets.push({
            id: uid('you'),
            number,
            owner: YOU,
            label: 'You',
          })
        }
      }
      const wallet = { ...state.wallet, balance: state.wallet.balance - cost }
      persistWallet(wallet)
      const flashNumber = state.selected[state.selected.length - 1] ?? null
      return {
        ...state,
        tickets: [...state.tickets, ...tickets],
        selected: [],
        wallet,
        flashNumber,
        totalVolume: state.totalVolume + cost,
        roundDeposited: state.roundDeposited + cost,
        toast: `Locked ${tickets.length} ticket${tickets.length === 1 ? '' : 's'} · ${cost} USDC`,
        activity: pushActivity(state.activity, {
          kind: 'buy',
          text: `You bought ${formatList(state.selected)} ×${state.multiplier}.`,
        }),
      }
    }
    case 'lock':
      if (state.phase !== 'open' && state.phase !== 'waiting') return state
      return { ...state, phase: 'locking', flashNumber: null }
    case 'startDraw':
      return {
        ...state,
        phase: 'drawing',
        winningNumber: action.winningNumber,
        ciphertext: action.ciphertext,
        drawRound: action.round ?? state.round,
        drawNonce: state.drawNonce + 1,
        activity: pushActivity(state.activity, {
          kind: 'draw',
          text: action.round
            ? 'KMS-signed public decryption verified on-chain. The wheel is landing.'
            : 'Zama FHE sampled encrypted entropy. Public decrypt is next.',
        }),
      }
    case 'reveal': {
      if (state.winningNumber == null) return state

      if (action.chain) {
        const h = action.chain.winningTickets
        const result: RoundResult = {
          round: action.chain.round,
          winningNumber: state.winningNumber,
          pot: 0,
          prize: 0,
          houseCut: 0,
          winnerTickets: h ?? 0,
          youWon: 0,
          rollover: h === 0,
          settled: h != null,
        }
        return {
          ...state,
          phase: 'revealed',
          // Personal hit is unknown until the player decrypts — TableAudio / Confetti
          // read usePersonalOutcome instead of this field on the live path.
          lastPayout: 0,
          history: [result, ...state.history.filter((h) => h.round !== action.chain!.round)].slice(
            0,
            10,
          ),
          activity: pushActivity(state.activity, {
            kind: 'draw',
            text:
              h == null
                ? `Ball ${state.winningNumber}. Scoring sealed slips under FHE…`
                : ballText(state.winningNumber, h),
          }),
          toast: `Ball ${state.winningNumber}`,
        }
      }

      const settled = settleRound(state.tickets, state.winningNumber, state.rollover)
      const result: RoundResult = {
        round: state.round,
        winningNumber: state.winningNumber,
        pot: settled.pot,
        prize: settled.prize,
        houseCut: settled.houseCut,
        winnerTickets: settled.winnerTickets,
        youWon: settled.youWon,
        rollover: settled.rollover,
      }
      const winText = settled.rollover
        ? `No seats on ${state.winningNumber}. ${settled.pot.toFixed(0)} USDC rolls over.`
        : `Number ${state.winningNumber} hits. House 15%. ${settled.winnerTickets} ticket${settled.winnerTickets === 1 ? '' : 's'} split ${settled.prize.toFixed(0)} USDC.`
      return {
        ...state,
        phase: 'revealed',
        lastPayout: settled.youWon,
        pendingClaim: state.pendingClaim + settled.youWon,
        rollover: settled.nextRollover,
        history: [result, ...state.history].slice(0, 10),
        activity: pushActivity(state.activity, {
          kind: settled.youWon > 0 ? 'win' : 'draw',
          text:
            settled.youWon > 0
              ? `You won ${settled.youWon.toFixed(2)} USDC on ${state.winningNumber}. Claim when ready.`
              : winText,
        }),
        toast:
          settled.youWon > 0
            ? `You won ${settled.youWon.toFixed(2)} USDC — claim it`
            : settled.rollover
              ? 'Rollover — nobody sat on that number'
              : 'Draw complete',
      }
    }
    case 'settleBall': {
      const row = state.history.find((h) => h.round === action.round)
      if (!row || row.settled) return state
      const h = action.winningTickets
      return {
        ...state,
        history: state.history.map((r) =>
          r.round === action.round ? { ...r, winnerTickets: h, rollover: h === 0, settled: true } : r,
        ),
        activity: pushActivity(state.activity, { kind: 'draw', text: ballText(row.winningNumber, h) }),
        toast: h === 0 ? `Ball ${row.winningNumber} — rollover` : `${h} winning ticket${h === 1 ? '' : 's'} on ${row.winningNumber}`,
      }
    }
    case 'syncOpen': {
      if (state.phase === 'drawing') return state
      return {
        ...state,
        round: action.round,
        phase: 'open',
        roundEndsAt: action.endsAt,
        tickets: [],
        selected: state.selected,
        flashNumber: null,
        winningNumber: null,
        ciphertext: null,
        drawRound: null,
        lastPayout: 0,
        now: Date.now(),
      }
    }
    case 'claim': {
      if (state.pendingClaim <= 0) return state
      const wallet = { ...state.wallet, balance: state.wallet.balance + state.pendingClaim }
      persistWallet(wallet)
      const amount = state.pendingClaim
      return {
        ...state,
        wallet,
        pendingClaim: 0,
        toast: `Claimed ${amount.toFixed(2)} USDC`,
        activity: pushActivity(state.activity, {
          kind: 'win',
          text: `You claimed ${amount.toFixed(2)} USDC.`,
        }),
      }
    }
    case 'nextRound': {
      const now = Date.now()
      return {
        ...state,
        round: state.round + 1,
        phase: 'open',
        roundEndsAt: now + ROUND_SECONDS * 1000,
        tickets: [],
        selected: [],
        flashNumber: null,
        winningNumber: null,
        ciphertext: null,
        lastPayout: 0,
        now,
        roundDeposited: 0,
        activity: pushActivity(state.activity, {
          kind: 'round',
          text:
            state.rollover > 0
              ? `Round ${state.round + 1} opens with a ${state.rollover.toFixed(0)} USDC rollover.`
              : `Round ${state.round + 1} is live. Five numbers max.`,
        }),
      }
    }
    case 'dismissToast':
      return { ...state, toast: null }
    case 'showToast':
      return { ...state, toast: action.text }
    default:
      return state
  }
}

function ballText(winningNumber: number, winningTickets: number) {
  return winningTickets === 0
    ? `No sealed tickets on ${winningNumber}. Encrypted pot rolls over.`
    : `Number ${winningNumber} hit ${winningTickets} sealed ticket${winningTickets === 1 ? '' : 's'}. Winners stay encrypted — decrypt your wallet to check.`
}

function formatList(numbers: number[]) {
  if (numbers.length <= 4) return numbers.map((n) => `#${n}`).join(' · ')
  return `${numbers.length} numbers`
}

type LotteryContextValue = Omit<State, 'now'> & {
  pot: number
  cost: number
  occupancy: number[]
  yours: number[]
  canBuy: boolean
  toggle: (n: number) => void
  applyPreset: (key: string) => void
  setMultiplier: (m: Multiplier) => void
  clear: () => void
  buy: () => void
  connect: (address?: string, source?: Wallet['source']) => void
  disconnect: () => void
  claim: () => void
  dismissToast: () => void
  showToast: (text: string) => void
}

const LotteryContext = createContext<LotteryContextValue | null>(null)

export function LotteryProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const pool = usePoolState()
  const live = pool.live
  const animatedRoundRef = useRef(0)
  const seededBallsRef = useRef(false)

  /** H for a live round once the chain has published it, else null (still scoring). */
  const knownTickets = useCallback(
    (round: number | null): number | null => {
      if (round == null) return null
      const ball = pool.recentBalls.find((b) => b.round === round)
      if (ball) return ball.winningTickets
      if (pool.roundId === round && (pool.status === 'splitting' || pool.status === 'crediting')) {
        return pool.winningTickets
      }
      return null
    },
    [pool.recentBalls, pool.roundId, pool.status, pool.winningTickets],
  )

  // Demo / offline table only — never invent a winner when the pool is live.
  useEffect(() => {
    if (live) return
    if (state.phase !== 'open') return
    const wait = Math.max(0, state.roundEndsAt - Date.now())
    const t = window.setTimeout(() => dispatch({ type: 'lock' }), wait)
    return () => window.clearTimeout(t)
  }, [live, state.phase, state.round, state.roundEndsAt])

  useEffect(() => {
    if (live) return
    if (state.phase !== 'locking') return
    const t = window.setTimeout(() => {
      const draw = drawEncryptedNumber()
      dispatch({ type: 'startDraw', winningNumber: draw.number, ciphertext: draw.ciphertext })
    }, LOCK_MS)
    return () => window.clearTimeout(t)
  }, [live, state.phase, state.round])

  useEffect(() => {
    if (live) return
    if (state.phase !== 'drawing') return
    const t = window.setTimeout(() => dispatch({ type: 'reveal' }), DRAW_SPIN_MS)
    return () => window.clearTimeout(t)
  }, [live, state.phase, state.drawNonce])

  useEffect(() => {
    if (live) return
    if (state.phase !== 'revealed') return
    if (state.lastPayout > 0) vibrate([30, 50, 30, 50, 90])
    const t = window.setTimeout(() => dispatch({ type: 'nextRound' }), RESULT_HOLD_MS)
    return () => window.clearTimeout(t)
  }, [live, state.phase, state.round, state.lastPayout])

  /*
   * Live round, as the player sees it:
   *   open ──clock hits 0 (2+ players)──► locking  (reel rolls while draw() + public decrypt run)
   *        ──ball publicly decrypted────► drawing  (reel decelerates onto the ball)
   *        ──spin done──────────────────► revealed (ball holds while slips are scored / credited)
   *        ──next round open + hold─────► open
   */

  // Ball first: a round whose ball is already public must spin, not re-open.
  useEffect(() => {
    if (!live || pool.loading) return
    const balls = pool.recentBalls
    if (!seededBallsRef.current) {
      seededBallsRef.current = true
      // Don't replay history after a reload; a round still mid-pipeline does animate.
      animatedRoundRef.current = balls[0]?.round ?? 0
    }
    let target: { round: number; number: number } | null = null
    if (
      pool.roundId != null &&
      pool.winningNumber > 0 &&
      (pool.status === 'scoring' || pool.status === 'splitting' || pool.status === 'crediting')
    ) {
      target = { round: pool.roundId, number: pool.winningNumber }
    } else if (balls[0]) {
      target = { round: balls[0].round, number: balls[0].winningNumber }
    }
    if (!target || target.round <= animatedRoundRef.current) return
    animatedRoundRef.current = target.round
    dispatch({
      type: 'startDraw',
      winningNumber: target.number,
      ciphertext: `round-${target.round}`,
      round: target.round,
    })
  }, [live, pool.loading, pool.recentBalls, pool.roundId, pool.status, pool.winningNumber])

  // Clock hits zero with a real draw coming → start rolling right away, before any tx lands.
  useEffect(() => {
    if (!live || pool.loading) return
    if (state.phase !== 'open' && state.phase !== 'waiting') return
    if (pool.roundId == null || pool.roundId !== state.round) return
    if (pool.phase === 'drawing' && pool.roundId > animatedRoundRef.current) {
      dispatch({ type: 'lock' })
      return
    }
    if (pool.status !== 'open' || pool.playerCount < 2 || pool.endsAtMs == null) return
    const wait = Math.max(0, pool.endsAtMs - Date.now())
    const t = window.setTimeout(() => dispatch({ type: 'lock' }), wait)
    return () => window.clearTimeout(t)
  }, [live, pool.loading, pool.phase, pool.status, pool.roundId, pool.playerCount, pool.endsAtMs, state.phase, state.round])

  // Keep the open-round clock in sync; also recovers a lock whose round closed without a draw.
  useEffect(() => {
    if (!live || pool.loading) return
    if (pool.status !== 'open' || pool.roundId == null || pool.endsAtMs == null) return
    if (state.phase === 'drawing' || state.phase === 'revealed') return
    if (state.phase === 'locking' && pool.roundId === state.round) return
    if (state.phase === 'open' && state.round === pool.roundId && state.roundEndsAt === pool.endsAtMs) return
    dispatch({ type: 'syncOpen', round: pool.roundId, endsAt: pool.endsAtMs })
  }, [live, pool.loading, pool.status, pool.roundId, pool.endsAtMs, state.phase, state.round, state.roundEndsAt])

  // Finish the deceleration, then hold the ball on the payline.
  useEffect(() => {
    if (!live) return
    if (state.phase !== 'drawing' || state.drawRound == null) return
    const round = state.drawRound
    const t = window.setTimeout(() => {
      dispatch({ type: 'reveal', chain: { round, winningTickets: knownTickets(round) } })
    }, DRAW_SPIN_MS)
    return () => window.clearTimeout(t)
    // knownTickets is read at fire time on purpose; re-arming on every poll would stall the spin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, state.phase, state.drawNonce, state.drawRound])

  // H gets published after the ball → patch the result once scoring finishes.
  useEffect(() => {
    if (!live || state.phase !== 'revealed' || state.drawRound == null) return
    const h = knownTickets(state.drawRound)
    if (h == null) return
    dispatch({ type: 'settleBall', round: state.drawRound, winningTickets: h })
  }, [live, state.phase, state.drawRound, knownTickets])

  // Next round is open on-chain → let the result breathe, then re-open the table.
  useEffect(() => {
    if (!live || state.phase !== 'revealed') return
    if (pool.status !== 'open' || pool.roundId == null || pool.endsAtMs == null) return
    if (state.drawRound != null && pool.roundId <= state.drawRound) return
    const round = pool.roundId
    const endsAt = pool.endsAtMs
    const t = window.setTimeout(() => dispatch({ type: 'syncOpen', round, endsAt }), RESULT_HOLD_MS)
    return () => window.clearTimeout(t)
  }, [live, state.phase, state.drawRound, pool.status, pool.roundId, pool.endsAtMs])

  useEffect(() => {
    if (!state.toast) return
    const t = window.setTimeout(() => dispatch({ type: 'dismissToast' }), 2800)
    return () => window.clearTimeout(t)
  }, [state.toast])

  const pot = potValue(state.tickets, state.rollover)
  const cost = state.selected.length * TICKET_PRICE * state.multiplier
  const occupancy = useMemo(() => occupancyMap(state.tickets), [state.tickets])
  const yours = useMemo(() => yoursMap(state.tickets), [state.tickets])
  const canBuy =
    state.wallet.connected &&
    state.selected.length > 0 &&
    state.selected.length <= MAX_PICKS &&
    cost <= state.wallet.balance

  const toggle = useCallback((n: number) => {
    vibrate(8)
    dispatch({ type: 'toggle', number: n })
  }, [])

  const applyPreset = useCallback(
    (key: string) => {
      vibrate(10)
      if (key === 'clear') {
        dispatch({ type: 'clear' })
        return
      }
      if (key === 'hot') {
        dispatch({ type: 'setSelected', numbers: hotNumbers(state.tickets, MAX_PICKS) })
        return
      }
      if (key === 'cold') {
        dispatch({ type: 'setSelected', numbers: coldNumbers(state.tickets, MAX_PICKS) })
        return
      }
      const take = Number(key.replace('lucky', ''))
      if (Number.isFinite(take) && take > 0) {
        dispatch({ type: 'setSelected', numbers: shuffle([...NUMBERS]).slice(0, Math.min(take, MAX_PICKS)) })
      }
    },
    [state.tickets],
  )

  const setMultiplier = useCallback((m: Multiplier) => {
    dispatch({ type: 'setMultiplier', multiplier: m })
  }, [])

  const clear = useCallback(() => dispatch({ type: 'clear' }), [])
  const buy = useCallback(() => {
    dispatch({ type: 'buy' })
    vibrate(18)
  }, [])
  const connect = useCallback((address?: string, source?: Wallet['source']) => {
    dispatch({ type: 'connect', address, source })
  }, [])
  const disconnect = useCallback(() => dispatch({ type: 'disconnect' }), [])
  const claim = useCallback(() => dispatch({ type: 'claim' }), [])
  const dismissToast = useCallback(() => dispatch({ type: 'dismissToast' }), [])
  const showToast = useCallback((text: string) => dispatch({ type: 'showToast', text }), [])

  const value = useMemo<LotteryContextValue>(
    () => ({
      ...state,
      pot,
      cost,
      occupancy,
      yours,
      canBuy,
      toggle,
      applyPreset,
      setMultiplier,
      clear,
      buy,
      connect,
      disconnect,
      claim,
      dismissToast,
      showToast,
    }),
    [
      state,
      pot,
      cost,
      occupancy,
      yours,
      canBuy,
      toggle,
      applyPreset,
      setMultiplier,
      clear,
      buy,
      connect,
      disconnect,
      claim,
      dismissToast,
      showToast,
    ],
  )

  return <LotteryContext.Provider value={value}>{children}</LotteryContext.Provider>
}

export function useLottery() {
  const ctx = useContext(LotteryContext)
  if (!ctx) throw new Error('useLottery must be used inside LotteryProvider')
  return ctx
}
