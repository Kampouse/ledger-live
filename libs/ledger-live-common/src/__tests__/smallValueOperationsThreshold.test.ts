import BigNumber from "bignumber.js";
import { getFiatCurrencyByTicker } from "../currencies";
import type { CounterValuesState } from "@ledgerhq/live-countervalues/types";
import {
  clampSmallValueThresholdUsd,
  convertThresholdFromCountervalueMinorUnitToUsd,
  convertThresholdFromUsdToCountervalueMinorUnit,
  convertThresholdMinorUnitToMajor,
  floorThresholdToCurrencyMinorUnit,
  formatThresholdMinorUnitForInput,
  SMALL_VALUE_OPERATIONS_THRESHOLD_REFERENCE_CURRENCY,
} from "../smallValueOperationsThreshold";

jest.mock("@ledgerhq/live-countervalues/logic", () => ({
  calculate: jest.fn(),
}));

import { calculate } from "@ledgerhq/live-countervalues/logic";

const mockCalculate = calculate as jest.MockedFunction<typeof calculate>;
const mockCountervaluesState = {} as CounterValuesState;
const USD = getFiatCurrencyByTicker("USD");
const EUR = getFiatCurrencyByTicker("EUR");
const JPY = getFiatCurrencyByTicker("JPY");

describe("smallValueOperationsThreshold", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("clampSmallValueThresholdUsd", () => {
    it("should keep a finite threshold within bounds", () => {
      expect(clampSmallValueThresholdUsd(0.42, 0)).toBe(0.42);
    });

    it("should floor negative thresholds to zero", () => {
      expect(clampSmallValueThresholdUsd(-1, 0.5)).toBe(0);
    });

    it("should cap thresholds above the USD max", () => {
      expect(clampSmallValueThresholdUsd(0.75, 0)).toBe(0.5);
    });

    it("should fall back when threshold is not finite", () => {
      expect(clampSmallValueThresholdUsd(Number.NaN, 0.25)).toBe(0.25);
    });
  });

  describe("floorThresholdToCurrencyMinorUnit", () => {
    it("should floor to the displayed currency magnitude", () => {
      expect(floorThresholdToCurrencyMinorUnit(0.509, USD)?.toString()).toBe("50");
    });

    it("should avoid fractional values for zero-magnitude currencies", () => {
      expect(floorThresholdToCurrencyMinorUnit(72.9, JPY)?.toString()).toBe("72");
    });

    it("should return null when threshold is not finite", () => {
      expect(floorThresholdToCurrencyMinorUnit(Number.POSITIVE_INFINITY, USD)).toBeNull();
    });
  });

  describe("minor unit formatting helpers", () => {
    it("should convert minor units back to major units", () => {
      expect(convertThresholdMinorUnitToMajor(new BigNumber(46), EUR).toString()).toBe("0.46");
    });

    it("should format the input value without forcing trailing zeros", () => {
      expect(formatThresholdMinorUnitForInput(new BigNumber(50), USD)).toBe("0.5");
    });
  });

  describe("convertThresholdFromUsdToCountervalueMinorUnit", () => {
    it("should convert the canonical USD threshold to countervalue minor units", () => {
      mockCalculate.mockReturnValue(72.8);

      const result = convertThresholdFromUsdToCountervalueMinorUnit({
        counterValueCurrency: JPY,
        countervaluesState: mockCountervaluesState,
        thresholdUsd: 0.5,
      });

      expect(result?.toString()).toBe("72");
      expect(mockCalculate).toHaveBeenCalledWith(mockCountervaluesState, {
        from: SMALL_VALUE_OPERATIONS_THRESHOLD_REFERENCE_CURRENCY,
        to: JPY,
        value: 50,
        disableRounding: true,
      });
    });

    it("should clamp the USD threshold before converting", () => {
      mockCalculate.mockReturnValue(46);

      convertThresholdFromUsdToCountervalueMinorUnit({
        counterValueCurrency: EUR,
        countervaluesState: mockCountervaluesState,
        thresholdUsd: 1,
      });

      expect(mockCalculate).toHaveBeenCalledWith(
        mockCountervaluesState,
        expect.objectContaining({
          value: 50,
        }),
      );
    });

    it("should return null when countervalue conversion is unavailable", () => {
      mockCalculate.mockReturnValue(undefined);

      const result = convertThresholdFromUsdToCountervalueMinorUnit({
        counterValueCurrency: EUR,
        countervaluesState: mockCountervaluesState,
        thresholdUsd: 0.5,
      });

      expect(result).toBeNull();
    });
  });

  describe("convertThresholdFromCountervalueMinorUnitToUsd", () => {
    it("should convert displayed countervalue minor units back to canonical USD", () => {
      mockCalculate.mockReturnValue(40.2);

      const result = convertThresholdFromCountervalueMinorUnitToUsd({
        counterValueCurrency: EUR,
        countervaluesState: mockCountervaluesState,
        thresholdMinorUnit: new BigNumber(37),
      });

      expect(result).toBe(0.402);
      expect(mockCalculate).toHaveBeenCalledWith(mockCountervaluesState, {
        from: USD,
        to: EUR,
        value: 37,
        disableRounding: true,
        reverse: true,
      });
    });

    it("should return null when the reverse conversion is unavailable", () => {
      mockCalculate.mockReturnValue(Number.POSITIVE_INFINITY);

      const result = convertThresholdFromCountervalueMinorUnitToUsd({
        counterValueCurrency: EUR,
        countervaluesState: mockCountervaluesState,
        thresholdMinorUnit: new BigNumber(37),
      });

      expect(result).toBeNull();
    });
  });
});
