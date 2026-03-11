import type { ZcashSigner } from "@ledgerhq/zcash-shielded/signer";
import type { DeviceManagementKit } from "@ledgerhq/device-management-kit";
import { LockedDeviceError, UserRefusedOnDevice } from "@ledgerhq/errors";

type DAError = Error;

export class DmkSignerZcash implements ZcashSigner {
  private readonly dmk: DeviceManagementKit;
  private readonly sessionId: string;

  constructor(dmk: DeviceManagementKit, sessionId: string) {
    this.dmk = dmk;
    this.sessionId = sessionId;
  }

  private _mapError<E extends DAError>(error: E): Error {
    if (!("_tag" in error) || typeof error._tag !== "string") {
      return new Error("Unknown error");
    }

    if (!("errorCode" in error)) {
      return new Error(error._tag);
    }

    switch (error.errorCode) {
      case "5515":
        return new LockedDeviceError();
      case "6985":
        return new UserRefusedOnDevice();
      default:
        return new Error(error._tag);
    }
  }

  private _serializePath(derivationPath: string): Buffer {
    const segments = derivationPath.split("/").filter(segment => segment !== "");

    // Support optional leading "m" or "m'" (BIP32-style root designator)
    if (segments.length > 0 && (segments[0] === "m" || segments[0] === "m'")) {
      segments.shift();
    }

    const pathElements = segments.map(segment => {
      const isHardened = segment.endsWith("'");

      const numberPart = isHardened ? segment.slice(0, -1) : segment;
      if (!/^\d+$/.test(numberPart)) {
        throw new Error(
          `Invalid derivation path segment "${segment}": expected a non-negative integer optionally suffixed with '.`,
        );
      }

      const value = Number.parseInt(numberPart, 10);
      if (!Number.isFinite(value) || value < 0 || value >= 0x80000000) {
        throw new Error(
          `Invalid derivation path segment "${segment}": value must be between 0 and 2147483647.`,
        );
      }
      return isHardened ? (value + 0x80000000) >>> 0 : value >>> 0;
    });

    if (pathElements.length === 0) {
      throw new Error("Derivation path must contain at least one element.");
    }

    const buffer = Buffer.alloc(1 + pathElements.length * 4);
    buffer.writeUInt8(pathElements.length, 0);

    pathElements.forEach((element, index) => {
      buffer.writeUInt32BE(element, 1 + index * 4);
    });

    return buffer;
  }

  private async _sendApdu(apdu: Buffer): Promise<Buffer> {
    const response = await this.dmk
      .sendApdu({ sessionId: this.sessionId, apdu })
      .then(apduResponse => Buffer.from([...apduResponse.data, ...apduResponse.statusCode]))
      .catch(error => {
        throw this._mapError(error);
      });

    return response.subarray(0, -2);
  }

  async getAddress(path: string, display?: boolean): Promise<Buffer> {
    const CLA = 0xe0;
    const GET_PUBLIC_KEY = 0x40;
    const p1 = display ? 0x01 : 0x00;
    const p2 = 0x00;
    const pathBuffer = this._serializePath(path);
    const apdu = Buffer.concat([
      Buffer.from([CLA, GET_PUBLIC_KEY, p1, p2]),
      Buffer.from([pathBuffer.length]),
      pathBuffer,
    ]);

    const response = await this._sendApdu(apdu);

    if (response.length === 0) {
      throw new Error("Empty response when getting address");
    }

    const addressLength = response[0];
    if (response.length < 1 + addressLength) {
      throw new Error("Invalid response length for address");
    }

    // First byte is the address length; return exactly that many bytes
    return response.subarray(1, 1 + addressLength);
  }

  async getViewKey(_path: string): Promise<Buffer> {
    throw new Error("Not implemented yet");
  }

  async signTransaction(_path: string, _transaction: Buffer): Promise<Buffer> {
    throw new Error("Not implemented yet");
  }
}
