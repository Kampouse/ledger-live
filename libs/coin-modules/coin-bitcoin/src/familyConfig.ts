import { defer, from, mergeMap, Observable } from "rxjs";
import type { CryptoCurrencyId } from "@ledgerhq/types-cryptoassets";
import type { SyncedShielded, ZCash } from "@ledgerhq/zcash-shielded/ZCash";
import { ZCASH_JSON_RPC_SERVER } from "@ledgerhq/zcash-shielded/constants";
import type { AccountShapeInfo } from "@ledgerhq/coin-framework/bridge/jsHelpers";
import type { SyncConfig } from "@ledgerhq/types-live";
import type { BitcoinAccount, ZcashAccount } from "./types";

export type FamilyConfig = {
  sync?: (
    acc: AccountShapeInfo<BitcoinAccount>,
    syncConfig: SyncConfig,
  ) => Observable<SyncedShielded>;
};

const ZCASH_MAX_BATCH_SIZE = 100;

// Lazy load zcash-shielded only when needed for Zcash currency
// The module is cached to avoid reloading on subsequent calls
let zcashShieldedModule: Promise<{
  default: typeof import("@ledgerhq/zcash-shielded/ZCash"); ZCash: typeof ZCash;
}> | null = null;

const getZcashShieldedModule = () => {
  if (!zcashShieldedModule) {
    zcashShieldedModule = import("@ledgerhq/zcash-shielded/ZCash");
  }
  return zcashShieldedModule;
};

const familyConfigsById: Partial<Record<CryptoCurrencyId, FamilyConfig>> = {
  zcash: {
    sync: (acc: AccountShapeInfo<ZcashAccount>, _syncConfig: SyncConfig) => {
      return defer(() => {
        const zcashModule = getZcashShieldedModule();
        const viewingKey = acc.initialAccount?.privateInfo?.ufvk;

        if (!zcashModule) {
            throw new Error("Could not load zcash-shielded")
        }

        if (!viewingKey) {
            throw new Error("Missing ufvk");
        }

        return from(zcashModule).pipe(
          mergeMap(module => {
            const zcash = new module.ZCash({
              nodeUrl: ZCASH_JSON_RPC_SERVER,
            });

            return zcash.syncShielded({
              startBlockHeight: acc.initialAccount?.blockHeight || 0,
              viewingKey,
              maxBatchSize: ZCASH_MAX_BATCH_SIZE,
            });
          }),
        );
      });
    },
  },
};

export const findFamilyConfigById = (
  cryptoCurrencyId: CryptoCurrencyId,
): FamilyConfig | undefined => familyConfigsById[cryptoCurrencyId];
