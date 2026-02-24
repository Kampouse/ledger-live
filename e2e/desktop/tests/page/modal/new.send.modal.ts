import { expect } from "@playwright/test";
import { Fee } from "@ledgerhq/live-common/e2e/enum/Fee";
import { step } from "tests/misc/reporters/step";
import { Modal } from "tests/component/modal.component";

export type StellarMemoType = "NO_MEMO" | "MEMO_TEXT" | "MEMO_ID" | "MEMO_HASH" | "MEMO_RETURN";

export class NewSendModal extends Modal {
  // ========== Dialog container ==========
  readonly dialog = this.page.getByRole("dialog");

  // ========== Header elements ==========
  readonly headerTitle = this.dialog.getByTestId("send-dialog-header");
  readonly backButton = this.headerTitle.getByRole("button", { name: "Go back" });
  override readonly closeButton = this.headerTitle.getByRole("button", { name: "Close" });

  readonly recipientInput = this.dialog.getByTestId("send-recipient-input");
  readonly editRecipientButton = this.dialog.getByTestId("send-edit-recipient-button");

  // ========== RECIPIENT STEP ==========
  readonly addressMatchedTitle = this.dialog.getByTestId("send-address-matched-title");
  readonly recentTileMoreActionsButtons = this.dialog.getByTestId("send-recent-tile-action");
  readonly removeRecentMenuItem = this.page.getByRole("menuitem", { name: /remove/i });

  readonly sendToButton = this.dialog.getByTestId("send-matched-address-button");
  readonly visibleSendToButton = this.dialog
    .locator('[data-testid="send-matched-address-button"]:visible')
    .first();
  readonly addressNotFoundText = this.dialog.getByText(/address not found/i).first();
  readonly validationStatusMessage = this.dialog.getByTestId("address-validation-status");

  // Banners
  readonly sanctionedBanner = this.dialog.getByTestId("sanctioned-address-banner");
  readonly recipientErrorBanner = this.dialog.getByTestId("recipient-error-banner");
  readonly senderErrorBanner = this.dialog.getByTestId("sender-error-banner");

  // Memo
  readonly memoInput = this.dialog.getByTestId("send-memo-input");
  readonly memoOptionNoMemo = this.page.getByTestId("send-memo-select-option-NO_MEMO");
  readonly memoOptionText = this.page.getByTestId("send-memo-select-option-MEMO_TEXT");
  readonly memoOptionId = this.page.getByTestId("send-memo-select-option-MEMO_ID");
  readonly memoOptionHash = this.page.getByTestId("send-memo-select-option-MEMO_HASH");
  readonly memoOptionReturn = this.page.getByTestId("send-memo-select-option-MEMO_RETURN");
  readonly skipMemoProposal = this.dialog.getByTestId("send-skip-memo-proposal");
  readonly skipMemoLink = this.dialog.getByTestId("send-skip-memo-link");
  readonly skipMemoConfirmButton = this.dialog.getByTestId("send-skip-memo-confirm-button");
  readonly neverAskAgainSkipMemoButton = this.dialog.getByTestId(
    "send-skip-memo-never-ask-again-button",
  );

  // ========== AMOUNT STEP ==========
  readonly amountInput = this.dialog.getByTestId("send-amount-input");
  readonly amountErrorMessage = this.dialog.getByTestId("send-amount-message");
  readonly quickAction25 = this.dialog.getByTestId("send-quick-actions-quarter");
  readonly quickAction50 = this.dialog.getByTestId("send-quick-actions-half");
  readonly quickAction75 = this.dialog.getByTestId("send-quick-actions-threeQuarters");
  readonly quickActionMax = this.dialog.getByTestId("send-quick-actions-max");
  readonly feesMenuTrigger = this.dialog.getByTestId("send-network-fees-menu-trigger");
  readonly reviewButton = this.dialog.getByTestId("send-review-button");
  readonly getFundsButton = this.dialog.getByTestId("send-get-funds-button");
  readonly toggleInputModeButton = this.dialog.getByTestId("send-toggle-input-mode-button");

  // ========== CONFIRMATION STEP ==========
  readonly confirmationStatusContent = this.dialog.locator(
    '[data-testid="send-confirmation-success-content"], [data-testid="send-confirmation-error-content"], [data-testid="send-confirmation-info-content"]',
  );

  // ========== SIGNATURE STEP ==========
  readonly deviceActionLoader = this.page.getByTestId("device-action-loader");
  readonly signaturePrompt = this.page.getByTestId("send-signature-prompt");

  // ========== DIALOG LIFECYCLE ==========

  @step("Wait for send flow dialog to open")
  async waitForDialog() {
    await this.dialog.waitFor({ state: "visible" });
  }

  // ========== RECIPIENT STEP METHODS ==========

  @step("Type address in search input: $0")
  async typeAddress(address: string) {
    await this.recipientInput.clear();
    await this.recipientInput.fill(address);
  }

  @step("Select address from list (index: $0)")
  async clickOnSendToButton() {
    await this.visibleSendToButton.scrollIntoViewIfNeeded();
    await this.visibleSendToButton.click();
  }

  @step("Remove recent address tile (index: $0)")
  async removeRecentAddressTile(index: number = 0) {
    const moreActions = this.recentTileMoreActionsButtons.nth(index);
    await moreActions.click();

    await this.removeRecentMenuItem.click();
    await this.removeRecentMenuItem.waitFor({ state: "hidden" });
  }

  @step("Wait for address validation")
  async waitForRecipientValidation() {
    const waiters = [
      this.sendToButton.waitFor({ state: "visible" }),
      this.addressNotFoundText.waitFor({ state: "visible" }),
      this.validationStatusMessage.waitFor({ state: "visible" }),
      this.sanctionedBanner.waitFor({ state: "visible" }),
      this.recipientErrorBanner.waitFor({ state: "visible" }),
      this.senderErrorBanner.waitFor({ state: "visible" }),
      this.skipMemoProposal.waitFor({ state: "visible" }),
    ];
    try {
      await Promise.any(waiters);
    } catch {
      throw new Error(
        "Recipient validation did not complete: none of the expected states (Send to button, address not found, validation status, sanctioned/recipient/sender error banners, skip memo proposal) became visible.",
      );
    }
  }

  @step("Verify sanctioned banner visible")
  async expectSanctionedBanner() {
    await expect(this.sanctionedBanner).toBeVisible();
  }

  @step("Verify recipient error banner visible")
  async expectRecipientError() {
    await expect(this.recipientErrorBanner).toBeVisible();
  }

  @step("Verify sender error banner visible")
  async expectSenderError() {
    await expect(this.senderErrorBanner).toBeVisible();
  }

  @step("Verify address matched section visible")
  async expectAddressMatched() {
    await expect(this.addressMatchedTitle).toBeVisible();
  }

  @step("Click edit recipient from Amount header")
  async editRecipientFromAmountStep() {
    await this.editRecipientButton.click();
    await this.recipientInput.waitFor({ state: "visible" });
  }

  @step("Verify validation message contains: $0")
  async expectValidationMessage(text: RegExp | string) {
    const hasValidationMessage = await this.validationStatusMessage.isVisible().catch(() => false);
    if (hasValidationMessage) {
      await expect(this.validationStatusMessage).toContainText(text);
      return;
    }

    const hasAddressNotFound = await this.addressNotFoundText.isVisible().catch(() => false);
    if (hasAddressNotFound) {
      await expect(this.addressNotFoundText).toBeVisible();
      return;
    }

    const hasRecipientBanner = await this.recipientErrorBanner.isVisible().catch(() => false);
    if (hasRecipientBanner) {
      await expect(this.recipientErrorBanner).toBeVisible();
      return;
    }

    throw new Error("No validation message or error banner appeared");
  }

  @step("Skip memo")
  async skipMemo(confirm: boolean = true) {
    await this.skipMemoLink.click();
    if (confirm) {
      await this.confirmSkipMemo();
    }
  }

  @step("Confirm skip memo")
  async confirmSkipMemo() {
    await this.skipMemoConfirmButton.click();
  }

  @step("Check never ask again memo")
  async checkNeverAskAgainSkipMemo() {
    await this.neverAskAgainSkipMemoButton.click();
  }

  @step("Type memo")
  async typeMemo(memo: string) {
    await this.memoInput.fill(memo);
  }

  @step("Select memo type $0")
  async selectMemoType(type: StellarMemoType) {
    switch (type) {
      case "NO_MEMO":
        await this.memoOptionNoMemo.click();
        break;
      case "MEMO_TEXT":
        await this.memoOptionText.click();
        break;
      case "MEMO_ID":
        await this.memoOptionId.click();
        break;
      case "MEMO_HASH":
        await this.memoOptionHash.click();
        break;
      default:
        await this.memoOptionReturn.click();
        break;
    }
  }

  // ========== AMOUNT STEP METHODS ==========

  @step("Switch to crypto input mode")
  async switchToCryptoMode() {
    const toggleButton = this.toggleInputModeButton;
    const isVisible = await toggleButton.isVisible().catch(() => false);
    if (isVisible) {
      await toggleButton.click();
    }
  }

  @step("Wait for bridge to be ready (not loading)")
  async waitForBridgeReady(timeout: number = 30000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const isLoading = await this.reviewButton
        .evaluate(el => el.dataset.loading ?? null)
        .catch(() => null);
      const isDisabled = await this.reviewButton.isDisabled().catch(() => true);

      if (isLoading !== "true" && !isDisabled) {
        return;
      }

      const isEnabled = await this.reviewButton.isEnabled().catch(() => false);
      if (isEnabled) {
        return;
      }

      await this.page.waitForTimeout(250);
    }
  }

  @step("Wait for review button to be enabled")
  async waitForReviewButtonEnabled(timeout: number = 30000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const isEnabled = await this.reviewButton.isEnabled().catch(() => false);
      if (isEnabled) {
        return true;
      }
      await this.page.waitForTimeout(250);
    }
    return false;
  }

  @step("Fill amount: $0")
  async fillAmount(amount: string) {
    await this.amountInput.clear();
    await this.amountInput.fill(amount);
  }

  @step("Fill crypto amount: $0 (switches to crypto mode first)")
  async fillCryptoAmount(amount: string) {
    await this.switchToCryptoMode();
    await this.amountInput.clear();
    await this.amountInput.fill(amount);
  }

  @step("Click quick action: $0")
  async clickQuickAction(action: "25%" | "50%" | "75%" | "Max") {
    let button;
    switch (action) {
      case "25%":
        button = this.quickAction25;
        break;
      case "50%":
        button = this.quickAction50;
        break;
      case "75%":
        button = this.quickAction75;
        break;
      case "Max":
        button = this.quickActionMax;
        break;
    }
    await button.click();
  }

  @step("Click review to proceed to signature")
  async clickReview() {
    const isEnabled = await this.waitForReviewButtonEnabled(60000);
    if (!isEnabled) {
      const isDisabled = await this.reviewButton.isDisabled().catch(() => null);
      const isLoading = await this.reviewButton
        .evaluate(el => el.dataset.loading ?? null)
        .catch(() => null);
      const amountError = await this.amountErrorMessage.textContent().catch(() => null);
      throw new Error(
        `Review button did not become enabled within timeout. ` +
          `disabled=${isDisabled}, loading=${isLoading}, amountError=${amountError}`,
      );
    }
    await this.reviewButton.click();
    await Promise.any([
      this.deviceActionLoader.waitFor({ state: "visible" }),
      this.signaturePrompt.waitFor({ state: "visible" }),
    ]);
  }

  @step("Verify review button is disabled")
  async expectReviewDisabled() {
    await expect(this.reviewButton).toBeDisabled();
  }

  @step("Verify review button is enabled")
  async expectReviewEnabled(timeout: number = 30000) {
    const isEnabled = await this.waitForReviewButtonEnabled(timeout);
    if (!isEnabled) {
      await expect(this.reviewButton).toBeEnabled();
    }
  }

  @step("Verify amount error message visible")
  async expectAmountError() {
    await expect(this.amountErrorMessage).toBeVisible();
  }

  @step("Verify Get Funds button visible")
  async expectGetFundsButton() {
    await expect(this.getFundsButton).toBeVisible();
  }

  @step("Click Get Funds button")
  async clickGetFunds() {
    await this.getFundsButton.click();
  }

  @step("Open fees menu")
  async openFeesMenu() {
    await this.feesMenuTrigger.click();
  }

  @step("Select fee preset: $0")
  async selectFeePreset(preset: Fee) {
    await this.openFeesMenu();

    const item = this.page.getByTestId(`send-fees-preset-${preset.toLowerCase()}`);
    await item.click();
    await item.waitFor({ state: "hidden" });
  }

  // ========== SIGNATURE STEP METHODS ==========

  @step("Wait for signature screen and device action loader")
  async waitForSignature() {
    await Promise.any([
      this.deviceActionLoader.waitFor({ state: "visible" }),
      this.signaturePrompt.waitFor({ state: "visible" }),
    ]);
  }

  // ========== CONFIRMATION STEP METHODS ==========

  @step("Wait for confirmation screen")
  async waitForConfirmation() {
    await this.confirmationStatusContent.waitFor({ state: "visible" });
  }

  @step("Wait for signature or confirmation step")
  async waitForSignatureOrConfirmation() {
    await Promise.any([
      this.deviceActionLoader.waitFor({ state: "visible" }),
      this.signaturePrompt.waitFor({ state: "visible" }),
      this.confirmationStatusContent.waitFor({ state: "visible" }),
    ]);
  }

  @step("Verify success confirmation")
  async expectSuccess() {
    await expect(this.dialog.getByTestId("send-confirmation-success-title")).toBeVisible();
  }

  @step("Verify error confirmation")
  async expectError() {
    await expect(this.dialog.getByTestId("send-confirmation-error-title")).toBeVisible();
  }

  // ========== UTILITY METHODS ==========

  @step("Verify dialog is visible")
  async expectDialogVisible() {
    await expect(this.dialog).toBeVisible();
  }

  @step("Verify header title contains: $0")
  async expectHeaderTitle(text: string) {
    await expect(this.headerTitle).toContainText(text);
  }

  async getAmountValue(): Promise<string> {
    return (await this.amountInput.inputValue()) || "";
  }

  async getAddressValue(): Promise<string> {
    return (await this.recipientInput.inputValue()) || "";
  }

  @step("Going to the amount step")
  async reachAmountStep(address: string, hasMemo: boolean = false) {
    await this.typeAddress(address);
    await this.waitForRecipientValidation();
    if (hasMemo) {
      await this.skipMemo();
    } else {
      await this.clickOnSendToButton();
    }
    await expect(this.amountInput).toBeVisible();
  }

  @step("Going to the signature step")
  async reachSignatureStep(address: string) {
    await this.typeAddress(address);
    await this.waitForRecipientValidation();
    await this.clickOnSendToButton();
    await expect(this.amountInput).toBeVisible();
    await this.fillCryptoAmount("0.001");
    await this.clickReview();
    await this.waitForSignature();
  }
}
