import type { ReactNode } from "react";
import { Download, HandCoins, ShieldCheck } from "lucide-react";
import { usePwa } from "../hooks/usePwa";

interface AuthLayoutProps {
    children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
    const { canInstall, isInstalled, promptInstall } = usePwa();

    return (
        <div className="relative min-h-screen overflow-hidden bg-[var(--color-bg)] text-[var(--color-text)]">
        {/* Background glow */}
        <div className="pointer-events-none absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-[var(--color-brand)]/[0.04] blur-[120px]" />

        <div className="pointer-events-none absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-[var(--color-brand)]/[0.025] blur-[120px]" />

        {/* Grid */}
        <div
            className="pointer-events-none absolute inset-0 opacity-[0.025]"
            style={{
            backgroundImage:
                "linear-gradient(var(--color-text) 1px, transparent 1px), linear-gradient(90deg, var(--color-text) 1px, transparent 1px)",
            backgroundSize: "50px 50px",
            }}
        />

        <div className="relative flex min-h-screen flex-col">
            {/* Header */}
            <header className="flex h-20 items-center justify-between border-b border-[var(--color-border)] px-6 lg:px-10">
            <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-brand)] text-[var(--color-bg)]">
                <HandCoins size={18} strokeWidth={2.5} />
                </div>

                <div>
                <div className="text-sm font-bold tracking-[0.18em] text-[var(--color-text)]">
                    PAYROLL ASSISTANT
                </div>

                <div className="text-[9px] font-medium tracking-[0.3em] text-[var(--color-brand)]">
                    ME-COMPUTER SOFTWARE LTD
                </div>
                </div>
            </div>

            <div className="flex items-center gap-3">
                {canInstall && !isInstalled && (
                    <button
                        type="button"
                        onClick={() => void promptInstall()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--color-brand)] transition-colors hover:bg-[var(--color-brand)] hover:text-[var(--color-bg)]"
                    >
                        <Download size={13} />
                        Install App
                    </button>
                )}

                <div className="hidden items-center gap-2 text-[10px] uppercase tracking-[0.15em] text-[var(--color-text-muted)] sm:flex">
                    <ShieldCheck size={14} />
                    Secure Payroll Platform
                </div>
            </div>
            </header>

            {/* Content */}
            <main className="flex flex-1 items-center justify-center px-5 py-12">
            {children}
            </main>

            {/* Footer */}
            <footer className="border-t border-[var(--color-border)] px-6 py-5 text-center text-[10px] tracking-wide text-[var(--color-text-disabled)]">
            Payroll Assistant · ME-Computer Software LTD · All rights reserved · 2024
            </footer>
        </div>
        </div>
    );
}