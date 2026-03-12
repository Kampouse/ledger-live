import React from "react";
import { BottomSheetView, BottomSheetHeader, Text } from "@ledgerhq/lumen-ui-rnative";
import { useSelector, useDispatch } from "~/context/hooks";
import { makeSetEarnInfoBottomSheetAction } from "~/actions/earn";
import { earnInfoBottomSheetSelector } from "~/reducers/earn";
import QueuedDrawerBottomSheet from "LLM/components/QueuedDrawer/QueuedDrawerBottomSheet";

export function EarnInfoBottomSheet() {
  const dispatch = useDispatch();
  const { message, messageTitle } = useSelector(earnInfoBottomSheetSelector);

  const isRequestingToBeOpened = !!(message || messageTitle);

  const closeBottomSheet = () => dispatch(makeSetEarnInfoBottomSheetAction(undefined));

  return (
    <QueuedDrawerBottomSheet
      isRequestingToBeOpened={isRequestingToBeOpened}
      onClose={closeBottomSheet}
      enableDynamicSizing
    >
      <BottomSheetView>
        <BottomSheetHeader />
        <Text typography="heading3SemiBold" lx={{ color: "base", marginBottom: "s12" }}>
          {messageTitle}
        </Text>
        <Text typography="body1" lx={{ color: "base", marginBottom: "s24" }}>
          {message}
        </Text>
      </BottomSheetView>
    </QueuedDrawerBottomSheet>
  );
}
