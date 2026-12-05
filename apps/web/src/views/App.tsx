import { NavLink, Outlet } from "react-router-dom";

export function App() {
  return (
    <div className="min-h-screen bg-[#f5f7fa] text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-6 md:flex md:flex-col">
        <a className="flex items-center gap-3" href="/" aria-label="SpendPivot home">
          <span className="grid size-10 place-items-center rounded-xl bg-indigo-600 text-sm font-bold text-white">SP</span>
          <span className="text-lg font-semibold tracking-tight">SpendPivot</span>
        </a>
        <p className="mt-10 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
        <nav className="mt-3 space-y-1">
          <NavLink to="/" end className={({ isActive }) => `block rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}>
            Overview
          </NavLink>
        </nav>
        <div className="mt-auto rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-semibold text-slate-700">Getting started</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">Organization setup and sign-in will appear here as those features are added.</p>
        </div>
      </aside>
      <div className="md:pl-64">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-10">
          <span className="font-semibold md:hidden">SpendPivot</span>
          <span className="hidden text-sm text-slate-500 md:block">Expense management</span>
          <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-500">Preview</span>
        </header>
        <main className="mx-auto max-w-6xl p-5 md:p-10"><Outlet /></main>
      </div>
    </div>
  );
}
