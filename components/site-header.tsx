import Link from "next/link"
import { ArrowRight } from "@/components/ui/icons"

function Chevron() {
  return (
    <svg className="h-3 w-3 text-zinc-400 transition duration-200 group-hover:rotate-180" viewBox="0 0 12 12" fill="none">
      <path d="M3 4.5 6 7.5l3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-zinc-900/[0.06] bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center gap-10 px-5 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <img src="/pic2nav.png" alt="Pic2Nav" className="h-9 w-auto" />
          <span className="text-[17px] font-bold tracking-tight text-zinc-900">Pic2Nav</span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          <div className="group relative">
            <button className="flex items-center gap-1.5 px-3 py-2 text-[14px] text-zinc-600 transition hover:text-zinc-900">
              Product
              <Chevron />
            </button>
            <div className="invisible absolute left-0 top-full z-50 w-56 border border-zinc-900/10 bg-white opacity-0 transition-opacity duration-150 group-hover:visible group-hover:opacity-100">
              <Link href="/camera" className="block px-4 py-2.5 text-[14px] text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-900">Live scanner</Link>
              <Link href="/api-access" className="block px-4 py-2.5 text-[14px] text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-900">API access</Link>
              <Link href="/datasets" className="block px-4 py-2.5 text-[14px] text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-900">Datasets</Link>
            </div>
          </div>
          <div className="group relative">
            <button className="flex items-center gap-1.5 px-3 py-2 text-[14px] text-zinc-600 transition hover:text-zinc-900">
              Research
              <Chevron />
            </button>
            <div className="invisible absolute left-0 top-full z-50 w-56 border border-zinc-900/10 bg-white opacity-0 transition-opacity duration-150 group-hover:visible group-hover:opacity-100">
              <Link href="/research" className="block px-4 py-2.5 text-[14px] text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-900">Research notes</Link>
              <Link href="/publications" className="block px-4 py-2.5 text-[14px] text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-900">Publications</Link>
            </div>
          </div>
          <Link href="/docs" className="px-3 py-2 text-[14px] text-zinc-600 transition hover:text-zinc-900">Docs</Link>
        </nav>
        <Link href="/camera" className="ml-auto inline-flex items-center gap-1.5 rounded-none bg-zinc-900 px-4 py-2.5 text-[14px] font-bold text-white transition hover:bg-zinc-700">
          Launch console
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </header>
  )
}
