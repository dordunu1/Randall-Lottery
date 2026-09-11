import type { ReactNode } from 'react'

const FELT = `${import.meta.env.BASE_URL}assets/felt_cloth.webp`
const WOOD = `${import.meta.env.BASE_URL}assets/wood_rail.webp`

function CasinoTable({ children }: { children: ReactNode }) {
  return (
    <div className="table-shell">
      <div
        className="table-rail"
        style={{ backgroundImage: `linear-gradient(180deg, rgba(12,8,4,0.18), rgba(12,8,4,0.28)), url(${WOOD})` }}
      >
        <div
          className="table-felt"
          style={{ backgroundImage: `url(${FELT})` }}
        >
          <div className="table-inlay" />
          <div className="relative z-10">{children}</div>
        </div>
      </div>
    </div>
  )
}

export { CasinoTable }
