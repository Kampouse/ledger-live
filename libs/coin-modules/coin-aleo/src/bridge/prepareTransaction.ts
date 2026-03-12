import BigNumber from "bignumber.js";
import type { AccountBridge } from "@ledgerhq/types-live";
import { updateTransaction } from "@ledgerhq/coin-framework/bridge/jsHelpers";
import aleoCoinConfig from "../config";
import { estimateFees } from "../logic";
import { calculateAmount, findBestRecordForFee, isPrivateTransaction } from "../logic/utils";
import type { AleoAccount, Transaction as AleoTransaction } from "../types";

export const prepareTransaction: AccountBridge<
  AleoTransaction,
  AleoAccount
>["prepareTransaction"] = async (account, transaction) => {
  const config = aleoCoinConfig.getCoinConfig(account.currency);
  const feeEstimation = estimateFees({
    configOrCurrencyId: config,
    transactionType: transaction.mode,
  });

  const estimatedFees = new BigNumber(feeEstimation.value.toString());
  const calculatedAmount = calculateAmount({ transaction, account, estimatedFees });

  if (isPrivateTransaction(transaction)) {
    const feeRecord = findBestRecordForFee({
      unspentRecords: account.aleoResources?.unspentPrivateRecords ?? [],
      selectedAmountRecord: transaction.amountRecord,
      targetFee: estimatedFees,
    });

    console.log("*** prepareTransaction - updating fee record", {
      account,
      transaction,
      calculatedAmount,
      estimatedFees,
      feeRecord,
    });

    return updateTransaction(transaction, {
      amount: calculatedAmount.amount,
      fees: estimatedFees,
      feeRecord,
    });
  }

  return updateTransaction(transaction, {
    amount: calculatedAmount.amount,
    fees: estimatedFees,
  });
};
