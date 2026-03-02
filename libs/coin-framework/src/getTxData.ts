import { TransactionIntent, TxDataNotSupported } from "./api/types";

export function getTxData(_intent: TransactionIntent): TxDataNotSupported {
  return { type: "none" };
}
