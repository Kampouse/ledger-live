import { defer, from, mergeMap, Observable } from "rxjs";
import type { CryptoCurrencyId } from "@ledgerhq/types-cryptoassets";
import type { SyncedShielded } from "@ledgerhq/zcash-shielded/ZCash";
import type { BitcoinAccount } from "./types";
import type { AccountShapeInfo } from "@ledgerhq/coin-framework/lib/bridge/jsHelpers";
import type { SyncConfig } from "@ledgerhq/types-live";

export type FamilyConfig = {
  sync?: (
    acc: AccountShapeInfo<BitcoinAccount>,
    syncConfig: SyncConfig,
  ) => Observable<SyncedShielded>;
};

// Lazy load zcash-shielded only when needed for Zcash currency
// The module is cached to avoid reloading on subsequent calls
let zcashShieldedModule: Promise<{
  default: typeof import("@ledgerhq/zcash-shielded/ZCash");
}> | null = null;

const getZcashShieldedModule = () => {
  if (!zcashShieldedModule) {
    zcashShieldedModule = import("@ledgerhq/zcash-shielded/ZCash");
  }
  return zcashShieldedModule;
};

const familyConfigsById: Record<CryptoCurrencyId, FamilyConfig> = {
  zcash: {
    sync: (acc: AccountShapeInfo<BitcoinAccount>, _syncConfig: SyncConfig) => {
      return defer(() => {
        const module = getZcashShieldedModule();

        if (!module) {
            throw new Error("Could not load zcash-shielded")
        }

        return from(module).pipe(
          mergeMap(module => {
            const zcash = new module.default({
              nodeUrl: "http://localhost:18232",
            });

            return zcash.syncShielded({
              startBlockHeight: acc.initialAccount?.blockHeight || 0,
              viewingKey: "123abc",
              maxBatchSize: 100,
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
