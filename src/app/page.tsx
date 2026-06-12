import Link from 'next/link'
import { TrendingUp, Shield, Zap, BookOpen } from 'lucide-react'

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <span className="font-semibold text-slate-900">Mutual Fund Research Assistant</span>
          </div>
          <Link
            href="/chat"
            className="text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors"
          >
            Open Chat →
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center px-4 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-medium mb-6">
          <Zap className="w-3.5 h-3.5" />
          Powered by Gemini · Grounded in real fund data
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 max-w-2xl leading-tight mb-4">
          Research Indian mutual funds with confidence
        </h1>

        <p className="text-lg text-slate-500 max-w-xl mb-10">
          Ask questions about NAV, expense ratios, returns, fund objectives, and risk ratings.
          Every answer is sourced from real fund data — no hallucinations.
        </p>

        <Link
          href="/chat"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 text-white font-semibold text-base hover:bg-blue-700 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          Start Researching
          <TrendingUp className="w-4 h-4" />
        </Link>

        <p className="mt-4 text-xs text-slate-400">Free · Educational use only · Not financial advice</p>
      </section>

      {/* Features */}
      <section className="max-w-4xl mx-auto px-4 pb-20 grid sm:grid-cols-3 gap-6 w-full">
        {[
          {
            icon: <BookOpen className="w-5 h-5 text-blue-600" />,
            title: 'Grounded answers',
            desc: 'Every response is backed by citations from Value Research and Morningstar India.',
          },
          {
            icon: <Shield className="w-5 h-5 text-green-600" />,
            title: 'Hallucination-free',
            desc: "If the data isn't in the knowledge base, the assistant tells you — no guessing.",
          },
          {
            icon: <Zap className="w-5 h-5 text-amber-600" />,
            title: 'Short or detailed',
            desc: 'Choose a concise snapshot or a detailed explanation for every query.',
          },
        ].map((f) => (
          <div
            key={f.title}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm"
          >
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center mb-3">
              {f.icon}
            </div>
            <h3 className="font-semibold text-slate-900 mb-1 text-sm">{f.title}</h3>
            <p className="text-sm text-slate-500">{f.desc}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-400">
        Mutual Fund Research Assistant · For educational purposes only · Not SEBI registered
      </footer>
    </main>
  )
}
