import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api, type SessionUser } from "../api";

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <main className="grid min-h-screen bg-[#f8fafc] lg:grid-cols-[1fr_1fr]">
    <section className="hidden flex-col justify-between bg-[#002046] p-12 text-white lg:flex">
      <a href="/" className="flex items-center gap-3 text-xl font-semibold"><span className="grid size-10 place-items-center rounded-xl bg-white/15 text-sm">SP</span>SpendPivot</a>
      <div className="max-w-lg"><p className="text-sm font-semibold text-blue-200">Submit. Review. Stay in control.</p><h1 className="mt-4 text-4xl font-semibold leading-tight">Clear decisions for every expense.</h1><p className="mt-4 text-blue-100/75">A focused workspace for teams to submit expenses, review requests, and keep a reliable record.</p></div>
      <p className="text-xs text-blue-100/60">Private workspaces for every organization.</p>
    </section>
    <section className="flex items-center justify-center p-6 sm:p-10"><div className="w-full max-w-md">
      <Link to="/" className="mb-10 flex items-center gap-3 text-lg font-semibold text-[#002046] lg:hidden"><span className="grid size-9 place-items-center rounded-xl bg-[#002046] text-xs text-white">SP</span>SpendPivot</Link>
      <p className="text-sm font-semibold text-indigo-700">SpendPivot workspace</p><h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
      <div className="mt-8">{children}</div>
    </div></section>
  </main>;
}
const fieldClass = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 pr-12 text-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100";
function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  const input = <input className={fieldClass} {...props} type={props.type === "password" && visible ? "text" : props.type} />;
  return <label className="block text-sm font-medium text-slate-700">{label}{props.type === "password" ? <span className="relative block">{input}<button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onMouseDown={(event) => event.preventDefault()} onClick={() => setVisible((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"><svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8">{visible ? <><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.2 9.5 7-.4 1.1-1.3 2.4-2.5 3.5M6.2 6.2C4.3 7.4 3 9.1 2.5 12c.7 2.1 3.7 7 9.5 7 1 0 2-.2 2.8-.5"/></> : <><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="2.5"/></>}</svg></button></span> : input}</label>;
}
function ErrorText({ value }: { value: string }) { return value ? <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">{value}</p> : null; }

export function LoginPage() {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const navigate = useNavigate(); const queryClient = useQueryClient();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const data = new FormData(event.currentTarget);
    try { const result = await api<{ user: SessionUser }>("/auth/login", { method: "POST", body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) }); queryClient.setQueryData(["session"], result.user); navigate("/", { replace: true }); }
    catch (e) { setError(e instanceof Error ? e.message : "Sign-in failed."); } finally { setBusy(false); }
  }
  return <AuthFrame title="Welcome back" subtitle="Sign in to your organization workspace."><form onSubmit={submit} className="space-y-5"><ErrorText value={error}/><Field label="Work email" name="email" type="email" autoComplete="username" placeholder="you@company.com" required/><Field label="Password" name="password" type="password" autoComplete="current-password" required/><button disabled={busy} className="w-full rounded-lg bg-[#002046] px-4 py-3 text-sm font-semibold text-white hover:bg-[#123762] disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button><p className="text-center text-sm text-slate-500">New to SpendPivot? <Link className="font-semibold text-indigo-700" to="/register">Create a workspace</Link></p></form></AuthFrame>;
}

export function RegisterPage() {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const navigate = useNavigate(); const queryClient = useQueryClient();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const data = new FormData(event.currentTarget); const name = String(data.get("organizationName"));
    const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    try { const result = await api<{ user: SessionUser }>("/auth/register", { method: "POST", body: JSON.stringify({ organizationName: name, organizationSlug: slug, adminName: data.get("adminName"), email: data.get("email"), password: data.get("password") }) }); queryClient.setQueryData(["session"], result.user); navigate("/", { replace: true }); }
    catch (e) { setError(e instanceof Error ? e.message : "Workspace setup failed."); } finally { setBusy(false); }
  }
  return <AuthFrame title="Create your workspace" subtitle="Set up your organization and become its first Admin."><form onSubmit={submit} className="space-y-4"><ErrorText value={error}/><Field label="Organization name" name="organizationName" autoComplete="organization" minLength={2} maxLength={160} required/><Field label="Your name" name="adminName" minLength={2} maxLength={160} autoComplete="name" required/><Field label="Work email" name="email" type="email" autoComplete="email" required/><Field label="Password" name="password" type="password" minLength={12} autoComplete="new-password" required/><p className="text-xs leading-5 text-slate-500">Use at least 12 characters. You can invite your team from organization settings.</p><button disabled={busy} className="w-full rounded-lg bg-[#002046] px-4 py-3 text-sm font-semibold text-white hover:bg-[#123762] disabled:opacity-60">{busy ? "Creating workspace…" : "Create workspace"}</button><p className="text-center text-sm text-slate-500">Already have an account? <Link className="font-semibold text-indigo-700" to="/login">Sign in</Link></p></form></AuthFrame>;
}

export function PasswordChangePage({ user, onChanged }: { user: SessionUser; onChanged: (user: SessionUser) => void }) {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const data = new FormData(event.currentTarget); const newPassword = String(data.get("newPassword"));
    if (newPassword !== data.get("confirmPassword")) { setError("The new passwords do not match."); setBusy(false); return; }
    try { const result = await api<{ user: SessionUser }>("/auth/password", { method: "POST", body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword }) }); onChanged(result.user); }
    catch (e) { setError(e instanceof Error ? e.message : "Password could not be changed."); } finally { setBusy(false); }
  }
  return <AuthFrame title="Set a new password" subtitle={`Your organization Admin created your account. Choose a private password to continue as ${user.email}.`}><form onSubmit={submit} className="space-y-5"><ErrorText value={error}/><Field label="Temporary password" name="currentPassword" type="password" autoComplete="current-password" required/><Field label="New password" name="newPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" required/><Field label="Confirm new password" name="confirmPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" required/><p className="text-xs leading-5 text-slate-500">Use at least 12 characters. Your other active sessions will be signed out.</p><button disabled={busy} className="w-full rounded-lg bg-[#002046] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Updating password…" : "Set password and continue"}</button></form></AuthFrame>;
}
