export function HomePage() {
  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-semibold text-indigo-600">Submit. Review. Stay in control.</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">A clearer way to manage company spend.</h1>
        <p className="mt-3 max-w-2xl text-slate-600">SpendPivot brings expense submissions, approvals, and oversight into one focused workspace.</p>
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["01", "Submit", "Employees send expenses with the details reviewers need."],
          ["02", "Review", "Managers and Admins get a clear, accountable approval path."],
          ["03", "Stay in control", "Teams keep a durable record of decisions and changes."],
        ].map(([number, title, description]) => (
          <article key={number} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-200/40">
            <span className="text-xs font-semibold tracking-widest text-indigo-600">{number}</span>
            <h2 className="mt-5 text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
          </article>
        ))}
      </section>
      <section className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-6 md:p-8">
        <p className="text-sm font-semibold text-indigo-900">Built for shared visibility</p>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-indigo-900/75">Give each company its own workspace, make approval ownership clear, and keep a reliable history of expense decisions.</p>
      </section>
    </div>
  );
}
