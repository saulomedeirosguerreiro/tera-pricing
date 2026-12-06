import type { ReactNode } from 'react'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ice px-6">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-6 shadow-sm">
        <h1 className="mb-5 font-display text-xl font-bold text-ink">{title}</h1>
        {children}
      </div>
    </div>
  )
}
