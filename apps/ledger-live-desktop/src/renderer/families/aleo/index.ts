import AccountBalanceSummaryFooter from "./AccountBalanceSummaryFooter";
import ModularDrawerAddAccountFlowManager from "./ModularDrawerAddAccountFlowManager";
import accountHeaderManageActions from "./AccountHeaderManageActions";
import SendStepRecipient from "./SendStepRecipient";
import SendStepAmount from "./SendStepAmount";
import SendStepAmountFooter from "./SendStepAmountFooter";
import operationDetails from "./operationDetails";
import type { AleoFamily } from "./types";

const family: AleoFamily = {
  AccountBalanceSummaryFooter,
  ModularDrawerAddAccountFlowManager,
  SendStepRecipient,
  SendStepAmount,
  SendStepAmountFooter,
  accountHeaderManageActions,
  operationDetails,
};

export default family;
