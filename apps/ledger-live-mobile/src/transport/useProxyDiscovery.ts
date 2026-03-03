import { useMemo } from "react";
import { useWsProxyDevicesDiscovery } from "@ledgerhq/live-dmk-ws-proxy-client";
import { useDeviceManagementKit } from "@ledgerhq/live-dmk-mobile";
import { useEffectiveProxyUrl } from "./useEffectiveProxyUrl";

export const useProxyDiscovery = () => {
  const dmk = useDeviceManagementKit();
  const { effectiveProxyUrl } = useEffectiveProxyUrl();

  const wsProxyState = useWsProxyDevicesDiscovery({
    dmk,
    url: effectiveProxyUrl,
  });

  const proxyDevices = useMemo(
    () =>
      wsProxyState.devices.map(proxyDevice => ({
        deviceName: proxyDevice.deviceName,
        modelId: proxyDevice.modelId,
        deviceId: proxyDevice.deviceId,
        wired: true,
        available: true,
      })),
    [wsProxyState.devices],
  );

  return {
    proxyDevices,
  };
};
