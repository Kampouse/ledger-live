import type { AccountBridge } from "@ledgerhq/types-live";
import { getMainAccount } from "@ledgerhq/coin-framework/account/helpers";
import BigNumber from "bignumber.js";
import type { AleoAccount, Transaction as AleoTransaction } from "../types";
import { isPrivateTransaction, parseMicrocredits } from "../logic/utils";
import { createTransaction } from "./createTransaction";
import { prepareTransaction } from "./prepareTransaction";

export const estimateMaxSpendable: AccountBridge<
  AleoTransaction,
  AleoAccount
>["estimateMaxSpendable"] = async ({ account, parentAccount, transaction }) => {
  const mainAccount = getMainAccount(account, parentAccount);
  const t = transaction ?? createTransaction(mainAccount);

  const preparedTransaction = await prepareTransaction(mainAccount, {
    ...t,
    useAllAmount: true,
  });

  // FIXME:
  if (isPrivateTransaction(preparedTransaction)) {
    return new BigNumber(
      parseMicrocredits(preparedTransaction.amountRecord?.data.microcredits ?? "0"),
    );
  }

  return preparedTransaction.amount;
};
