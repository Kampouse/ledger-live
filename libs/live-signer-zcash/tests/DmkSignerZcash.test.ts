import { DeviceManagementKit } from "@ledgerhq/device-management-kit";
import { DmkSignerZcash } from "../src/DmkSignerZcash";

describe("DmkSignerZcash", () => {
  let signer: DmkSignerZcash;
  const path = "44'/133'/0'/0'/0'";
  const dmkMock = {
    executeDeviceAction: jest.fn(),
    sendApdu: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    signer = new DmkSignerZcash(dmkMock as unknown as DeviceManagementKit, "sessionId");
  });

  describe("getAddress", () => {
    it("should get the address without boolDisplay", async () => {
      const mockAddress = Buffer.from("mockAddress");
      dmkMock.sendApdu.mockResolvedValue({
        data: Array.from(Buffer.concat([Buffer.from([mockAddress.length]), mockAddress])),
        statusCode: [0x90, 0x00],
      });

      const result = await signer.getAddress(path);

      expect(dmkMock.sendApdu).toHaveBeenCalledWith({
        sessionId: "sessionId",
        apdu: expect.any(Buffer),
      });
      expect(result).toEqual(mockAddress);
    });

    it("should get the address with display", async () => {
      const mockAddress = Buffer.from("mockAddress");
      dmkMock.sendApdu.mockResolvedValue({
        data: Array.from(Buffer.concat([Buffer.from([mockAddress.length]), mockAddress])),
        statusCode: [0x90, 0x00],
      });

      const result = await signer.getAddress(path, true);

      expect(dmkMock.sendApdu).toHaveBeenCalledWith({
        sessionId: "sessionId",
        apdu: expect.any(Buffer),
      });
      expect(result).toEqual(mockAddress);
    });

    it.each([
      {
        caseName: "empty path",
        path: "",
        expectedMessage: "Derivation path must contain at least one element.",
      },
      {
        caseName: "non-numeric segment",
        path: "44'/133'/abc/0/0",
        expectedMessage:
          'Invalid derivation path segment "abc": expected a non-negative integer optionally suffixed with \'.',
      },
      {
        caseName: "out-of-range segment",
        path: "44'/133'/2147483648/0/0",
        expectedMessage:
          'Invalid derivation path segment "2147483648": value must be between 0 and 2147483647.',
      },
    ])("should throw and not call sendApdu for $caseName", async ({ path, expectedMessage }) => {
      await expect(signer.getAddress(path)).rejects.toThrow(expectedMessage);
      expect(dmkMock.sendApdu).not.toHaveBeenCalled();
    });
  });
});
