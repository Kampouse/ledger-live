import React from "react";
import BigNumber from "bignumber.js";
import styled from "styled-components";
import { rgba } from "@ledgerhq/react-ui/styles/helpers";
import { formatCurrencyUnit } from "@ledgerhq/live-common/currencies/index";
import type {
  AleoAccount,
  AleoUnspentRecord,
  TransactionPrivate,
} from "@ledgerhq/live-common/families/aleo/types";
import { useSelector } from "LLD/hooks/redux";
import type { StepProps } from "~/renderer/modals/Send/types";
import { useAccountUnit } from "~/renderer/hooks/useAccountUnit";
import { localeSelector } from "~/renderer/reducers/settings";

interface Props extends Omit<StepProps, "account" | "transaction"> {
  account: AleoAccount;
  transaction: TransactionPrivate;
}

interface ButtonState {
  $checked?: boolean;
  disabled?: boolean;
}

const StyledButton = styled.button<ButtonState>`
  flex: 1;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  text-align: left;
  background-color: ${p => (p.$checked ? rgba(p.theme.colors.primary.c20, 0.7) : "transparent")};
  border: 1px solid ${p => (p.$checked ? p.theme.colors.primary.c50 : p.theme.colors.neutral.c40)};
  border-radius: ${p => `${p.theme.radii[2]}px`};
  pointer-events: ${p => (p.disabled ? "none" : "auto")};
  padding: 15px;

  &:hover {
    border-color: ${p => {
      if (p.disabled) {
        return p.$checked ? p.theme.colors.primary.c50 : p.theme.colors.neutral.c40;
      }
      return p.theme.colors.primary.c50;
    }};
    background-color: ${p =>
      p.$checked ? p.theme.colors.primary.c20 : rgba(p.theme.colors.primary.c20, 0.35)};
  }

  &:focus {
    outline: none;
  }

  &:focus-visible {
    outline: 2px solid ${p => p.theme.colors.primary.c70};
    outline-offset: 2px;
  }
`;

export const StepRecordPicker = ({ account, transaction, updateTransaction }: Props) => {
  const locale = useSelector(localeSelector);
  const unit = useAccountUnit(account);

  // TODO: render max 15 records, sorted DESC by value
  const unspentRecords = account.aleoResources?.unspentPrivateRecords ?? [];
  const formatConfig = {
    alwaysShowSign: false,
    showCode: true,
    locale,
  };

  const selectRecord = (record: AleoUnspentRecord) => {
    updateTransaction(t => {
      if (t.family !== "aleo") return t;

      return {
        ...t,
        amountRecord: record.decryptedData,
      };
    });
  };

  return (
    <>
      <p className="mb-16">record picker</p>
      <div className="flex flex-col gap-8">
        {unspentRecords.map(record => (
          <StyledButton
            key={record.commitment}
            type="button"
            $checked={record.decryptedData === transaction.amountRecord}
            onClick={() => selectRecord(record)}
          >
            {formatCurrencyUnit(unit, new BigNumber(record.microcredits), formatConfig)}
          </StyledButton>
        ))}
      </div>
    </>
  );
};
