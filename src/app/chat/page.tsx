import Link from 'next/link'
import { TrendingUp } from 'lucide-react'
import { ChatContainer } from '@/components/chat/ChatContainer'
import { RefreshPanel } from '@/components/panels/RefreshPanel'

export const metadata = {
  title: 'Chat — Mutual Fund Research Assistant',
  description: 'Research Indian mutual funds with grounded AI answers.',
}

export default function ChatPage() {
  return (
    <div className="flex flex-col h-screen bg-slate-50">
      {/* Header */}
      <header className="shrink-0 h-12 border-b border-slate-200 bg-white flex items-center justify-between px-4 z-10">
        <Link
          href="/"
          className="flex items-center gap-2 text-slate-700 hover:text-slate-900 transition-colors"
          aria-label="Back to home"
        >
          <TrendingUp className="w-4 h-4 text-blue-600" />
          <span className="font-semibold text-sm">Mutual Fund Research</span>
        </Link>
        <span className="text-xs text-slate-400 hidden sm:block">
          Educational use only · Not financial advice
        </span>
      </header>

      {/* Main area */}
      <div className="flex flex-1 min-h-0">
        {/* Chat */}
        <main className="flex-1 flex flex-col min-w-0">
          <ChatContainer />
        </main>

        {/* Knowledge Base Panel — hidden on small screens */}
        <div className="hidden lg:flex">
          <RefreshPanel />
        </div>
      </div>
    </div>
  )
}
