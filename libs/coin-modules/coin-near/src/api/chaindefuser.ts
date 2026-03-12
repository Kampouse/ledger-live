/**
 * ChainDefuser API Integration for NEP-141 Token Prices
 *
 * Provides real-time token prices without requiring:
 * - On-chain oracle updates
 * - API keys
 * - Complex fallback logic
 *
 * API: https://1click.chaindefuser.com/v0/tokens
 */

import liveNetwork from "@ledgerhq/live-network";

/**
 * Token price data from ChainDefuser
 */
export type ChainDefuserToken = {
  assetId: string;        // e.g., "nep141:wrap.near"
  decimals: number;
  blockchain: string;
  symbol: string;
  price: number;          // USD price
  priceUpdatedAt: string; // ISO timestamp
  contractAddress: string;
};

/**
 * Get all NEP-141 token prices from ChainDefuser
 *
 * Returns a map of contract address -> price data
 */
export async function getChainDefuserPrices(): Promise<
  Map<string, { usd: number; lastUpdated: number; source: "chaindefuser" }>
> {
  try {
    const response = await liveNetwork<ChainDefuserToken[]>({
      url: "https://1click.chaindefuser.com/v0/tokens",
      method: "GET",
    });

    const prices = new Map<string, { usd: number; lastUpdated: number; source: "chaindefuser" }>();

    for (const token of response.data) {
      // Only include NEAR blockchain tokens (NEP-141)
      if (!token.contractAddress || token.blockchain !== "near") continue;

      // Skip zero prices
      if (!token.price || token.price === 0) continue;

      prices.set(token.contractAddress, {
        usd: token.price,
        lastUpdated: new Date(token.priceUpdatedAt).getTime(),
        source: "chaindefuser",
      });
    }

    console.log(`Fetched ${prices.size} NEP-141 token prices from ChainDefuser`);
    return prices;
  } catch (error) {
    console.error("Failed to fetch ChainDefuser prices:", error);
    return new Map();
  }
}

/**
 * Get price for a specific token
 */
export async function getTokenPrice(
  contractAddress: string
): Promise<{ usd: number; lastUpdated: number } | null> {
  const prices = await getChainDefuserPrices();
  return prices.get(contractAddress) || null;
}
