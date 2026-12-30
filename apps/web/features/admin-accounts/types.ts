export type Account = {
  id: string;
  name_bn: string | null;
  name_en: string | null;
  type: string;
  sold: number;
  online: number;
  cash: number;
  fee: number;
  paid_out: number;
  /** Below zero, the clinic owes us: the commission on its cash is more than what came online. */
  balance: number;
};

export interface Accounts {
  total: number;
  sold: number;
  fee: number;
  balance: number;
  receivable: number;
  accounts: Account[];
}
