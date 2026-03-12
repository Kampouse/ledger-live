import { TRANSACTION_TYPE } from "@ledgerhq/live-common/families/aleo/contants";
import type { Transaction } from "@ledgerhq/live-common/families/aleo/types";
import type { TransactionCommon } from "@ledgerhq/types-live";

const PUBLIC_BALANCE_TRANSACTION_TYPES = [
  TRANSACTION_TYPE.TRANSFER_PUBLIC,
  TRANSACTION_TYPE.CONVERT_PUBLIC_TO_PRIVATE,
] as const;

const PRIVATE_BALANCE_TRANSACTION_TYPES = [
  TRANSACTION_TYPE.TRANSFER_PRIVATE,
  TRANSACTION_TYPE.CONVERT_PRIVATE_TO_PUBLIC,
] as const;

export const isPublicBalanceTransaction = (transaction: Transaction) =>
  PUBLIC_BALANCE_TRANSACTION_TYPES.includes(transaction.mode);

export const isPrivateBalanceTransaction = (transaction: Transaction) =>
  PRIVATE_BALANCE_TRANSACTION_TYPES.includes(transaction.mode);

export const getBalanceTypeLabelTranslationKey = (transaction: Transaction) =>
  isPrivateBalanceTransaction(transaction)
    ? "aleo.operations.type.private"
    : "aleo.operations.type.public";

export const isAleoTransaction = (transaction?: TransactionCommon): transaction is Transaction =>
  transaction?.family === "aleo" && "mode" in transaction && typeof transaction.mode === "string";
