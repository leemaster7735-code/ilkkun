import React from 'react';

export function SignupPreviewApprovalSection({
  title,
  subtitle,
  accent,
  children,
}: {
  title: string;
  subtitle?: string;
  accent: 'cyan' | 'violet';
  children: React.ReactNode;
}) {
  const line =
    accent === 'cyan' ? 'from-cyan-500/60 to-transparent' : 'from-violet-500/60 to-transparent';
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-lg shadow-black/20">
      <div className={`mb-3 h-px w-12 rounded-full bg-gradient-to-r ${line}`} />
      <h3 className="text-[15px] font-bold text-white">{title}</h3>
      {subtitle ? <p className="mt-1 text-xs leading-relaxed text-white/45">{subtitle}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function SignupPreviewReadField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-4">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-white/45">{label}</div>
      <div className="text-[15px] font-semibold leading-relaxed text-white">{children}</div>
    </div>
  );
}
