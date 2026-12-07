// Used by Deduction/Bill/Advance variable sets
export type PaymentCategory = "Permanent" | "Temporary";

// Generalized Payment Variable classification types
export type PaymentVariableCategory =
  | "Permanent"
  | "Temporary"
  | "Other Temporary";

export type OtherTemporaryTreatment =
  | "taxable_no_pension"
  | "pension_non_taxable"
  | "non_taxable_no_pension";

export const OTHER_TEMPORARY_TREATMENTS: {
  id: OtherTemporaryTreatment;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: "taxable_no_pension",
    label: "Taxable, No Pension",
    shortLabel: "Taxable · No Pension",
    description: "Subject to income tax (PAYE) but excluded from pension.",
  },
  {
    id: "pension_non_taxable",
    label: "Pensionable, Non-Taxable",
    shortLabel: "Pension · Non-Taxable",
    description: "Included in pension calculation but exempt from income tax.",
  },
  {
    id: "non_taxable_no_pension",
    label: "Non-Taxable, No Pension",
    shortLabel: "Non-Taxable · No Pension",
    description: "Exempt from both income tax and pension calculation.",
  },
];

export const OTHER_TEMPORARY_TREATMENT_MAP: Record<
  OtherTemporaryTreatment,
  (typeof OTHER_TEMPORARY_TREATMENTS)[number]
> = OTHER_TEMPORARY_TREATMENTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<
    OtherTemporaryTreatment,
    (typeof OTHER_TEMPORARY_TREATMENTS)[number]
  >,
);

export interface PaymentPicklistItem {
  id: string;
  name: string;
  description: string;
  active: boolean;
  createdAt: string;
}

export interface CreatePaymentPicklistInput {
  name: string;
  description?: string;
  active?: boolean;
}

export interface PaymentVariable {
  id: string;
  index: number;
  picklistItemId: string | null;
  name: string;
  category: PaymentVariableCategory;
  treatment: OtherTemporaryTreatment | null;
  active: boolean;
  createdAt: string;
}

export interface CreatePaymentVariableInput {
  picklistItemId?: string | null;
  name: string;
  category: PaymentVariableCategory;
  treatment?: OtherTemporaryTreatment | null;
}
