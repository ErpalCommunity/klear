"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { PrivyProvider, useConnectWallet, usePrivy } from "@privy-io/react-auth";
import {
  toSolanaWalletConnectors,
  useSignAndSendTransaction,
  useWallets,
} from "@privy-io/react-auth/solana";
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { LogOut, Wallet } from "lucide-react";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let output = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    output += BASE58_ALPHABET[0];
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    output += BASE58_ALPHABET[digits[i]];
  }
  return output;
}

interface KlearWalletContextValue {
  ready: boolean;
  connected: boolean;
  address: string | null;
  connection: Connection;
  isPrivyConfigured: boolean;
  connect: () => void;
  disconnect: () => void;
  signAndSendSwap: (rawTxBytes: Uint8Array) => Promise<string>;
}

const KlearWalletContext = createContext<KlearWalletContextValue | null>(null);

export function useKlearWallet(): KlearWalletContextValue {
  const ctx = useContext(KlearWalletContext);
  if (!ctx) {
    throw new Error("useKlearWallet must be used inside SolanaProvider");
  }
  return ctx;
}

function getRpcEndpoint(): string {
  return (
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com"
  );
}

/**
 * Active Privy Solana bridge when NEXT_PUBLIC_PRIVY_APP_ID is configured.
 */
function PrivySolanaBridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, logout } = usePrivy();
  const { connectWallet } = useConnectWallet();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();

  const connection = useMemo(() => new Connection(getRpcEndpoint(), "confirmed"), []);
  const activeWallet = wallets[0] ?? null;
  const address = activeWallet?.address ?? null;
  const connected = Boolean(address);

  const connect = useCallback(() => {
    connectWallet({
      walletChainType: "solana-only",
      walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack"],
    });
  }, [connectWallet]);

  const disconnect = useCallback(async () => {
    try {
      if (activeWallet && "disconnect" in activeWallet && typeof activeWallet.disconnect === "function") {
        await activeWallet.disconnect();
      }
    } catch {
      // ignore wallet disconnect errors
    }
    if (authenticated) {
      try {
        await logout();
      } catch {
        // ignore logout errors
      }
    }
  }, [activeWallet, authenticated, logout]);

  const signAndSendSwap = useCallback(
    async (rawTxBytes: Uint8Array): Promise<string> => {
      if (!activeWallet) {
        throw new Error("Connect a Solana wallet via Privy first.");
      }
      const res = await signAndSendTransaction({
        transaction: rawTxBytes,
        wallet: activeWallet,
        chain: "solana:mainnet",
      });
      return encodeBase58(res.signature);
    },
    [activeWallet, signAndSendTransaction]
  );

  const value = useMemo<KlearWalletContextValue>(
    () => ({
      ready,
      connected,
      address,
      connection,
      isPrivyConfigured: true,
      connect,
      disconnect,
      signAndSendSwap,
    }),
    [ready, connected, address, connection, connect, disconnect, signAndSendSwap]
  );

  return <KlearWalletContext.Provider value={value}>{children}</KlearWalletContext.Provider>;
}

/**
 * Fallback Solana provider when NEXT_PUBLIC_PRIVY_APP_ID is not yet set in .env.local.
 * Connects to injected Phantom/Solflare if available, or shows a clean setup prompt.
 */
interface InjectedSolanaProvider {
  isPhantom?: boolean;
  publicKey?: PublicKey;
  connect: () => Promise<{ publicKey: PublicKey }>;
  disconnect: () => Promise<void>;
  signAndSendTransaction: (
    tx: VersionedTransaction
  ) => Promise<{ signature: string }>;
}

function FallbackSolanaBridge({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const connection = useMemo(() => new Connection(getRpcEndpoint(), "confirmed"), []);

  const getInjected = (): InjectedSolanaProvider | null => {
    if (typeof window === "undefined") return null;
    const w = window as unknown as {
      phantom?: { solana?: InjectedSolanaProvider };
      solana?: InjectedSolanaProvider;
    };
    return w.phantom?.solana || w.solana || null;
  };

  const connect = useCallback(async () => {
    const provider = getInjected();
    if (!provider) {
      setNotice(
        "Add NEXT_PUBLIC_PRIVY_APP_ID in .env.local to enable Privy email, passkey & Solana wallet login."
      );
      setTimeout(() => setNotice(null), 5000);
      return;
    }
    try {
      const res = await provider.connect();
      setAddress(res.publicKey.toBase58());
      setNotice(null);
    } catch {
      // user rejected
    }
  }, []);

  const disconnect = useCallback(async () => {
    const provider = getInjected();
    if (provider) {
      try {
        await provider.disconnect();
      } catch {
        // ignore
      }
    }
    setAddress(null);
  }, []);

  const signAndSendSwap = useCallback(async (rawTxBytes: Uint8Array): Promise<string> => {
    const provider = getInjected();
    if (!provider) {
      throw new Error("No Solana wallet found. Configure NEXT_PUBLIC_PRIVY_APP_ID or install Phantom.");
    }
    const tx = VersionedTransaction.deserialize(rawTxBytes);
    const { signature } = await provider.signAndSendTransaction(tx);
    return signature;
  }, []);

  const value = useMemo<KlearWalletContextValue>(
    () => ({
      ready: true,
      connected: Boolean(address),
      address,
      connection,
      isPrivyConfigured: false,
      connect,
      disconnect,
      signAndSendSwap,
    }),
    [address, connection, connect, disconnect, signAndSendSwap]
  );

  return (
    <KlearWalletContext.Provider value={value}>
      {children}
      {notice && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-lg bg-[#1A1D21] px-3.5 py-2.5 text-xs font-medium text-[#E2E8F0] shadow-2xl">
          {notice}
        </div>
      )}
    </KlearWalletContext.Provider>
  );
}

export function ConnectWalletButton() {
  const { connected, address, connect, disconnect } = useKlearWallet();

  if (connected && address) {
    return (
      <button
        type="button"
        onClick={disconnect}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#121417] px-3 text-xs font-bold tabular-nums text-white transition hover:bg-[#1C2026]"
        title="Disconnect wallet"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span>
          {address.slice(0, 4)}...{address.slice(-4)}
        </span>
        <LogOut className="h-3.5 w-3.5 text-[#7B8698]" strokeWidth={2.5} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={connect}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold tracking-tight text-[#08090A] transition hover:bg-[#E2E8F0]"
    >
      <Wallet className="h-3.5 w-3.5" strokeWidth={2.5} />
      <span>Connect</span>
    </button>
  );
}

export function SolanaProvider({ children }: { children: React.ReactNode }) {
  const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim();
  const solanaConnectors = useMemo(
    () => toSolanaWalletConnectors({ shouldAutoConnect: true }),
    []
  );

  if (!privyAppId) {
    return <FallbackSolanaBridge>{children}</FallbackSolanaBridge>;
  }

  return (
    <PrivyProvider
      appId={privyAppId}
      config={{
        loginMethods: ["wallet"],
        appearance: {
          theme: "#121417",
          accentColor: "#10B981",
          logo: "/klear-mark.svg",
          walletChainType: "solana-only",
          walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack"],
          showWalletLoginFirst: true,
        },
        externalWallets: {
          solana: {
            connectors: solanaConnectors,
            chain: "solana:mainnet",
          },
        },
        embeddedWallets: {
          solana: {
            createOnLogin: "users-without-wallets",
          },
        },
      }}
    >
      <PrivySolanaBridge>{children}</PrivySolanaBridge>
    </PrivyProvider>
  );
}
