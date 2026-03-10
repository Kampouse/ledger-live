import { Device } from "@ledgerhq/types-devices";
import { SeedOriginType } from "@ledgerhq/types-live";
import React from "react";
import { ScrollView } from "react-native";
import { SyncOnboardingScreenProps } from "~/screens/SyncOnboarding/SyncOnboardingScreenProps";

export enum SEED_STATE {
  NEW_SEED = "new_seed",
  RESTORE = "restore",
}

export type FirstStepSyncOnboardingProps = {
  analyticsSeedConfiguration: React.RefObject<SeedOriginType | undefined>;
  device: Device;
  handleFinishStep: (nextStep: SEED_STATE) => void;
  handlePollingError: (error: Error | null) => void;
  handleSeedGenerationDelay: () => void;
  isPollingOn: boolean;
  navigation: SyncOnboardingScreenProps["navigation"];
  notifyEarlySecurityCheckShouldReset: () => void;
  onLostDevice: () => void;
  parentRef: null | React.RefObject<ScrollView | null>;
  productName: string;
  setIsPollingOn: (isPolling: boolean) => void;
};

export type SeedPathStatus =
  | "backup_charon"
  | "choice_new_or_restore"
  | "choice_restore_direct_or_recover"
  | "new_seed"
  | "recover_seed"
  | "restore_charon"
  | "restore_seed";

export type UseFirstStepSyncOnboardingViewModelProps = FirstStepSyncOnboardingProps;
