"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

export function ControllerNav() {
  const pathname = usePathname()
  const [scopedShow, setScopedShow] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has("show")) {
      setScopedShow(true)
      return
    }
    try {
      const saved = JSON.parse(window.sessionStorage.getItem("signal-paint-show-auth") ?? "null")
      setScopedShow(Boolean(saved?.show && saved?.key))
    } catch {
      setScopedShow(false)
    }
  }, [])

  return (
    <nav className="controller-nav" aria-label="Controller pages">
      <Link href="/controller" data-active={pathname === "/controller"}>
        Draw
      </Link>
      <Link
        href="/color-controller"
        data-active={pathname === "/color-controller"}
      >
        Color
      </Link>
      <Link
        href="/audio-controller"
        data-active={pathname.startsWith("/audio-controller")}
      >
        Audio
      </Link>
      {!scopedShow && <Link href="/songs" data-active={pathname === "/songs"}>
        Songs
      </Link>}
      {!scopedShow && <Link href="/wled" data-active={pathname === "/wled"}>
        WLED
      </Link>}
      {!scopedShow && <Link href="/stage" data-active={pathname === "/stage"}>
        Stage
      </Link>}
    </nav>
  )
}
