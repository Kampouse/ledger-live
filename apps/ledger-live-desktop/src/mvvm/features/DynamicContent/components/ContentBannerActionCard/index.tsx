import React, { useCallback } from "react";
import {
  ContentBanner,
  ContentBannerContent,
  ContentBannerDescription,
  ContentBannerTitle,
  Spot,
} from "@ledgerhq/lumen-ui-react";
import { Settings } from "@ledgerhq/lumen-ui-react/symbols";

export type ContentBannerActionCardProps = {
  title: string;
  description?: string;
  onClose: () => void;
  onClick: () => void;
};

export const ContentBannerActionCard = ({
  title,
  description,
  onClose,
  onClick,
}: ContentBannerActionCardProps) => {
  const handleClose = useCallback(
    (e?: React.MouseEvent) => {
      e?.preventDefault();
      e?.stopPropagation();
      onClose();
    },
    [onClose],
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={e => e.key === "Enter" && onClick()}
    >
      <ContentBanner onClose={handleClose} closeAriaLabel="Close content banner">
        <Spot appearance="icon" icon={Settings} size={48} />
        <ContentBannerContent>
          <ContentBannerTitle>{title ?? ""}</ContentBannerTitle>
          {description ? <ContentBannerDescription>{description}</ContentBannerDescription> : null}
        </ContentBannerContent>
      </ContentBanner>
    </div>
  );
};
