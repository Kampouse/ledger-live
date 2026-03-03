import { getCryptoCurrencyById } from "@ledgerhq/cryptoassets";
import { getCoinConfig, setCoinConfig } from "../../config";

describe("getCoinConfig", () => {
  test("selects Bitcoin family config settings without optional sync method", () => {
    const currency = getCryptoCurrencyById("bitcoin");
    setCoinConfig(() => ({ info: {} }));
    const coinConfig = getCoinConfig(currency);

    expect(coinConfig).toHaveProperty("family", undefined);
  });

  test("selects ZCash family config settings with optional sync method", () => {
    const currency = getCryptoCurrencyById("zcash");
    setCoinConfig(() => ({ info: {} }));
    const coinConfig = getCoinConfig(currency);

    expect(coinConfig).toMatchObject({
      family: {
        sync: expect.anything(),
      },
    });

    expect(coinConfig.family.sync).toBeInstanceOf(Function);
  });
});
