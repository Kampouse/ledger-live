---
name: e2e-swap
description: Write or update E2E tests for the swap feature in ledger-live-desktop (Playwright) and ledger-live-mobile (Detox). Use this skill whenever the user mentions swap tests, swap e2e, exchange tests, swap webview, provider selection, quote verification, device confirmation flows for swap, swap page objects, swap spec files, KYC banners, LNS compatibility, swap validation errors, swap history, multi-step approval, or any testing related to the swap/exchange feature — even if they don't explicitly say "e2e". Also use when adding new swap currency pairs, testing provider-specific flows (Changelly, Velora, 1inch, Uniswap, etc.), or working with the swap confirmation drawer.
---

# Swap E2E Testing

## Architecture

Swap UI is a separate webapp (`swap-live-app`) loaded inside a webview. After clicking "Exchange"/"Swap with {provider}", the webapp communicates via Wallet API to the host app (LLD/LLM), which opens native drawers/screens for device signing.

### Desktop (Playwright + Electron)

- `electronApp.windows()[0]` = **main window** (native drawers, device actions, confirmation)
- `electronApp.windows()[1]` = **swap webview** (form inputs, quotes, provider selection)

Most `SwapPage` methods need `electronApp` passed in (webview). `SwapConfirmationDrawer` methods operate on the main window and do not need `electronApp`.

### Mobile (Detox + React Native)

- **Native elements** — accessed via Detox matchers (`getElementById`, `tapByElement`, etc.)
- **Webview elements** — accessed via Detox web helpers (`getWebElementByTestId`, `tapWebElementByTestId`, etc.)

Mobile has **no window index distinction**. All webview interaction uses global web helpers. Native elements (e.g. the Continue button on the device action screen) use standard Detox matchers.

---

## Files

### Desktop
- **Specs:** `e2e/desktop/tests/specs/*swap*.spec.ts`
- **Page objects:** `e2e/desktop/tests/page/swap.page.ts`, `e2e/desktop/tests/page/drawer/swap.confirmation.drawer.ts`
- **Utilities:** `e2e/desktop/tests/utils/swapUtils.ts`, `e2e/desktop/tests/utils/cliCommandsUtils.ts`

### Mobile
- **Shared test builders:** `e2e/mobile/specs/swap/otherTestCases/swap.other.ts` (exported functions like `runSwapMultiStepProviderFlowTest`)
- **Spec files:** `e2e/mobile/specs/swap/**/*.spec.ts` (each imports and calls a builder from `swap.other.ts` or `swap.ts`)
- **Page object:** `e2e/mobile/page/liveApps/swapLiveApp.ts`
- **Web element helpers:** `e2e/mobile/helpers/elementHelpers.ts` (global `WebElementHelpers`)
- **Utilities:** `e2e/mobile/utils/swapUtils.ts`

### Shared Models
- `libs/ledger-live-common/e2e/models/Swap.ts`, `libs/ledger-live-common/e2e/enum/Provider.ts`, `libs/ledger-live-common/e2e/enum/Account.ts`

---

## Reference Spec Files (Desktop)

| File                            | Tests                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `specs/send.swap.spec.ts`       | Happy-path swap with device confirmation (data-driven loop over currency pairs)  |
| `specs/ui.swap.spec.ts`         | UI assertions: LNS banners, KYC warnings, inline app install                     |
| `specs/validation.swap.spec.ts` | Error messages for insufficient funds, too-low amounts, fee errors               |
| `specs/provider.swap.spec.ts`   | Provider-specific flows (Velora, 1inch), best offer checks, landing page         |
| `specs/accounts.swap.spec.ts`   | Account selection, rejection on device, different-seed tests, currency switching |
| `specs/entrypoint.swap.spec.ts` | Entry points (portfolio, market, account page), send max, swap history           |

---

## Setup Rules (Desktop)

Every desktop swap spec follows the same setup pattern:

1. **`setupEnv(true)`** — sets `SWAP_DISABLE_APPS_INSTALL=true` + `DISABLE_TRANSACTION_BROADCAST=1`.
2. **`speculosApp: AppInfos.EXCHANGE`** — the Exchange app handles the swap signing protocol.
3. **`cliCommandsOnApp` with `liveDataWithAddressCommand`** — pre-seeds both from/to accounts.
4. **`setExchangeDependencies` in `test.beforeEach`** — tells Speculos which coin apps to load. Names use underscores (`Binance_Smart_Chain`).
5. **`{ scope: "test" }`** — ensures CLI commands run per-test, not per-suite.
6. **`"skip-onboarding"` userdata** — bypasses onboarding unless testing pre-populated state.

## Setup Rules (Mobile)

Mobile swap specs use a `beforeAllFunction` in `swap.other.ts`:

1. **`setEnv("DISABLE_TRANSACTION_BROADCAST", true)`** — set at module level.
2. **`app.init({ speculosApp: AppInfos.EXCHANGE, ... })`** — initializes with Exchange app.
3. **`cliCommandsOnApp`** — pre-seeds accounts via `liveDataWithAddressCommand(account)`, which also calls `CLI.getAddress` to populate `account.address`.
4. **`app.speculos.setExchangeDependencies(fromAccount, toAccount)`** — called in `beforeAll`, accepts account objects directly (unlike desktop which uses string arrays).
5. **Feature flags** — `ptxSwapLiveAppMobile` (not `ptxSwapLiveApp`) with `manifest_id` param.
6. **Swap readiness** — call `waitSwapReady()` before `swapSetup()` and await the ready promise after deeplink navigation:
   ```typescript
   await app.portfolio.waitForPortfolioPageToLoad();
   const readyPromise = waitSwapReady();
   await app.swap.openViaDeeplink();
   await swapSetup();
   await readyPromise;
   ```

---

## Example: Desktop Spec Structure

```typescript
import test from "tests/fixtures/common";
import { Account, TokenAccount } from "@ledgerhq/live-common/e2e/enum/Account";
import { AppInfos } from "@ledgerhq/live-common/e2e/enum/AppInfos";
import { setExchangeDependencies } from "@ledgerhq/live-common/e2e/speculos";
import { Swap } from "@ledgerhq/live-common/e2e/models/Swap";
import { setupEnv, performSwapUntilQuoteSelectionStep } from "tests/utils/swapUtils";
import { liveDataWithAddressCommand } from "tests/utils/cliCommandsUtils";

test.describe("Swap - My Test Scenario", () => {
  setupEnv(true);
  const fromAccount = Account.ETH_1;
  const toAccount = Account.BTC_NATIVE_SEGWIT_1;
  const accPair = [fromAccount, toAccount].map(a => a.currency.speculosApp.name.replace(/ /g, "_"));

  test.beforeEach(async () => { setExchangeDependencies(accPair.map(n => ({ name: n }))); });
  test.use({
    userdata: "skip-onboarding",
    speculosApp: AppInfos.EXCHANGE,
    cliCommandsOnApp: [
      [
        { app: fromAccount.currency.speculosApp, cmd: liveDataWithAddressCommand(fromAccount) },
        { app: toAccount.currency.speculosApp, cmd: liveDataWithAddressCommand(toAccount) },
      ],
      { scope: "test" },
    ],
  });

  test("description", { tag: ["@NanoSP", "@NanoX", "@Stax", "@Flex", "@NanoGen5"] },
    async ({ app, electronApp }) => {
      const minAmount = await app.swap.getMinimumAmount(fromAccount, toAccount);
      const swap = new Swap(fromAccount, toAccount, minAmount);
      await performSwapUntilQuoteSelectionStep(app, electronApp, swap, minAmount);
      // ... assertions
    });
});
```

## Example: Mobile Spec Structure

Mobile uses a **builder pattern**: spec files import a builder function from `swap.other.ts` and call it with test data.

```typescript
// swapMultiStepProviders.spec.ts
import { TokenAccount, Account } from "@ledgerhq/live-common/e2e/enum/Account";
import { Provider } from "@ledgerhq/live-common/e2e/enum/Provider";
import { runSwapMultiStepProviderFlowTest } from "./swap.other";

const tests = [
  { fromAccount: TokenAccount.ETH_USDT_1, toAccount: Account.ETH_1, provider: Provider.VELORA },
  { fromAccount: TokenAccount.ETH_USDT_1, toAccount: Account.ETH_1, provider: Provider.ONE_INCH },
];
const tags = ["@NanoSP", "@LNS", "@NanoX", "@Stax", "@Flex", "@NanoGen5", "@ethereum", "@family-evm"];

for (const { fromAccount, toAccount, provider } of tests) {
  runSwapMultiStepProviderFlowTest(fromAccount, toAccount, provider, tags);
}
```

---

## Mobile Webview Interaction — Critical Rules

Mobile swap tests interact with `swap-live-app` rendered inside an `RNCWKWebView`. This requires Detox web helpers — **NOT** Playwright locators.

### Helpers (global, from `elementHelpers.ts`)

| Helper                                         | Purpose                                              |
| ---------------------------------------------- | ---------------------------------------------------- |
| `getWebElementByTestId(id, index?)`            | Get webview element by `data-testid` CSS selector    |
| `waitWebElementByTestId(id, timeout?)`         | Poll until element exists in webview DOM             |
| `waitForWebElementToBeEnabled(id, timeout?)`   | Poll until element is not disabled                   |
| `tapWebElementByTestId(id, index?)`            | Tap webview element via Detox `.tap()`               |
| `tapWebElementByElement(element)`              | Tap a pre-fetched `WebElement` reference             |
| `getWebElementText(id)`                        | Read `innerText` of webview element                  |
| `typeTextByWebTestId(id, text)`                | Set input value via `runScript` + dispatch `input`   |
| `getValueByWebTestId(id)`                      | Read `<input>` `.value`                              |
| `getWebElementsByCssSelector(selector)`        | Collect all matching elements (loop until throws)    |
| `detoxExpect(element).toExist()`               | Assert element exists                                |

### Tap vs JS Click — When to Use Which

- **`tapWebElementByTestId(id)`** — works for most standard HTML buttons. Uses Detox native tap on the webview element's coordinates.
- **`button.runScript((el: HTMLElement) => el.click())`** — use this for buttons that Detox `.tap()` fails to activate. This is common in the **multi-step approval flow** where Lumen UI `<Button>` components may not respond to coordinate-based taps.

**Rule of thumb:** If a webview button is confirmed visible/enabled but `.tap()` has no effect, switch to `runScript(el => el.click())`.

### SVG Icons and `data-testid` Forwarding

Lumen UI symbol components (e.g. `<Information>`) render SVGs. In the mobile Detox webview, **`data-testid` attributes on SVG icon components are NOT forwarded to the DOM**. Do not assert on icon test IDs (`quoteCardTestId-networkFees-infoIcon`, `QuoteCard-rate-infoIcon`) in mobile tests — they will always fail with `toExist()`. Assert on HTML element test IDs instead (`execute-swap-button-step-approval`, `quotes-countdown`, `execute-button`).

---

## Multi-Step Transaction Flow (swap-live-app)

For ERC-20 token swaps (e.g. USDT→ETH), `swap-live-app` uses a multi-step approval flow at route `/multi-step-transaction`. The page renders steps sequentially:

| Step ID          | Component (active state)      | Key test ID                              |
| ---------------- | ----------------------------- | ---------------------------------------- |
| `revoke`         | `RevokeStep`                  | —                                        |
| `approve_token`  | `ApproveTokenActiveStep`      | `give-approval-button`                   |
| `sign_permit`    | `AuthorizeStep`               | —                                        |
| `swap`           | `SignToSwapActiveStep`        | `execute-swap-button-step-approval`      |

Each step renders its "active" variant only when its `status === "active"`. Inactive steps render a minimal heading with no interactive elements.

**Pre-approved tokens:** When the token is already approved, step 1 (`approve_token`) renders as success/skipped and the `swap` step is immediately active. The test should directly target `execute-swap-button-step-approval`.

### Mobile Multi-Step Test Pattern

```typescript
// In the test (swap.other.ts builder):
await performSwapUntilQuoteSelectionStep(fromAccount, toAccount, minAmount, true);
await app.swapLiveApp.selectSpecificProvider(provider.uiName);
await app.swapLiveApp.tapExecuteSwap();                             // enters multi-step flow
await app.swapLiveApp.checkElementsPresenceOnMultiStepSwapApproval(); // wait for swap step active
await app.swapLiveApp.tapSwapOnMultiStepApproval();                 // JS click on swap CTA
await app.swapLiveApp.verifyContinueButtonVisible();                // native device action drawer
```

### SwapLiveAppPage Multi-Step Methods (mobile)

| Method                                       | Purpose                                                           |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `checkElementsPresenceOnMultiStepSwapApproval()` | Wait for `quotes-countdown` + `execute-swap-button-step-approval` |
| `tapSwapOnMultiStepApproval()`               | Wait enabled + JS `el.click()` on `execute-swap-button-step-approval` |

---

## SwapLiveAppPage Methods (mobile — `e2e/mobile/page/liveApps/swapLiveApp.ts`)

All methods operate on the webview via global Detox web helpers. No `electronApp` parameter.

| Method                                                  | Purpose                                         |
| ------------------------------------------------------- | ----------------------------------------------- |
| `expectSwapLiveApp()`                                   | Assert swap form loaded                         |
| `getMinimumAmount(from, to)`                            | Min swap amount from staging API                |
| `inputAmount(amount)`                                   | Type into amount input                          |
| `tapFromCurrency()` / `tapToCurrency()`                 | Open from/to selectors                          |
| `tapGetQuotesButton()`                                  | Tap "Get Quotes" (mobile-specific button)       |
| `waitForQuotes()`                                       | Wait for quotes + countdown stable              |
| `checkQuotes()`                                         | Assert `number-of-quotes` exists                |
| `selectExchange()`                                      | Auto-pick first non-KYC native provider         |
| `selectSpecificProvider(uiName)`                        | Click named provider quote card                 |
| `tapExecuteSwap()`                                      | Tap `execute-button` CTA                        |
| `tapExecuteSwapOnStepApproval()`                        | Tap `execute-swap-button-step-approval` via Detox tap |
| `tapSwapOnMultiStepApproval()`                          | JS click `execute-swap-button-step-approval`    |
| `checkElementsPresenceOnSwapApprovalStep()`             | Assert countdown + info icons (desktop flow)    |
| `checkElementsPresenceOnMultiStepSwapApproval()`        | Assert countdown + swap button (multi-step)     |
| `verifyContinueButtonVisible()`                         | Assert native Continue button visible           |
| `clickSwapMax()`                                        | Toggle max + wait for to-amount                 |
| `switchYouSendAndYouReceive()`                          | Flip from/to                                    |
| `checkAssetFrom(ticker, amount)`                        | Assert from-asset                               |
| `checkAssetTo(ticker, amount)`                          | Assert to-asset                                 |
| `verifySwapAmountErrorMessageIsCorrect(msg)`            | Assert error on from-amount                     |
| `goToProviderLiveApp(provider)`                         | Click CTA + handle redirect to provider app     |

---

## SwapPage Methods — Desktop (webview — needs `electronApp`)

| Method                                                        | Purpose                                    |
| ------------------------------------------------------------- | ------------------------------------------ |
| `goAndWaitForSwapToBeReady(fn)`                               | Navigate + wait for "Swap Live App Loaded" |
| `getMinimumAmount(from, to)`                                  | Min swap amount from staging API           |
| `fillInOriginCurrencyAmount(electronApp, amount)`             | Fill amount input                          |
| `selectFromAccountCoinSelector(electronApp)`                  | Open "from" selector                       |
| `selectToAccountCoinSelector(electronApp)`                    | Open "to" selector                         |
| `checkAssetFrom(electronApp, ticker)`                         | Assert from-asset                          |
| `checkAssetTo(electronApp, ticker)`                           | Assert to-asset                            |
| `selectExchangeWithoutKyc(electronApp, swap?)`                | Auto-pick compatible provider              |
| `selectSpecificProvider(provider, electronApp)`               | Click named provider                       |
| `clickExchangeButton(electronApp)`                            | Click "Exchange" CTA                       |
| `clickExecuteSwapButton(electronApp)`                         | Click "Execute Swap" on approval step      |
| `clickSwapMax(electronApp)`                                   | Click max toggle                           |
| `switchYouSendAndYouReceive(electronApp)`                     | Flip from/to                               |
| `checkQuotes(electronApp)`                                    | Assert quotes visible                      |
| `verifySwapAmountErrorMessageIsCorrect(electronApp, msg)`     | Assert error msg                           |
| `checkFeeErrorMessage(electronApp, msg)`                      | Assert insufficient funds banner           |
| `checkBannerVisibility(electronApp, shouldBeVisible, testId)` | Assert banner visibility by `data-test-id` |

## SwapConfirmationDrawer Methods — Desktop (main page — no `electronApp`)

| Method                                         | Purpose                                                    |
| ---------------------------------------------- | ---------------------------------------------------------- |
| `verifyExchangeCompletedTextContent(currency)` | Assert "Transaction broadcast successfully" (120s timeout) |
| `checkErrorMessage(msg)`                       | Assert device action error                                 |
| `checkKycWarningBannerVisible()`               | Assert footer contains "AML/KYC"                           |

---

## Webview Test IDs (swap-live-app)

`from-account-coin-selector`, `to-account-coin-selector`, `from-account-amount-input`, `from-account-max-toggle`, `number-of-quotes`, `quotes-countdown`, `compact-quote-card-provider-name-{name}`, `execute-button`, `execute-button-disabled`, `execute-swap-button-step-approval`, `give-approval-button`, `from-account-error`, `insufficient-funds-warning`, `insufficient-funds-buy-button`, `incompatibility-banner-partner`, `to-account-switch-accounts`

## Native Drawer Test IDs

`device-swap-summary`, `amountSent`, `amountReceived`, `provider`, `fees`, `sourceAccount`, `targetAccount`, `swap-drawer-footer-terms`, `swap-completed-message`, `swap-completed-description`, `swap-id`, `error-description-deviceAction`

## Feature Flags

| Flag                        | Platform | Purpose                                     |
| --------------------------- | -------- | ------------------------------------------- |
| `ptxSwapLiveApp`            | Desktop  | Controls manifest ID (`params.manifest_id`) |
| `ptxSwapLiveAppMobile`      | Mobile   | Controls manifest ID for LLM                |
| `ptxSwapLiveAppKycWarning`  | Both     | Enables KYC warning banners                 |
| `ptxSwapDetailedView`       | Desktop  | Enables detailed confirmation view          |

---

## Common Pitfalls

- **Desktop window confusion:** `SwapPage` methods that take `electronApp` interact with the webview (window `[1]`). `SwapConfirmationDrawer` methods interact with the main window (window `[0]`). Mixing these up causes "element not found" errors.
- **Mobile SVG test IDs:** Lumen UI `<Information>` SVG icons don't forward `data-testid` to the DOM in mobile webview. Never assert `toExist()` on icon test IDs in Detox — use `execute-swap-button-step-approval` or `quotes-countdown` instead.
- **Mobile tap failures on webview buttons:** If Detox `.tap()` doesn't activate a button confirmed to be visible/enabled, use `button.runScript((el: HTMLElement) => el.click())` for a JS-level click.
- **Timing after max toggle / amount change:** Add `checkQuotes()` to wait for quotes before selecting a provider.
- **Provider availability is not guaranteed:** Providers can be temporarily unavailable. Use retry patterns.
- **Forgetting `{ scope: "test" }` (desktop):** Without this, CLI commands run once per suite and test state bleeds.
- **Speculos app name format:** `setExchangeDependencies` expects underscored names (`Binance_Smart_Chain`).
- **Multi-step flow mismatch:** After `tapExecuteSwap()` for ERC-20 tokens, the page navigates to `/multi-step-transaction`. If token approval is pre-approved, the swap step is immediately active. If NOT pre-approved, `approve_token` step is active first (use `give-approval-button`). Check which step is active before asserting.
