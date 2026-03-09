import { encodeAccountId, getSyncHash } from "@ledgerhq/coin-framework/account/index";
import { GetAccountShape, mergeOps } from "@ledgerhq/coin-framework/bridge/jsHelpers";
import { encodeOperationId } from "@ledgerhq/coin-framework/operation";
import BigNumber from "bignumber.js";
import { getAlpacaApi } from "./alpaca";
import { adaptCoreOperationToLiveOperation, cleanedOperation, extractBalance } from "./utils";
import { inferSubOperations } from "@ledgerhq/coin-framework/serialization";
import { buildSubAccounts, mergeSubAccounts } from "./buildSubAccounts";
import type { Operation } from "@ledgerhq/coin-framework/api/types";
import type { OperationCommon } from "./types";
import type { Account, TokenAccount } from "@ledgerhq/types-live";

function isNftCoreOp(operation: Operation): boolean {
  return (
    typeof operation.details?.ledgerOpType === "string" &&
    ["NFT_IN", "NFT_OUT"].includes(operation.details?.ledgerOpType)
  );
}

function isIncomingCoreOp(operation: Operation): boolean {
  const type =
    typeof operation.details?.ledgerOpType === "string"
      ? operation.details.ledgerOpType
      : operation.type;

  return type === "IN";
}

function isInternalLiveOp(operation: OperationCommon): boolean {
  return !!operation.extra?.internal;
}

/** True when the op is a main-account (native) op, not a token/sub-account op */
function isNativeLiveOp(operation: OperationCommon): boolean {
  const assetReference = operation.extra?.assetReference;
  const assetOwner = operation.extra?.assetOwner;
  const hasAssetReference = typeof assetReference === "string" && assetReference.length > 0;
  const hasAssetOwner = typeof assetOwner === "string" && assetOwner.length > 0;

  // Native ops are those that do not have a non-empty asset reference/owner
  return !(hasAssetReference || hasAssetOwner);
}

/**
 * Parent recipients for token-only ops: use the token contract (assetReference), not the token transfer recipient.
 */
function getTokenContract(op: OperationCommon): string | undefined {
  const ref = op.extra?.assetReference;
  return typeof ref === "string" && ref.length > 0 ? ref : undefined;
}

/** Get the fee payer for this tx from the op (from API/extra). */
function getFeePayer(op: OperationCommon): string | undefined {
  const fp = op.extra?.feePayer;
  return typeof fp === "string" && fp.length > 0 ? fp : undefined;
}

/** Compare two addresses for equality, ignoring case. */
function isSameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Group operations by hash, preserving order. */
function groupByHash(operations: OperationCommon[]): Map<string, OperationCommon[]> {
  const result = new Map<string, OperationCommon[]>();
  for (const op of operations) {
    const existing = result.get(op.hash);
    if (existing) existing.push(op);
    else result.set(op.hash, [op]);
  }
  return result;
}

/**
 * Emit parent operations per tx hash so the account has one top-level operation per transaction for normal transactions,
 * and two for self-sends (IN + OUT) or internal-only (NONE + IN).
 */
function buildParentOperations(
  newSubAccounts: TokenAccount[],
  newNonInternalOperations: OperationCommon[],
  newInternalOperations: OperationCommon[],
  accountId: string,
  address: string,
): OperationCommon[] {
  const result: OperationCommon[] = [];

  // Group operations by hash
  const nonInternalByHash = groupByHash(newNonInternalOperations);
  const internalByHash = groupByHash(newInternalOperations);

  // Inspect non-internal ops first to create parent ops
  for (const [hash, transactionOps] of nonInternalByHash) {
    const nativeOps = transactionOps.filter(isNativeLiveOp);
    const subOperations = inferSubOperations(hash, newSubAccounts);
    const internalOperations = internalByHash.get(hash) ?? [];

    // If transaction has native ops, use them as parents
    if (nativeOps.length > 0) {
      for (const nativeOp of nativeOps) {
        // Native outgoing operation with value 0 (only fees) => output as single FEES op
        if (
          nativeOp.type === "OUT" &&
          nativeOp.value !== null &&
          nativeOp.fee != null &&
          nativeOp.value.eq(nativeOp.fee)
        ) {
          result.push(
            cleanedOperation({
              id: encodeOperationId(accountId, nativeOp.hash, "FEES"),
              hash: nativeOp.hash,
              accountId,
              type: "FEES",
              value: nativeOp.fee,
              fee: nativeOp.fee,
              blockHash: nativeOp.blockHash,
              blockHeight: nativeOp.blockHeight,
              senders: nativeOp.senders,
              recipients: nativeOp.recipients,
              date: nativeOp.date,
              transactionSequenceNumber: nativeOp.transactionSequenceNumber,
              hasFailed: nativeOp.hasFailed,
              extra: {},
              subOperations,
              internalOperations,
            }),
          );
        }

        // Otherwise, don't transform the operation
        else {
          result.push(
            cleanedOperation({
              ...nativeOp,
              subOperations,
              internalOperations,
            }),
          );
        }
      }
    }

    // If transaction has no native ops, create a synthetic parent
    else {
      // Parent operation is of type FEES if account has paid fees for the transaction, NONE otherwise.
      // In the case of smart contract interaction, the contract must be the recipient of the parent operation => this
      // is why we need to extract this information from the operation details.
      const firstOp = transactionOps[0];
      const feePayer = getFeePayer(firstOp);
      const isFeePayer = feePayer !== undefined && isSameAddress(address, feePayer);
      const parentType = isFeePayer ? "FEES" : "NONE";
      const parentValue = isFeePayer ? firstOp.fee : new BigNumber(0);
      const contract = getTokenContract(firstOp);
      const parentRecipients = contract !== undefined ? [contract] : firstOp.recipients ?? [];
      const parentSenders = firstOp.senders ?? [];
      result.push(
        cleanedOperation({
          id: encodeOperationId(accountId, firstOp.hash, parentType),
          hash: firstOp.hash,
          accountId,
          type: parentType,
          value: parentValue,
          fee: firstOp.fee,
          blockHash: firstOp.blockHash,
          blockHeight: firstOp.blockHeight,
          senders: parentSenders,
          recipients: parentRecipients,
          date: firstOp.date,
          transactionSequenceNumber: firstOp.transactionSequenceNumber,
          hasFailed: firstOp.hasFailed,
          extra: {},
          subOperations,
          internalOperations,
        }),
      );
    }
  }

  // If transaction only has internal ops, we must create a synthetic parent op as well
  for (const [hash, internalOperations] of internalByHash) {
    if (nonInternalByHash.has(hash)) continue;

    // This case happens when an address A calls a smart contract, that performs a transfer from B to C, seen from B or
    // C's perspective. In this case, the parent operation must be of type NONE, with A as the sender and the contract
    // as the recipient => the sender of the internal operation is used as the recipient of the synthetic parent operation.

    const subOperations = inferSubOperations(hash, newSubAccounts);
    const firstInternal = internalOperations[0];
    if (!firstInternal) continue;
    const feePayer = getFeePayer(firstInternal);
    if (feePayer != null) {
      result.push(
        cleanedOperation({
          id: encodeOperationId(accountId, hash, "NONE"),
          hash,
          accountId,
          type: "NONE",
          value: new BigNumber(0),
          fee: firstInternal.fee,
          blockHash: firstInternal.blockHash,
          blockHeight: firstInternal.blockHeight,
          senders: [feePayer],
          recipients: firstInternal.senders,
          date: firstInternal.date,
          transactionSequenceNumber: firstInternal.transactionSequenceNumber,
          hasFailed: firstInternal.hasFailed,
          extra: {},
          subOperations,
          internalOperations,
        }),
      );
    }
    for (const internalOp of internalOperations) {
      result.push(
        cleanedOperation({
          ...internalOp,
          subOperations,
          internalOperations,
        }),
      );
    }
  }

  return result;
}

export function genericGetAccountShape(network: string, kind: string): GetAccountShape {
  return async (info, syncConfig) => {
    const { address, initialAccount, currency, derivationMode } = info;
    const alpacaApi = getAlpacaApi(currency.id, kind);

    if (alpacaApi.getChainSpecificRules) {
      const chainSpecificValidation = alpacaApi.getChainSpecificRules();
      if (chainSpecificValidation.getAccountShape) {
        chainSpecificValidation.getAccountShape(address);
      }
    }

    const accountId = encodeAccountId({
      type: "js",
      version: "2",
      currencyId: currency.id,
      xpubOrAddress: address,
      derivationMode,
    });

    const blockInfo = await alpacaApi.lastBlock();
    const balanceRes = await alpacaApi.getBalance(address);
    const nativeAsset = extractBalance(balanceRes, "native");

    const allTokenAssetsBalances = balanceRes.filter(b => b.asset.type !== "native");
    const nativeBalance = BigInt(nativeAsset?.value ?? "0");

    const spendableBalance = BigInt(nativeBalance - BigInt(nativeAsset?.locked ?? "0"));

    // Normalize pre-alpaca operations to the new accountId to keep UI rendering consistent
    const oldOps = ((initialAccount?.operations || []) as OperationCommon[]).map(op =>
      op.accountId === accountId
        ? op
        : { ...op, accountId, id: encodeOperationId(accountId, op.hash, op.type) },
    );
    const cursor = oldOps[0]?.extra?.pagingToken || "";
    const syncHash = await getSyncHash(currency.id, syncConfig.blacklistedTokenIds);
    const syncFromScratch = !initialAccount?.blockHeight || initialAccount?.syncHash !== syncHash;

    // Calculate minHeight for pagination
    const minHeight = syncFromScratch ? 0 : (oldOps[0]?.blockHeight ?? 0) + 1;
    const paginationCursor = cursor && !syncFromScratch ? cursor : undefined;

    const { items: newCoreOps } = await alpacaApi.listOperations(address, {
      minHeight,
      cursor: paginationCursor,
      order: "desc",
    });
    const newOps = newCoreOps
      .filter(op => !isNftCoreOp(op) && (!isIncomingCoreOp(op) || !op.tx.failed))
      .map(op => adaptCoreOperationToLiveOperation(accountId, op)) as OperationCommon[];

    const newAssetOperations = newOps.filter(
      operation =>
        operation?.extra?.assetReference &&
        operation?.extra?.assetOwner &&
        !["OPT_IN", "OPT_OUT"].includes(operation.type),
    );

    const newInternalOperations: OperationCommon[] = [];
    const newNonInternalOperations: OperationCommon[] = [];
    for (const op of newOps) {
      if (isInternalLiveOp(op)) newInternalOperations.push(op);
      else newNonInternalOperations.push(op);
    }

    const newSubAccounts = await buildSubAccounts({
      accountId,
      allTokenAssetsBalances,
      syncConfig,
      operations: newAssetOperations,
      getTokenFromAsset: alpacaApi.getTokenFromAsset,
    });
    const subAccounts = syncFromScratch
      ? newSubAccounts
      : mergeSubAccounts(initialAccount?.subAccounts ?? [], newSubAccounts);

    const newOpsWithSubs = buildParentOperations(
      newSubAccounts,
      newNonInternalOperations,
      newInternalOperations,
      accountId,
      address,
    );
    // Try to refresh known pending and broadcasted operations (if not already updated)
    // Useful for integrations without explorers
    const operationsToRefresh = initialAccount?.pendingOperations.filter(
      pendingOp =>
        pendingOp.hash && // operation has been broadcasted
        !newOpsWithSubs.some(newOp => pendingOp.hash === newOp.hash), // operation is not confirmed yet
    );
    const confirmedOperations =
      alpacaApi.refreshOperations && operationsToRefresh?.length
        ? await alpacaApi.refreshOperations(operationsToRefresh)
        : [];
    const newOperations = [...confirmedOperations, ...newOpsWithSubs];
    const operations = mergeOps(syncFromScratch ? [] : oldOps, newOperations) as OperationCommon[];

    const res: Partial<Account> = {
      id: accountId,
      xpub: address,
      blockHeight: operations.length === 0 ? 0 : blockInfo.height || initialAccount?.blockHeight,
      balance: new BigNumber(nativeBalance.toString()),
      spendableBalance: new BigNumber(spendableBalance.toString()),
      operations,
      subAccounts,
      operationsCount: operations.length,
      syncHash,
    };
    return res;
  };
}
