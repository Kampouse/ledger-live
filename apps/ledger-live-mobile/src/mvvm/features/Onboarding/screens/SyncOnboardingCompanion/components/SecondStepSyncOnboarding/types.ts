import { Device } from "@ledgerhq/types-devices";
import { SeedOriginType } from "@ledgerhq/types-live";
import { CompanionStep } from "~/screens/SyncOnboarding/TwoStepStepper/types";

export type SecondStepSyncOnboardingProps = {
  device: Device;
  companionStep: CompanionStep;
  handleDone: (done: boolean) => void;
  analyticsSeedConfiguration: React.RefObject<SeedOriginType | undefined>;
};

export type UseSecondStepSyncOnboardingViewModelProps = Pick<
  SecondStepSyncOnboardingProps,
  "companionStep" | "handleDone" | "analyticsSeedConfiguration"
>;
