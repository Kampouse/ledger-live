import { Account, TokenAccount } from "@ledgerhq/live-common/e2e/enum/Account";
import { Provider } from "@ledgerhq/live-common/e2e/enum/Provider";
import { runSwapMultiStepProviderFlowTest } from "./swap.other";

const swapMultiStepProviderFlowTests = [
  {
    fromAccount: TokenAccount.ETH_USDT_1,
    toAccount: Account.ETH_1,
    provider: Provider.VELORA,
  },
];

const tags = [
  "@NanoSP",
  "@LNS",
  "@NanoX",
  "@Stax",
  "@Flex",
  "@NanoGen5",
  "@ethereum",
  "@family-evm",
];

for (const { fromAccount, toAccount, provider } of swapMultiStepProviderFlowTests) {
  runSwapMultiStepProviderFlowTest(fromAccount, toAccount, provider, tags);
}
