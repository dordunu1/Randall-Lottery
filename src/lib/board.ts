/** Public entrant row: who sealed a slip. Tiles, tickets and stake stay encrypted on-chain. */
export type BoardRow = {
  rank: number
  owner: string
  label: string
  you: boolean
}
