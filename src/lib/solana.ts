import { Connection, PublicKey } from "@solana/web3.js";
import { SolanaSecurityData } from "./types";

const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export function isValidSolanaAddress(address: string): boolean {
  try {
    const pk = new PublicKey(address.trim());
    return PublicKey.isOnCurve(pk.toBytes()) || address.trim().length >= 32;
  } catch {
    return false;
  }
}

export function getSolanaConnection(): Connection {
  const rpcUrl =
    process.env.SOLANA_RPC_URL?.trim() ||
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
    "https://api.mainnet-beta.solana.com";
  return new Connection(rpcUrl, "confirmed");
}

export async function fetchSolanaOnchainSecurity(address: string): Promise<SolanaSecurityData> {
  let mintPubkey: PublicKey;
  try {
    mintPubkey = new PublicKey(address.trim());
  } catch {
    return {
      isValidMint: false,
      mintAuthority: null,
      freezeAuthority: null,
      isMintRevoked: false,
      isFreezeRevoked: false,
      isToken2022: false,
      decimals: null,
      top10HolderPct: null,
      top1HolderPct: null,
      rpcVerified: false,
    };
  }

  const connection = getSolanaConnection();

  try {
    const [accountInfo, largestAccountsRes, supplyRes] = await Promise.allSettled([
      connection.getParsedAccountInfo(mintPubkey),
      connection.getTokenLargestAccounts(mintPubkey),
      connection.getTokenSupply(mintPubkey),
    ]);

    let mintAuthority: string | null = null;
    let freezeAuthority: string | null = null;
    let decimals: number | null = null;
    let isToken2022 = false;
    let isValidMint = false;

    if (accountInfo.status === "fulfilled" && accountInfo.value.value) {
      const val = accountInfo.value.value;
      const ownerStr = val.owner.toBase58();
      isToken2022 = ownerStr === TOKEN_2022_PROGRAM_ID;

      const parsed = (val.data as { parsed?: { type?: string; info?: Record<string, unknown> } })
        ?.parsed;
      if (parsed?.type === "mint" && parsed.info) {
        isValidMint = true;
        mintAuthority = (parsed.info.mintAuthority as string | null) ?? null;
        freezeAuthority = (parsed.info.freezeAuthority as string | null) ?? null;
        decimals = typeof parsed.info.decimals === "number" ? parsed.info.decimals : null;
      }
    }

    let top10HolderPct: number | null = null;
    let top1HolderPct: number | null = null;

    if (
      largestAccountsRes.status === "fulfilled" &&
      supplyRes.status === "fulfilled" &&
      supplyRes.value.value.uiAmount &&
      supplyRes.value.value.uiAmount > 0
    ) {
      const totalSupply = supplyRes.value.value.uiAmount;
      const accounts = largestAccountsRes.value.value;
      if (accounts.length > 0) {
        const top1 = accounts[0]?.uiAmount ?? 0;
        const top10Sum = accounts.slice(0, 10).reduce((acc, item) => acc + (item.uiAmount ?? 0), 0);
        top1HolderPct = Math.min(100, (top1 / totalSupply) * 100);
        top10HolderPct = Math.min(100, (top10Sum / totalSupply) * 100);
      }
    }

    return {
      isValidMint,
      mintAuthority,
      freezeAuthority,
      isMintRevoked: isValidMint ? mintAuthority === null : false,
      isFreezeRevoked: isValidMint ? freezeAuthority === null : false,
      isToken2022,
      decimals,
      top10HolderPct,
      top1HolderPct,
      rpcVerified: isValidMint,
    };
  } catch {
    return {
      isValidMint: false,
      mintAuthority: null,
      freezeAuthority: null,
      isMintRevoked: false,
      isFreezeRevoked: false,
      isToken2022: false,
      decimals: null,
      top10HolderPct: null,
      top1HolderPct: null,
      rpcVerified: false,
    };
  }
}
