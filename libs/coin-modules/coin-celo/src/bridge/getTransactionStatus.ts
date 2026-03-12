import { isValidAddress } from "@celo/utils/lib/address";
import { findSubAccountById } from "@ledgerhq/coin-framework/account/index";
import {
  AmountRequired,
  FeeNotLoaded,
  InvalidAddress,
  InvalidAddressBecauseDestinationIsAlsoSource,
  NotEnoughBalance,
  RecipientRequired,
} from "@ledgerhq/errors";
import { AccountBridge } from "@ledgerhq/types-live";
import { BigNumber } from "bignumber.js";
import { CeloAllFundsWarning } from "../errors";
import { getPendingStakingOperationAmounts, getVote } from "../logic";
import { celoKit } from "../network/sdk";
import { CeloAccount, Transaction, TransactionStatus } from "../types";
import { isSameTokenAsFee, convertNumberDecimals } from "./utils";

const kit = celoKit();

// Arbitrary buffer for paying fees of next transactions. 0.05 Celo for ~100 transactions
const FEES_SAFETY_BUFFER = new BigNumber(5000000000000000);

export const getTransactionStatus: AccountBridge<
  Transaction,
  CeloAccount,
  TransactionStatus
>["getTransactionStatus"] = async (account, transaction) => {
  const errors: Record<string, Error> = {};
  const warnings: Record<string, Error> = {};
  const useAllAmount = !!transaction.useAllAmount;

  if (account.freshAddress === transaction.recipient) {
    errors.recipient = new InvalidAddressBecauseDestinationIsAlsoSource();
  }

  if (!transaction.fees || !transaction.fees.gt(0)) {
    errors.fees = new FeeNotLoaded();
  }

  const pendingOperationAmounts = getPendingStakingOperationAmounts(account);
  const lockedGold = await kit.contracts.getLockedGold();
  const nonvotingLockedGoldBalance = await lockedGold.getAccountNonvotingLockedGold(
    account.freshAddress,
  );
  // Deduct pending vote operations from the non-voting locked balance
  const totalNonVotingLockedBalance = nonvotingLockedGoldBalance.minus(
    pendingOperationAmounts.vote,
  );

  // Deduct pending lock operations from the spendable balance
  const totalSpendableBalance = account.spendableBalance.minus(pendingOperationAmounts.lock);
  const estimatedFees = transaction.fees || new BigNumber(0);

  const tokenAccount = findSubAccountById(account, transaction.subAccountId || "");
  const isTokenTransaction = tokenAccount?.type === "TokenAccount";

  let amount: BigNumber = new BigNumber(0);
  if (useAllAmount && (transaction.mode === "unlock" || transaction.mode === "vote")) {
    amount = totalNonVotingLockedBalance ?? new BigNumber(0);
  } else if (useAllAmount && transaction.mode === "revoke") {
    const revoke = getVote(account, transaction.recipient, transaction.index);
    if (revoke?.amount) amount = revoke.amount;
  } else if (useAllAmount) {
    amount = isTokenTransaction
      ? tokenAccount.spendableBalance
      : totalSpendableBalance.minus(estimatedFees);
  } else {
    amount = new BigNumber(transaction.amount);
  }

  if (amount.lt(0)) amount = new BigNumber(0);

  if (
    (account.celoResources?.lockedBalance.gt(0) ||
      !!account.celoResources?.pendingWithdrawals?.length) &&
    (transaction.useAllAmount || totalSpendableBalance.minus(amount).lt(FEES_SAFETY_BUFFER)) &&
    ["send", "lock"].includes(transaction.mode)
  ) {
    warnings.amount = new CeloAllFundsWarning();
  }

  if (!["register", "withdraw", "activate"].includes(transaction.mode)) {
    if (amount.lte(0) && !useAllAmount) {
      errors.amount = new AmountRequired();
    }
  }

  // Determine if we're paying fees in the same currency we're sending
  const sameTokenAsFee = isSameTokenAsFee(
    isTokenTransaction,
    tokenAccount?.token?.contractAddress,
    transaction.feeCurrencyUnwrapped,
  );

  // Convert fees to token's decimals if needed for totalSpent calculation
  let feesForTotalSpent = estimatedFees;
  if (sameTokenAsFee && isTokenTransaction && tokenAccount) {
    // Both amount and fees need to be in the same decimal scale
    // Fees are in Wei (18 decimals), amount is in token decimals
    feesForTotalSpent = convertNumberDecimals(estimatedFees, tokenAccount.token.units[0].magnitude);
  }

  // Calculate totalSpent - only add fees if paying in the same currency
  const totalSpent = sameTokenAsFee ? amount.plus(feesForTotalSpent) : amount;

  if (transaction.mode === "unlock" || transaction.mode === "vote") {
    if (!errors.amount && totalNonVotingLockedBalance && amount.gt(totalNonVotingLockedBalance)) {
      errors.amount = new NotEnoughBalance();
    }
  } else if (transaction.mode === "revoke") {
    const revoke = getVote(account, transaction.recipient, transaction.index);
    if (!errors.amount && revoke?.amount && amount.gt(revoke.amount))
      errors.amount = new NotEnoughBalance();
  } else {
    // For token transactions, compare against token's spendable balance
    if (isTokenTransaction && tokenAccount) {
      if (!errors.amount && sameTokenAsFee && totalSpent.gt(tokenAccount.spendableBalance)) {
        errors.amount = new NotEnoughBalance();
      } else if (!errors.amount && !sameTokenAsFee && amount.gt(tokenAccount.spendableBalance)) {
        errors.amount = new NotEnoughBalance();
      }
      // For token transactions paying fees in same token, check token balance covers fees
      if (!errors.amount && sameTokenAsFee && tokenAccount.spendableBalance.lt(feesForTotalSpent)) {
        errors.amount = new NotEnoughBalance();
      }
    } else {
      // For CELO transactions, compare against main account's spendable balance
      if (!errors.amount && sameTokenAsFee && totalSpent.gt(totalSpendableBalance)) {
        errors.amount = new NotEnoughBalance();
      } else if (!errors.amount && !sameTokenAsFee && amount.gt(totalSpendableBalance)) {
        errors.amount = new NotEnoughBalance();
      }
      // For CELO transactions, check CELO balance covers fees
      if (!errors.amount && totalSpendableBalance.lt(estimatedFees)) {
        errors.amount = new NotEnoughBalance();
      }
    }
  }

  // Convert fees to the correct decimals for display if using a non-native fee currency
  const feeCurrencyAccount = findSubAccountById(account, transaction.feeCurrencyAccountId ?? "");
  const formattedEstimatedFees = feeCurrencyAccount
    ? convertNumberDecimals(estimatedFees, feeCurrencyAccount.token.units[0].magnitude)
    : estimatedFees;

  if (transaction.mode === "send") {
    if (!transaction.recipient && !errors.recipient) {
      errors.recipient = new RecipientRequired();
    } else if (!isValidAddress(transaction.recipient) && !errors.recipient) {
      errors.recipient = new InvalidAddress("", {
        currencyName: account.currency.name,
      });
    }

    // For token transactions, compare against token balance; for CELO, compare against CELO balance
    const balanceToCheck =
      isTokenTransaction && tokenAccount ? tokenAccount.spendableBalance : totalSpendableBalance;
    const feesToCheck = sameTokenAsFee && isTokenTransaction ? feesForTotalSpent : estimatedFees;

    const insufficientBalance = sameTokenAsFee
      ? totalSpent.gt(balanceToCheck) || balanceToCheck.lt(feesToCheck)
      : amount.gt(balanceToCheck);
    if (!errors.amount && insufficientBalance) {
      errors.amount = new NotEnoughBalance();
    }

    if (isTokenTransaction) {
      // For token transactions, totalSpent depends on whether fees are in the same token
      // If fees are in a different token, we can only show the amount (can't add different currencies)
      // If fees are in the same token, show amount + fees (both already in token's decimals)
      return {
        errors,
        warnings,
        estimatedFees: formattedEstimatedFees,
        amount,
        totalSpent,
        feeCurrencyAccountId: transaction.feeCurrencyAccountId,
      };
    }
  }

  return {
    errors,
    warnings,
    estimatedFees: formattedEstimatedFees,
    amount,
    totalSpent,
    feeCurrencyAccountId: transaction.feeCurrencyAccountId,
  };
};

export default getTransactionStatus;
