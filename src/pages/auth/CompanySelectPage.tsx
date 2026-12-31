import {
  ArrowRight,
  Search,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Spinner } from "../../components/ui/Spinner";
import { fetchCompanies } from "../../services/auth";
import type { Company } from "../../types/authTypes";

interface CompanySelectPageProps {
  onSelect: (company: Company) => void;
}

export function CompanySelectPage({
  onSelect,
}: CompanySelectPageProps) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCompany, setSelectedCompany] =
    useState<Company | null>(null);

  useEffect(() => {
    let active = true;

    fetchCompanies()
      .then((list) => {
        if (active) setCompanies(list);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : "Could not load companies from the server.";
        console.error("Failed to load companies:", err);
        setError(`Could not load companies: ${message}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredCompanies = companies.filter((company) => {
    const value = search.toLowerCase();

    return (
      company.name.toLowerCase().includes(value) ||
      company.code.toLowerCase().includes(value)
    );
  });

  const handleContinue = () => {
    if (selectedCompany) {
      onSelect(selectedCompany);
    }
  };

  return (
    <div className="w-full max-w-2xl">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--color-brand)]/20 bg-[var(--color-brand)]/[0.06] text-[var(--color-brand)]">
          <Landmark size={25} />
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--color-text)] sm:text-3xl">
          Select your company
        </h1>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-[var(--color-border)] p-5">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
            />

            <Input
              placeholder="Search company..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              className="pl-10"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-sm text-[var(--color-text-muted)]">
            <Spinner size={18} />
            Loading companies...
          </div>
        ) : error ? (
          <div className="p-12 text-center text-sm text-[var(--color-danger)]">
            {error}
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--color-border)]">
              {filteredCompanies.map((company) => {
                const selected =
                  selectedCompany?.id === company.id;

                return (
                  <button
                    key={company.id}
                    onClick={() =>
                      setSelectedCompany(company)
                    }
                    className={`flex w-full items-center gap-4 p-5 text-left transition-colors ${
                      selected
                        ? "bg-[var(--color-brand)]/[0.04]"
                        : "hover:bg-[var(--color-surface-hover)]"
                    }`}
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                        selected
                          ? "bg-[var(--color-brand)] text-[var(--color-bg)]"
                          : "bg-[var(--color-border-strong)] text-[var(--color-brand)]"
                      }`}
                    >
                      {company.code.slice(0, 2)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[var(--color-text)]">
                          {company.name}
                        </span>
                        {(company.subscriptionStatus === "Suspended" ||
                          company.subscriptionStatus === "Expired") && (
                          <span className="shrink-0 rounded-full bg-[var(--color-danger)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-danger)]">
                            {company.subscriptionStatus}
                          </span>
                        )}
                      </div>
                    </div>

                    <ArrowRight
                      size={16}
                      className={
                        selected
                          ? "text-[var(--color-brand)]"
                          : "text-[var(--color-text-muted)]"
                      }
                    />
                  </button>
                );
              })}
            </div>

            {filteredCompanies.length === 0 && (
              <div className="p-12 text-center text-sm text-[var(--color-text-muted)]">
                No authorized companies found.
              </div>
            )}
          </>
        )}

        <div className="flex justify-end border-t border-[var(--color-border)] p-5">
          <Button
            disabled={!selectedCompany || loading}
            onClick={handleContinue}
          >
            Continue
            <ArrowRight size={16} />
          </Button>
        </div>
      </Card>

      <div className="mt-5 flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] text-[var(--color-text-disabled)]">
          Authorized access to subscribed organizations only.
        </p>
        <Link
          to="/owner/login"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-brand)]"
        >
          <ShieldCheck size={13} />
          Payroll Assistance | Control Console
        </Link>
      </div>
    </div>
  );
}
