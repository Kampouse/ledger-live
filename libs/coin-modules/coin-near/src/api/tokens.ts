import { TokenCurrency } from "@ledgerhq/types-cryptoassets";
import { BigNumber } from "bignumber.js";
import liveNetwork from "@ledgerhq/live-network";
import { getCoinConfig } from "../config";

/**
 * NEP-141 token metadata from NearBlocks
 */
export type NearTokenMetadata = {
  contract: string;
  name: string;
  symbol: string;
  decimals: number;
  icon?: string;
  price?: string;
};

/**
 * Token with balance (combines NearBlocks metadata + RPC balance)
 */
export type NearToken = NearTokenMetadata & {
  balance: string; // Raw balance from RPC
};

/**
 * Fetch token metadata from NearBlocks
 */
async function getTokenMetadata(contract: string): Promise<NearTokenMetadata | null> {
  const currencyConfig = getCoinConfig();

  try {
    const response = await liveNetwork<{ contracts: NearTokenMetadata[] }>({
      url: `${currencyConfig.infra.API_NEARBLOCKS_INDEXER}/v1/fts/${contract}`,
      method: "GET",
    });

    return response.data.contracts?.[0] || null;
  } catch (error) {
    console.error(`Failed to fetch metadata for ${contract}:`, error);
    return null;
  }
}

/**
 * Query token balance using NEAR RPC
 * This is the most reliable way to get balances
 */
async function getTokenBalance(contract: string, accountId: string): Promise<string> {
  const { connect, keyStores } = await import("near-api-js");

  const near = await connect({
    networkId: "mainnet",
    nodeUrl: getCoinConfig().infra.API_NEAR_PUBLIC_NODE,
    keyStore: new keyStores.InMemoryKeyStore(),
  });

  const account = await near.account(contract);

  try {
    const balance = await account.viewFunction({
      contractId: contract,
      methodName: "ft_balance_of",
      args: {
        account_id: accountId,
      },
    });

    return balance.toString();
  } catch (error) {
    console.error(`Failed to get balance for ${contract}:`, error);
    return "0";
  }
}

/**
 * Fetch all NEP-141 tokens for a NEAR account
 * Uses NearBlocks for discovery + RPC for balances
 */
export async function getAccountTokens(address: string): Promise<NearToken[]> {
  const currencyConfig = getCoinConfig();

  try {
    // Step 1: Get token list from NearBlocks
    const response = await liveNetwork<{
      tokens: {
        fts: string[]; // Array of contract addresses
        nfts: string[];
      };
    }>({
      url: `${currencyConfig.infra.API_NEARBLOCKS_INDEXER}/v1/account/${address}/tokens`,
      method: "GET",
    });

    const ftContracts = response.data.tokens?.fts || [];
    console.log(`Found ${ftContracts.length} NEP-141 tokens for ${address}`);

    // Step 2: Fetch metadata and balance for each token
    const tokens = await Promise.all(
      ftContracts.map(async (contract): Promise<NearToken | null> => {
        // Get metadata from NearBlocks
        const metadata = await getTokenMetadata(contract);
        if (!metadata) return null;

        // Get balance from RPC
        const balance = await getTokenBalance(contract, address);

        // Skip tokens with zero balance
        if (balance === "0") return null;

        return {
          ...metadata,
          balance,
        };
      })
    );

    return tokens.filter((token): token is NearToken => token !== null);
  } catch (error) {
    console.error("Failed to fetch NEAR tokens:", error);
    return [];
  }
}

/**
 * Convert NearToken to Ledger TokenCurrency format
 */
export function nearTokenToTokenCurrency(
  token: NearToken,
  parentCurrencyId: string
): TokenCurrency {
  return {
    type: "TokenCurrency",
    id: `${parentCurrencyId}/nep141/${token.contract}`,
    name: token.name,
    ticker: token.symbol,
    contractAddress: token.contract,
    parentCurrency: {
      id: parentCurrencyId,
      type: "CryptoCurrency",
    } as any, // We don't need full parent currency object here
    tokenType: "nep141",
    units: [
      {
        name: token.symbol,
        code: token.symbol,
        magnitude: token.decimals,
      },
    ],
  };
}

/**
 * Create a TokenAccount from a NearToken
 */
export function createTokenAccount(
  token: NearToken,
  accountId: string,
  parentCurrencyId: string
) {
  const tokenCurrency = nearTokenToTokenCurrency(token, parentCurrencyId);
  const balance = new BigNumber(token.balance);

  return {
    type: "TokenAccount" as const,
    id: `${accountId}+${token.contract}`,
    parentId: accountId,
    token: tokenCurrency,
    balance,
    spendableBalance: balance,
    creationDate: new Date(),
    operationsCount: 0,
    operations: [],
    pendingOperations: [],
    balanceHistory: {},
    balanceHistoryCache: {
      HOUR: { latestDate: null, balances: [] },
      DAY: { latestDate: null, balances: [] },
      WEEK: { latestDate: null, balances: [] },
    },
    swapHistory: [],
  };
}
