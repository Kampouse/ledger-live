import React from "react";
import { Trans } from "react-i18next";
import Alert from "~/renderer/components/Alert";
import type {
  AleoAccount,
  Transaction,
  TransactionStatus,
} from "@ledgerhq/live-common/families/aleo/types";
import type { TokenAccount } from "@ledgerhq/types-live";
import { isPrivateBalanceTransaction } from "./shared/summary";
import Box from "~/renderer/components/Box/Box";
import ExternalLinkIcon from "~/renderer/icons/ExternalLink";

type Props = {
  account: AleoAccount | TokenAccount;
  parentAccount: AleoAccount | null | undefined;
  transaction: Transaction;
  status: TransactionStatus;
};

const StepSummaryPostTotalSpentAlert = ({ transaction }: Props) => {
  if (!isPrivateBalanceTransaction(transaction)) {
    return null;
  }

  return (
    <Box mt={15}>
      <Alert data-testid="aleo-proof-generation-warning" type="warning" small>
        <Box display="flex" alignItems="center">
          <Trans i18nKey="aleo.summary.proofGenerationWarning" />
          <ExternalLinkIcon size={18} />
        </Box>
      </Alert>
    </Box>
  );
};

export default StepSummaryPostTotalSpentAlert;
