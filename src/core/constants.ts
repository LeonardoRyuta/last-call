export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const NATIVE_SOL = "11111111111111111111111111111111";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const PYUSD_MINT = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
export const USDS_MINT = "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA";

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

/** Dollar stablecoins are treated as cash: they are what losers get sold into, not positions to harvest. */
export const CASH_MINTS: ReadonlySet<string> = new Set([USDC_MINT, USDT_MINT, PYUSD_MINT, USDS_MINT]);

/**
 * SOL is the currency most swaps are priced in. Native SOL deposits are invisible to CoinGecko's
 * transfers endpoint, so its lots cannot be rebuilt from onchain history: SOL gets its own row
 * where the user types an average cost instead.
 */
export const QUOTE_MINTS: ReadonlySet<string> = new Set([SOL_MINT, NATIVE_SOL, ...CASH_MINTS]);

export const DAY = 86_400;

/** A holding period of more than one year is long term (IRC §1222). */
export const LONG_TERM_SECONDS = 365 * DAY;

/** Below this pool reserve, CoinGecko's price is not a price anyone can sell at. */
export const DEAD_RESERVE_USD = 500;

/** Below this value a position is dust: not worth a swap, but its account rent is worth reclaiming. */
export const DUST_USD = 0.5;

/** A Jupiter quote this far under CoinGecko's price means the market is too thin to sell into. */
export const MAX_PRICE_IMPACT = 0.15;

export const TAX_YEAR = 2026;
export const YEAR_START = Date.UTC(TAX_YEAR, 0, 1) / 1000;
export const YEAR_END = Date.UTC(TAX_YEAR + 1, 0, 1) / 1000; // exclusive
