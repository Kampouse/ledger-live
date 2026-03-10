import { act, renderHook } from "tests/testSetup";
import { logCardDismissal, logContentCardClick } from "@braze/web-sdk";
import useActionCards from "../useActionCards";
import { track } from "~/renderer/analytics/segment";
import { ActionContentCard, LocationContentCard } from "~/types/dynamicContent";

jest.mock("@braze/web-sdk", () => ({
  getCachedContentCards: jest.fn(() => ({
    cards: [
      {
        id: "card-1",
        extras: {
          canvas_step: "Action Card EU",
          canvas_step_name: "Cash-to-Stablecoin-accounts-280126-bcl",
        },
      },
    ],
  })),
  logCardDismissal: jest.fn(),
  logContentCardClick: jest.fn(),
}));

jest.mock("~/renderer/analytics/segment", () => ({
  ...jest.requireActual("~/renderer/analytics/segment"),
  track: jest.fn(),
}));

jest.mock("~/renderer/linking", () => ({
  openURL: jest.fn(),
}));

describe("useActionCards", () => {
  const actionCard: ActionContentCard = {
    id: "card-1",
    title: "Card title",
    description: "Card description",
    link: "https://example.com",
    location: LocationContentCard.Action,
    created: null,
    mainCta: "Open",
    secondaryCta: "Dismiss",
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should send Braze extras on click tracking", () => {
    const { result } = renderHook(() => useActionCards(), {
      initialState: {
        dynamicContent: {
          actionCards: [actionCard],
        },
        settings: {
          shareAnalytics: true,
          sharePersonalizedRecommandations: true,
        },
      },
    });

    act(() => {
      result.current.onClick("card-1", "https://example.com", 0);
    });

    expect(track).toHaveBeenCalledWith("contentcard_clicked", {
      canvas_step: "Action Card EU",
      canvas_step_name: "Cash-to-Stablecoin-accounts-280126-bcl",
      contentcard: "Card title",
      link: "https://example.com",
      campaign: "card-1",
      page: "Portfolio",
      type: "action_card",
      location: "action",
      displayedPosition: 0,
    });
    expect(logContentCardClick).toHaveBeenCalledTimes(1);
  });

  it("should send Braze extras on dismiss tracking", () => {
    const { result } = renderHook(() => useActionCards(), {
      initialState: {
        dynamicContent: {
          actionCards: [actionCard],
        },
        settings: {
          shareAnalytics: true,
          sharePersonalizedRecommandations: true,
        },
      },
    });

    act(() => {
      result.current.onDismiss("card-1", 1);
    });

    expect(track).toHaveBeenCalledWith("contentcard_dismissed", {
      canvas_step: "Action Card EU",
      canvas_step_name: "Cash-to-Stablecoin-accounts-280126-bcl",
      contentcard: "Card title",
      campaign: "card-1",
      page: "Portfolio",
      type: "action_card",
      displayedPosition: 1,
      location: "action",
    });
    expect(logCardDismissal).toHaveBeenCalledTimes(1);
  });
});
