import { test } from "tests/fixtures/common";
import { Account } from "@ledgerhq/live-common/e2e/enum/Account";
import { Fee } from "@ledgerhq/live-common/e2e/enum/Fee";
import { Transaction } from "@ledgerhq/live-common/e2e/models/Transaction";
import { addTmsLink } from "tests/utils/allureUtils";
import { getDescription } from "tests/utils/customJsonReporter";
import { getFamilyByCurrencyId } from "@ledgerhq/live-common/currencies/helpers";
import { liveDataWithRecipientAddressCommand } from "tests/utils/cliCommandsUtils";
import { Currency } from "@ledgerhq/live-common/e2e/enum/Currency";

const NEW_SEND_FLOW_FAMILIES = [
  "tezos",
  "tron",
  "evm",
  "near",
  "solana",
  "algorand",
  "stellar",
  "xrp",
  "bitcoin",
  "kaspa",
];

const MEMO_FAMILIES = new Set(["algorand", "stellar", "xrp", "solana"]);

const transactionsNewSendFlow = [
  {
    transaction: new Transaction(Account.sep_ETH_1, Account.sep_ETH_2, "0.00001", Fee.SLOW),
    xrayTicket: "B2CQA-2574",
  },
  {
    transaction: new Transaction(Account.POL_1, Account.POL_2, "0.001", Fee.SLOW),
    xrayTicket: "B2CQA-2807",
  },
  {
    transaction: new Transaction(Account.DOGE_1, Account.DOGE_2, "0.01", Fee.SLOW),
    xrayTicket: "B2CQA-2573",
  },
  {
    transaction: new Transaction(Account.BCH_1, Account.BCH_2, "0.0001", Fee.SLOW),
    xrayTicket: "B2CQA-2808",
  },
  {
    transaction: new Transaction(Account.ALGO_1, Account.ALGO_2, "0.001"),
    xrayTicket: "B2CQA-2810",
  },
  {
    transaction: new Transaction(Account.SOL_1, Account.SOL_2, "0.000001", undefined, "noTag"),
    xrayTicket: "B2CQA-2811",
  },
  {
    transaction: new Transaction(Account.TRX_1, Account.TRX_2, "0.01"),
    xrayTicket: "B2CQA-2812",
  },
  {
    transaction: new Transaction(Account.XLM_1, Account.XLM_2, "0.0001", undefined, "noTag"),
    xrayTicket: "B2CQA-2813",
  },
  {
    transaction: new Transaction(Account.XRP_1, Account.XRP_2, "0.0001", undefined, "noTag"),
    xrayTicket: "B2CQA-2816",
  },
  {
    transaction: new Transaction(
      Account.BTC_NATIVE_SEGWIT_1,
      Account.BTC_NATIVE_SEGWIT_2,
      "0.00001",
      Fee.MEDIUM,
    ),
    xrayTicket: "B2CQA-3925",
  },
  {
    transaction: new Transaction(Account.ETH_1, Account.ETH_3, "0.0001", Fee.SLOW),
    xrayTicket: "B2CQA-3924",
  },
  {
    transaction: new Transaction(Account.KASPA_1, Account.KASPA_2, "0.2"),
    xrayTicket: "B2CQA-3840",
  },
  {
    transaction: new Transaction(Account.BASE_1, Account.BASE_2, "0.000001"),
    xrayTicket: "B2CQA-4225",
  },
];

const LNS_UNSUPPORTED_CURRENCIES = new Set([Currency.SUI.id, Currency.VET.id, Currency.HBAR.id]);

function shouldSkipLNSTag(currencyId: string): boolean {
  return LNS_UNSUPPORTED_CURRENCIES.has(currencyId);
}

test.describe("New Send Flow", () => {
  for (const entry of transactionsNewSendFlow) {
    const tx = entry.transaction;
    const family = getFamilyByCurrencyId(tx.accountToDebit.currency.id);
    const hasMemo = family ? MEMO_FAMILIES.has(family) : false;

    test.describe(`Send via new flow: ${tx.accountToDebit.accountName} → ${tx.accountToCredit.accountName}`, () => {
      test.use({
        userdata: "skip-onboarding",
        speculosApp: tx.accountToDebit.currency.speculosApp,
        cliCommands: [liveDataWithRecipientAddressCommand(tx)],
        featureFlags: {
          newSendFlow: {
            enabled: true,
            params: { families: NEW_SEND_FLOW_FAMILIES },
          },
        },
      });

      test(
        `Send ${tx.amount} ${tx.accountToDebit.currency.ticker} from ${tx.accountToDebit.accountName} to ${tx.accountToCredit.accountName}`,
        {
          tag: [
            "@NanoSP",
            ...(shouldSkipLNSTag(tx.accountToDebit.currency.id) ? [] : ["@LNS"]),
            "@NanoX",
            "@Stax",
            "@Flex",
            "@NanoGen5",
            `@${tx.accountToDebit.currency.id}`,
            ...(family ? [`@family-${family}`] : []),
          ],
          annotation: { type: "TMS", description: entry.xrayTicket },
        },
        async ({ app }) => {
          await addTmsLink(getDescription(test.info().annotations, "TMS").split(", "));

          await app.layout.goToAccounts();
          await app.accounts.navigateToAccountByName(tx.accountToDebit.accountName);
          await app.account.clickSend();
          await app.newSendFlow.waitForDialog();

          await app.newSendFlow.typeAddress(tx.accountToCredit.address ?? "");
          await app.newSendFlow.waitForRecipientValidation();

          if (hasMemo) {
            if (tx.memoTag && tx.memoTag !== "noTag") {
              await app.newSendFlow.typeMemo(tx.memoTag);
              await app.newSendFlow.clickOnSendToButton();
            } else {
              await app.newSendFlow.skipMemo();
            }
          } else {
            await app.newSendFlow.clickOnSendToButton();
          }

          await app.newSendFlow.fillCryptoAmount(tx.amount);

          if (tx.speed) {
            await app.newSendFlow.selectFeePreset(tx.speed);
          }

          await app.newSendFlow.clickReview();

          await app.newSendFlow.waitForSignature();
          await app.speculos.signSendTransaction(tx);
          await app.newSendFlow.waitForConfirmation();
        },
      );
    });
  }
});
