import {
  TransactionIntent,
  MemoNotSupported,
  BufferTxData,
} from "@ledgerhq/coin-framework/api/types";
import { getCallData } from "./common";

export function getTxData(intent: TransactionIntent<MemoNotSupported, BufferTxData>): BufferTxData {
  return {
    value: getCallData(intent),
    type: "buffer",
  };
}
