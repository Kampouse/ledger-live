import { Observable } from "rxjs";
import { CoinType, CryptoCurrency, CryptoCurrencyId } from "@ledgerhq/types-cryptoassets";
import { CurrencyConfig } from "@ledgerhq/coin-framework/config";
import type { BitcoinAccount } from "./types";
import type { AccountShapeInfo } from "@ledgerhq/coin-framework/lib/bridge/jsHelpers";
import { SyncConfig } from "@ledgerhq/types-live";
import type { SyncedShielded } from "@ledgerhq/zcash-shielded/ZCash";

export type BitcoinConfigInfo = CurrencyConfig;

type BitcoinCoinConfig = {
  info: BitcoinConfigInfo;
};

type FamilyConfig = {
  sync?: (
    acc: AccountShapeInfo<BitcoinAccount>,
    syncConfig: SyncConfig,
  ) => Observable<SyncedShielded>;
};

const familyConfigsById: Record<CryptoCurrencyId, FamilyConfig> = {
  zcash: {
    sync: (acc: AccountShapeInfo<BitcoinAccount>, syncConfig: SyncConfig) => {
      const zcashShieldedModule = import("@ledgerhq/zcash-shielded/ZCash");
      zcashShieldedModule.then();
      return new Observable<SyncedShielded>();
    },
  },
};

export type CoinConfig = (currency: CryptoCurrency) => BitcoinCoinConfig;

let coinConfig: CoinConfig | undefined;

const findFamilyConfigById = (cryptoCurrencyId: CryptoCurrencyId): FamilyConfig | undefined =>
  familyConfigsById[cryptoCurrencyId];

export const setCoinConfig = (config: CoinConfig): void => {
  coinConfig = config;
};

export const getCoinConfig = (
  currency: CryptoCurrency,
): BitcoinCoinConfig & { family: FamilyConfig | undefined } => {
  if (!coinConfig) {
    throw new Error("Bitcoin module config not set");
  }

  const coin = coinConfig(currency);
  const family = findFamilyConfigById(currency.id);

  return {
    ...coin,
    family,
  };
};
