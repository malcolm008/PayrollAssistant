import { supabase } from "../lib/supabase";
import type {
  CompanyReportSettings,
  ReportSignatory,
} from "../types/report";

export const DEFAULT_SIGNATORIES: ReportSignatory[] = [
  {
    id: "prepared",
    roleTitle: "Prepared By",
    personName: "Payroll Officer",
    designation: "Payroll & Compensation",
    enabled: true,
    showStampBox: false,
  },
  {
    id: "reviewed",
    roleTitle: "Reviewed By",
    personName: "HR / Finance Manager",
    designation: "Human Resources & Audit",
    enabled: true,
    showStampBox: false,
  },
  {
    id: "approved",
    roleTitle: "Approved By",
    personName: "Managing Director / CFO",
    designation: "Authorized Signatory",
    enabled: true,
    showStampBox: true,
  },
];

export function buildDefaultReportSettings(
  companyId: string,
  companyName = "",
): CompanyReportSettings {
  return {
    companyId,
    displayName: companyName,
    logoDataUrl: null,
    accentColor: "#2f6fed",
    referencePrefix: "RPT",
    headerSubtitle: "Official Statutory & Management Report",
    showTin: true,
    showWcf: true,
    showRegNumber: true,
    showAddress: true,
    showConfidentialWatermark: false,
    footerNote:
      "Generated from the Payroll Management System. Authorized signatures and official verification are required where applicable.",
    signatories: DEFAULT_SIGNATORIES.map((s) => ({ ...s })),
  };
}

interface CompanyReportSettingsRow {
  company_id: string;
  display_name: string | null;
  logo_data_url: string | null;
  accent_color: string | null;
  reference_prefix: string | null;
  header_subtitle: string | null;
  show_tin: boolean | null;
  show_wcf: boolean | null;
  show_reg_number: boolean | null;
  show_address: boolean | null;
  show_confidential_watermark: boolean | null;
  footer_note: string | null;
  signatories: ReportSignatory[] | null;
  updated_at: string | null;
}

export async function fetchCompanyReportSettings(
  companyId: string,
  fallbackCompanyName = "",
): Promise<CompanyReportSettings> {
  const defaults = buildDefaultReportSettings(companyId, fallbackCompanyName);
  if (!companyId) return defaults;

  const { data, error } = await supabase
    .from("company_report_settings")
    .select(
      "company_id, display_name, logo_data_url, accent_color, reference_prefix, header_subtitle, show_tin, show_wcf, show_reg_number, show_address, show_confidential_watermark, footer_note, signatories, updated_at",
    )
    .eq("company_id", companyId)
    .maybeSingle();

  if (error || !data) {
    return defaults;
  }

  const row = data as unknown as CompanyReportSettingsRow;
  const sigs =
    Array.isArray(row.signatories) && row.signatories.length > 0
      ? row.signatories
      : defaults.signatories;

  return {
    companyId: row.company_id,
    displayName: row.display_name?.trim() || fallbackCompanyName,
    logoDataUrl: row.logo_data_url ?? null,
    accentColor: row.accent_color?.trim() || defaults.accentColor,
    referencePrefix: row.reference_prefix?.trim() || defaults.referencePrefix,
    headerSubtitle: row.header_subtitle?.trim() || defaults.headerSubtitle,
    showTin: row.show_tin ?? true,
    showWcf: row.show_wcf ?? true,
    showRegNumber: row.show_reg_number ?? true,
    showAddress: row.show_address ?? true,
    showConfidentialWatermark: row.show_confidential_watermark ?? false,
    footerNote: row.footer_note?.trim() || defaults.footerNote,
    signatories: sigs,
    updatedAt: row.updated_at ?? undefined,
  };
}

export async function saveCompanyReportSettings(
  settings: CompanyReportSettings,
  userId?: string,
): Promise<CompanyReportSettings> {
  const { data, error } = await supabase
    .from("company_report_settings")
    .upsert(
      {
        company_id: settings.companyId,
        display_name: settings.displayName.trim(),
        logo_data_url: settings.logoDataUrl,
        accent_color: settings.accentColor.trim() || "#2f6fed",
        reference_prefix:
          settings.referencePrefix.trim().toUpperCase() || "RPT",
        header_subtitle: settings.headerSubtitle.trim(),
        show_tin: settings.showTin,
        show_wcf: settings.showWcf,
        show_reg_number: settings.showRegNumber,
        show_address: settings.showAddress,
        show_confidential_watermark: settings.showConfidentialWatermark,
        footer_note: settings.footerNote.trim(),
        signatories: settings.signatories,
        updated_by: userId ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id" },
    )
    .select(
      "company_id, display_name, logo_data_url, accent_color, reference_prefix, header_subtitle, show_tin, show_wcf, show_reg_number, show_address, show_confidential_watermark, footer_note, signatories, updated_at",
    )
    .single();

  if (error) throw new Error(error.message);
  const row = data as unknown as CompanyReportSettingsRow;
  return {
    ...settings,
    updatedAt: row.updated_at ?? new Date().toISOString(),
  };
}

/**
 * Resize an uploaded image logo on an offscreen canvas (max 360x140 PNG)
 * so stored base64 branding remains lightweight and crisp in reports.
 */
export function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error("Invalid image format. Please upload PNG, JPG, SVG, or WebP."));
      img.onload = () => {
        const maxWidth = 360;
        const maxHeight = 140;
        const scale = Math.min(
          1,
          maxWidth / (img.width || maxWidth),
          maxHeight / (img.height || maxHeight),
        );
        const width = Math.max(1, Math.round((img.width || maxWidth) * scale));
        const height = Math.max(
          1,
          Math.round((img.height || maxHeight) * scale),
        );

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas rendering unavailable."));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  });
}
