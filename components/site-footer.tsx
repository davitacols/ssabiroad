import Link from "next/link"

export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-900/10 bg-white px-5 py-14 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-1">
            <Link href="/" className="flex items-center gap-2.5">
              <img src="/pic2nav.png" alt="Pic2Nav" className="h-8 w-auto" />
              <span className="text-[15px] font-bold tracking-tight text-zinc-900">Pic2Nav</span>
            </Link>
            <p className="mt-4 max-w-xs text-[14px] leading-6 text-zinc-500">
              Visual geolocation that reads the evidence, validates it, and learns from corrections.
            </p>
          </div>

          <div>
            <h3 className="text-[11px] font-mono font-medium uppercase tracking-[0.16em] text-zinc-400">Console</h3>
            <ul className="mt-4 space-y-3 text-[14px] text-zinc-600">
              <li><Link href="/camera" className="transition hover:text-zinc-900">Live scanner</Link></li>
              <li><Link href="/api-access" className="transition hover:text-zinc-900">API access</Link></li>
              <li><Link href="/datasets" className="transition hover:text-zinc-900">Datasets</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-mono font-medium uppercase tracking-[0.16em] text-zinc-400">Papers</h3>
            <ul className="mt-4 space-y-3 text-[14px] text-zinc-600">
              <li><Link href="/publications" className="transition hover:text-zinc-900">Publications</Link></li>
              <li><Link href="/research" className="transition hover:text-zinc-900">Research notes</Link></li>
              <li><Link href="/docs" className="transition hover:text-zinc-900">Docs</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-mono font-medium uppercase tracking-[0.16em] text-zinc-400">Legal</h3>
            <ul className="mt-4 space-y-3 text-[14px] text-zinc-600">
              <li><Link href="/privacy" className="transition hover:text-zinc-900">Privacy</Link></li>
              <li><Link href="/terms" className="transition hover:text-zinc-900">Terms</Link></li>
              <li><Link href="/cookies" className="transition hover:text-zinc-900">Cookies</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-zinc-900/10 pt-7 text-[12.5px] text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Pic2Nav. All rights reserved.</p>
          <p>Visual geolocation · Abuja, Wuse II</p>
        </div>
      </div>
    </footer>
  )
}
