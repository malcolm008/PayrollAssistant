export interface BroadcastRecord {
  id: string;
  companyId: string;
  payrollPeriodId: string | null;
  payrollPeriod: string;
  message: string;
  recipientCount: number;
  sentByName: string;
  sentAt: string;
  status: "Sent";
}

export interface BroadcastEmployee {
  id: string;
  name: string;
  status: string;
}

export interface PayslipBroadcastModalProps {
  employees: BroadcastEmployee[];
  onClose: () => void;
}
