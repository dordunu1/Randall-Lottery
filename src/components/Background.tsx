function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-void">
      <img
        src={`${import.meta.env.BASE_URL}assets/casino_room.webp`}
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-55"
      />
      <img
        src={`${import.meta.env.BASE_URL}assets/salon_lamps.webp`}
        alt=""
        className="absolute top-0 left-1/2 h-[42vh] w-[min(1200px,100%)] -translate-x-1/2 object-cover opacity-35 mix-blend-screen"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-void/55 via-void/40 to-void/88" />
      <div className="bg-noise absolute inset-0" />
    </div>
  )
}

export { Background }
