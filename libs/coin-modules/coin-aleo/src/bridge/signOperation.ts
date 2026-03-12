import { Observable } from "rxjs";
import type { AccountBridge } from "@ledgerhq/types-live";
import type {
  FeeEstimation,
  MemoNotSupported,
  TransactionIntent,
} from "@ledgerhq/coin-framework/api/types";
import type { SignerContext } from "@ledgerhq/coin-framework/signer";
import invariant from "invariant";
import { decodeAccountId } from "@ledgerhq/coin-framework/lib/account/accountId";
import {
  type Transaction,
  type AleoSigner,
  type AleoAccount,
  type SignedAleoTransaction,
  type FeeConfiguration,
  type AleoTransactionIntentData,
  PreparedRequestResponse,
} from "../types";
import { sdkClient } from "../network/sdk";
import { craftTransaction } from "../logic";
import { createFeeIntent, fromHex, isPrivateTransaction, toHex } from "../logic/utils";
import { buildOptimisticOperation } from "./buildOptimisticOperation";

export const buildSignOperation =
  (
    signerContext: SignerContext<AleoSigner>,
  ): AccountBridge<Transaction, AleoAccount>["signOperation"] =>
  ({ account, transaction, deviceId }) =>
    new Observable(o => {
      void (async function () {
        try {
          o.next({
            type: "device-signature-requested",
          });

          const viewKey = decodeAccountId(account.id).customData;
          invariant(viewKey, "aleo: missing view key in account id");

          const customFees: FeeEstimation = {
            value: BigInt(transaction.fees.toString()),
          };

          const feeConfiguration: FeeConfiguration = {
            function_name: isPrivateTransaction(transaction) ? "fee_private" : "fee_public",
            max_base_fee: transaction.fees.toString(),
            max_priority_fee: "0",
          };

          // 1. map transaction to transaction intent
          const txIntent: TransactionIntent<MemoNotSupported, AleoTransactionIntentData> = {
            intentType: "transaction",
            amount: BigInt(transaction.amount.toString()),
            asset: { type: "native " },
            recipient: transaction.recipient,
            sender: account.freshAddress,
            type: transaction.mode,
            ...(transaction.useAllAmount && { useAllAmount: true }),
            ...(isPrivateTransaction(transaction) && {
              data: {
                type: transaction.mode,
                record: transaction.amountRecord,
              },
            }),
          };

          // 2. create transaction request from intent
          const craftedTx = await craftTransaction({
            currency: account.currency,
            viewKey,
            txIntent,
            feeConfiguration,
          });

          console.log("signOperation - craft tx", { txIntent, craftedTx, feeConfiguration });

          // @ts-expect-error - adjust
          const request = fromHex<PreparedRequestResponse>(craftedTx.transaction);

          console.log("signOperation - request", { request });

          const signedTx = await signerContext(deviceId, async signer => {
            // 3. sign transaction request
            const rootIntentSignature = await signer.signRootIntent(
              account.freshAddressPath,
              Buffer.from(request.tlv, "hex"),
            );
            console.log("signOperation - sign root intent", rootIntentSignature);

            // 4. create authorization
            const authorization = await sdkClient.createAuthorization({
              currency: account.currency,
              request,
              signatures: rootIntentSignature.signature,
              viewKey,
            });
            console.log("signOperation - authorization", authorization);

            // TODO: ignore fee authorization for private when only 1 record is available (depending on isFeeSponsored flag)
            // 5. create fee request
            const feeIntent = createFeeIntent({
              baseFee: customFees.value,
              executionId: authorization.execution_id,
              ...(isPrivateTransaction(transaction) && {
                record: transaction.feeRecord,
              }),
            });

            const feeRequest = await sdkClient.createRequestFromIntent({
              currency: account.currency,
              viewKey,
              intent: feeIntent,
              feeConfiguration: null,
            });
            console.log("signOperation - fee request", feeRequest);

            // 6. sign fee request
            const feeIntentSignature = await signer.signFeeIntent(
              Buffer.from(feeRequest.tlv, "hex"),
            );
            console.log("signOperation - sign fee intent", feeIntentSignature);

            // 7. create fee authorization
            const feeAuthorization = await sdkClient.createAuthorization({
              currency: account.currency,
              request: feeRequest,
              signatures: feeIntentSignature.signature,
              viewKey,
            });
            console.log("signOperation - fee authorization", feeAuthorization);

            const signedTransaction = {
              authorization: authorization.authorization,
              feeAuthorization: feeAuthorization.authorization,
            } satisfies SignedAleoTransaction;

            console.log("signOperation - signed transaction", signedTransaction);

            return toHex(signedTransaction);
          });

          o.next({
            type: "device-signature-granted",
          });

          const operation = buildOptimisticOperation({
            account,
            transaction,
          });

          console.log("signOperation - optimistic operation", operation);

          o.next({
            type: "signed",
            signedOperation: {
              operation,
              signature: signedTx,
            },
          });

          o.complete();
        } catch (err) {
          o.error(err);
        }
      })();
    });
