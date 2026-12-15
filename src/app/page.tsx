import Link from "next/link"

export const dynamic = "force-dynamic"

export default function HomePage() {
  return (
    <main className="home-shell">
      <section>
        <p className="eyebrow">Signal Paint</p>
        <h1>Collaborative visualizer MVP</h1>
        <nav>
          <Link href="/stage">Open stage</Link>
          <Link href="/controller">Open controller</Link>
          <Link href="/color-controller">Open color</Link>
          <Link href="/audio-controller">Open audio</Link>
          {process.env.SIGNAL_PAINT_PUBLIC_DEMO !== "1" && <Link href="/songs">Open songs</Link>}
          {process.env.SIGNAL_PAINT_PUBLIC_DEMO !== "1" && process.env.SIGNAL_PAINT_DISABLE_WLED !== "1" && <Link href="/wled">Open WLED sync</Link>}
          <Link href="/shape-generator">Open shapes</Link>
        </nav>
      </section>
    </main>
  )
}
