import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate, useOutletContext } from "react-router-dom";
import { io } from "socket.io-client";
import { api, type SessionUser } from "../api";
import { PasswordChangePage } from "./AuthPages";

interface Notification { id: string; title: string; body: string; readAt: string | null; createdAt: string; resourceId: string | null }
export interface OutletData { user: SessionUser }
export function useOutletUser() { return useOutletContext<OutletData>().user; }

export function App() {
  const queryClient = useQueryClient();
  const session = useQuery({ queryKey: ["session"], queryFn: async () => (await api<{ user: SessionUser }>("/auth/me")).user, retry: false, staleTime: 300000, refetchOnWindowFocus: false });
  const user = session.data ?? null; const [notifications, setNotifications] = useState<Notification[]>([]); const [unreadCount, setUnreadCount] = useState(0); const [showNotifications, setShowNotifications] = useState(false); const navigate = useNavigate();
  useEffect(() => { if (session.isError) navigate("/login", { replace: true }); }, [session.isError, navigate]);
  useEffect(() => { if (!user) return; Promise.all([api<{ notifications: Notification[] }>("/notifications"), api<{ count: number }>("/notifications/unread-count")]).then(([list, count]) => { setNotifications(list.notifications); setUnreadCount(count.count); }).catch(() => undefined); }, [user]);
  useEffect(() => {
    if (!user) return;
    const socket = io({ withCredentials: true, transports: ["websocket", "polling"] });
    socket.on("notification", (notification: Notification) => { setNotifications((items) => { if (items.some((item) => item.id === notification.id)) return items; if (!notification.readAt) setUnreadCount((count) => count + 1); return [notification, ...items].slice(0, 50); }); });
    return () => { socket.disconnect(); };
  }, [user]);
  if (session.isPending) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading your workspace…</div>;
  if (!user) return null;
  if (user.mustChangePassword) return <PasswordChangePage user={user} onChanged={(next) => queryClient.setQueryData(["session"], next)}/>;
  const navigation = [
    { to: "/", label: "Overview", icon: "▦", show: true },
    { to: "/expenses", label: user.role === "EMPLOYEE" ? "My expenses" : user.role === "MANAGER" ? "Expense inbox" : "Expenses", icon: "▤", show: true },
    { to: "/expenses/new", label: "Submit expense", icon: "+", show: user.role !== "ADMIN" },
    { to: "/users", label: "Team", icon: "♙", show: user.role === "ADMIN" },
    { to: "/audit", label: "Activity", icon: "↻", show: user.role === "ADMIN" },
  ].filter((item) => item.show);
  async function logout() { await api("/auth/logout", { method: "POST" }).catch(() => undefined); queryClient.removeQueries({ queryKey: ["session"] }); navigate("/login", { replace: true }); }
  async function readNotification(notification: Notification) {
    await api(`/notifications/${notification.id}/read`, { method: "POST" }).catch(() => undefined);
    setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
    if (!notification.readAt) setUnreadCount((count) => Math.max(0, count - 1));
    setShowNotifications(false); if (notification.resourceId) navigate(`/expenses/${notification.resourceId}`);
  }
  const unread = unreadCount;
  return <div className="min-h-screen bg-[#f8fafc] text-slate-900">
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200 bg-white px-5 py-6 md:flex">
      <Link to="/" className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#002046] text-sm font-bold text-white">SP</span><span className="text-lg font-semibold tracking-tight text-[#002046]">SpendPivot</span></Link>
      <div className="mt-9 rounded-xl bg-slate-50 p-3"><p className="truncate text-sm font-semibold text-slate-800">{user.organization.name}</p><p className="mt-1 text-xs text-slate-500">{user.role.charAt(0) + user.role.slice(1).toLowerCase()} workspace</p></div>
      <p className="mt-9 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Workspace</p>
      <nav className="mt-2 space-y-1">{navigation.map(({ to, label, icon }) => <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}><span className="w-5 text-center">{icon}</span>{label}</NavLink>)}</nav>
      <div className="mt-auto border-t border-slate-100 pt-4"><p className="truncate text-sm font-semibold">{user.displayName}</p><p className="truncate text-xs text-slate-500">{user.email}</p><button onClick={logout} className="mt-3 text-xs font-semibold text-slate-500 hover:text-slate-900">Sign out</button></div>
    </aside>
    <div className="md:pl-64">
      <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-8"><div className="flex items-center gap-2 md:hidden"><span className="grid size-8 place-items-center rounded-lg bg-[#002046] text-xs font-bold text-white">SP</span><span className="font-semibold">SpendPivot</span></div><span className="hidden text-sm text-slate-500 md:block">{user.organization.name}</span>
        <div className="relative ml-auto flex items-center gap-3"><button onClick={() => setShowNotifications((v) => !v)} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50">♧{unread > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-red-600 text-[10px] text-white">{unread}</span>}</button>{showNotifications && <div className="absolute right-0 top-12 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><p className="px-3 py-2 text-sm font-semibold">Notifications</p>{notifications.length ? notifications.slice(0, 8).map((n) => <button onClick={() => readNotification(n)} key={n.id} className={`block w-full rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 ${n.readAt ? "" : "bg-indigo-50/60"}`}><span className="block text-sm font-semibold">{n.title}</span><span className="mt-0.5 block text-xs leading-5 text-slate-600">{n.body}</span></button>) : <p className="px-3 py-4 text-sm text-slate-500">You’re all caught up.</p>}</div>}<span className="max-w-28 truncate text-sm font-medium text-slate-700 md:hidden">{user.displayName.split(" ")[0]}</span><button onClick={logout} className="text-xs font-medium text-slate-500 md:hidden">Sign out</button></div>
      </header>
      <main className="mx-auto max-w-7xl p-4 pb-24 sm:p-6 md:p-8"><Outlet context={{ user } satisfies OutletData} /></main>
    </div>
    <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-slate-200 bg-white px-2 pb-[env(safe-area-inset-bottom)] pt-2 md:hidden">{navigation.slice(0, 4).map((item) => <NavLink key={item.to} to={item.to} end={item.to === "/"} className={({ isActive }) => `flex min-w-16 flex-col items-center gap-1 px-2 py-1 text-[10px] font-medium ${isActive ? "text-indigo-700" : "text-slate-500"}`}><span className="text-lg leading-5">{item.icon}</span>{item.label === "Submit expense" ? "Submit" : item.label}</NavLink>)}</nav>
  </div>;
}
