import {
  findSubAccountById,
  getMainAccount,
  isTokenAccount,
} from "@ledgerhq/coin-framework/account/helpers";
import type { AccountBridge } from "@ledgerhq/types-live";
import BigNumber from "bignumber.js";
import { CeloAccount, Transaction } from "../types";
import createTransaction from "./createTransaction";
import getTransactionStatus from "./getTransactionStatus";
import prepareTransaction from "./prepareTransaction";
import { convertNumberDecimals, isSameTokenAsFee, normalizeAndSubtract } from "./utils";

export const estimateMaxSpendable: AccountBridge<
  Transaction,
  CeloAccount
>["estimateMaxSpendable"] = async ({ account, parentAccount, transaction }) => {
  const mainAccount = getMainAccount(account, parentAccount);

  const tokenAccount = findSubAccountById(mainAccount, transaction?.subAccountId ?? "");
  const fromTokenAccount = tokenAccount && isTokenAccount(tokenAccount);

  const t = await prepareTransaction(mainAccount, {
    ...createTransaction(account),
    ...transaction,
    useAllAmount: true,
  });

  const { amount } = await getTransactionStatus(mainAccount, t);
  const fees = t.fees ?? BigNumber(0);

  // Determine if fee token matches send token
  const shouldSubtractFee = isSameTokenAsFee(
    !!fromTokenAccount,
    tokenAccount?.token?.contractAddress,
    t.feeCurrencyUnwrapped,
  );

  if (fromTokenAccount) {
    return shouldSubtractFee
      ? BigNumber.max(
          0,
          // we need to do it, since it used in directly in UI, otherwise it will display an incorrect max amount.
          // For example, if return USDC(6 decimals currency) as an 18-decimal number, UI will try to divide it by 10^6,
          // and will inflate number by 10^12
          convertNumberDecimals(
            normalizeAndSubtract(tokenAccount?.balance, fees),
            tokenAccount?.token.units[0].magnitude,
          ),
        )
      : tokenAccount.spendableBalance;
  } else {
    // Native CELO transfer
    return shouldSubtractFee
      ? account.spendableBalance.gt(fees)
        ? amount.minus(fees)
        : new BigNumber(0)
      : account.spendableBalance;
  }
};

export default estimateMaxSpendable;
