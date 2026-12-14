export interface PensionReceipt {
  id: string;
  companyId: string;
  payrollPeriodId: string;
  payrollPeriod: string;
  nssfReceiptNumber: string;
  nssfReceiptDate: string;
  psssfReceiptNumber: string;
  psssfReceiptDate: string;
  companyPFReceiptNumber: string;
  companyPFReceiptDate: string;
  updatedAt: string;
}

export interface PensionReceiptFormValues {
  nssfReceiptNumber: string;
  nssfReceiptDate: string;
  psssfReceiptNumber: string;
  psssfReceiptDate: string;
  companyPFReceiptNumber: string;
  companyPFReceiptDate: string;
}

export interface PensionReceiptsModalProps {
  onClose: () => void;
}

export const emptyForm: PensionReceiptFormValues = {
  nssfReceiptNumber: "",
  nssfReceiptDate: "",
  psssfReceiptNumber: "",
  psssfReceiptDate: "",
  companyPFReceiptNumber: "",
  companyPFReceiptDate: "",
};
