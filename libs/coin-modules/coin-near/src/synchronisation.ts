import { encodeAccountId } from "@ledgerhq/coin-framework/account/accountId";
import type { GetAccountShape } from "@ledgerhq/coin-framework/bridge/jsHelpers";
import type { TokenAccount } from "@ledgerhq/types-live";
import { makeSync, mergeOps } from "@ledgerhq/coin-framework/bridge/jsHelpers";
import { getAccount, getOperations, getAccountTokens, createTokenAccount } from "./api";
import { NearAccount } from "./types";

export const getAccountShape: GetAccountShape<NearAccount> = async info => {
  const { address, initialAccount, currency, derivationMode } = info;
  const oldOperations = initialAccount?.operations || [];

  const accountId = encodeAccountId({
    type: "js",
    version: "2",
    currencyId: currency.id,
    xpubOrAddress: address,
    derivationMode,
  });

  // Get native NEAR account data
  const { blockHeight, balance, spendableBalance, nearResources } = await getAccount(address);

  // Get operations
  const newOperations = await getOperations(accountId, address);
  const operations = mergeOps(oldOperations, newOperations);

  // Load NEP-141 tokens from NearBlocks indexer
  let subAccounts: TokenAccount[] = [];
  try {
    const tokens = await getAccountTokens(address);
    console.log(`Found ${tokens.length} NEP-141 tokens for ${address}`);

    subAccounts = tokens
      .map(token => createTokenAccount(token, accountId, currency.id))
      .filter(account => account !== null);

    console.log(`Created ${subAccounts.length} token accounts with non-zero balance`);
  } catch (error) {
    console.error("Failed to load NEP-141 tokens:", error);
    // Continue without tokens if fetch fails
  }

  const shape = {
    id: accountId,
    balance,
    spendableBalance,
    operationsCount: operations.length,
    blockHeight,
    nearResources,
    subAccounts,
  };

  return { ...shape, operations };
};

const postSync = (initial: NearAccount, synced: NearAccount): NearAccount => {
  const pendingOperations = initial.pendingOperations || [];

  if (pendingOperations.length === 0) {
    return synced;
  }

  const { operations } = synced;

  synced.pendingOperations = pendingOperations.filter(
    po => !operations.some(o => o.hash === po.hash),
  );

  return synced;
};

export const sync = makeSync({ getAccountShape, postSync });
