
"use client";

import { useState } from "react";
import { Web3 } from "web3";

declare global {
  interface Window {
    ethereum?: {
      request: (args: {
        method: string;
        params?: any;
      }) => Promise<any>;
      on?: (event: string, callback: (...args: any[]) => void) => void;
    };
  }
}

const CONTRACT_ADDRESS =
  "0x6f1f858686F677e2009cdC24Cb3B18d505146A5B";

const SEPOLIA_CHAIN_ID = 11155111;

const ABI = [
  {
    inputs: [],
    name: "name",
    outputs: [{ type: "string" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "symbol",
    outputs: [{ type: "string" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "decimals",
    outputs: [{ type: "uint8" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ name: "account", type: "address" }],
    name: "balanceOf",
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    name: "transfer",
    outputs: [{ type: "bool" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "owner",
    outputs: [{ type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { name: "_account", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    name: "mint",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
];

function toTokenUnits(value: string, decimals: number): bigint {
  if (!/^\d+(\.\d+)?$/.test(value)) {
    throw new Error("Введите корректное количество токенов.");
  }

  const [whole, fraction = ""] = value.split(".");

  if (fraction.length > decimals) {
    throw new Error(
      `Допустимо не более ${decimals} знаков после запятой.`
    );
  }

  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

function fromTokenUnits(value: bigint, decimals: number): string {
  const digits = value.toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, -decimals) || "0";
  const fraction = digits.slice(-decimals).replace(/0+$/, "");

  return fraction ? `${whole}.${fraction}` : whole;
}

export default function Home() {
  const [account, setAccount] = useState("");
  const [balance, setBalance] = useState("—");
  const [decimals, setDecimals] = useState(18);
  const [symbol, setSymbol] = useState("KWN");
  const [isOwner, setIsOwner] = useState(false);
  const [status, setStatus] = useState("Подключите MetaMask");
  const [loading, setLoading] = useState(false);

  const [recipient, setRecipient] = useState("");
  const [transferAmount, setTransferAmount] = useState("");

  const [mintRecipient, setMintRecipient] = useState("");
  const [mintAmount, setMintAmount] = useState("");

  async function connectWallet() {
    try {
      if (!window.ethereum) {
        throw new Error("MetaMask не обнаружен.");
      }

      const web3 = new Web3(window.ethereum as any);
      const accounts = await web3.eth.requestAccounts();

      if (!accounts.length) {
        throw new Error("Кошелёк не подключён.");
      }

      const currentAccount = accounts[0];
      const chainId = Number(await web3.eth.getChainId());

      if (chainId !== SEPOLIA_CHAIN_ID) {
        throw new Error("Переключите MetaMask на сеть Sepolia.");
      }

      const contract = new web3.eth.Contract(
        ABI as any,
        CONTRACT_ADDRESS
      );

      const tokenDecimals = Number(
        await contract.methods.decimals().call()
      );

      const tokenSymbol =
        (await contract.methods.symbol().call()) as string;

      const tokenBalance = await contract.methods
        .balanceOf(currentAccount)
        .call();

      const ownerAddress =
        (await contract.methods.owner().call()) as string;

      setAccount(currentAccount);
      setDecimals(tokenDecimals);
      setSymbol(tokenSymbol);

      setBalance(
        fromTokenUnits(
          BigInt(String(tokenBalance)),
          tokenDecimals
        )
      );

      setIsOwner(
        ownerAddress.toLowerCase() === currentAccount.toLowerCase()
      );

      setStatus("Кошелёк подключён к Sepolia.");
    } catch (error: any) {
      setStatus(error.message || "Ошибка подключения.");
    }
  }

  async function sendTransaction(
    method: "transfer" | "mint",
    to: string,
    amount: string
  ) {
    try {
      if (!window.ethereum || !account) {
        throw new Error("Сначала подключите MetaMask.");
      }

      if (!Web3.utils.isAddress(to)) {
        throw new Error("Введите корректный адрес получателя.");
      }

      const units = toTokenUnits(amount, decimals);

      if (units <= BigInt(0)) {
        throw new Error(
          "Количество токенов должно быть больше нуля."
        );
      }

      setLoading(true);
      setStatus("Ожидание подтверждения в MetaMask...");

      const web3 = new Web3(window.ethereum as any);

      const contract = new web3.eth.Contract(
        ABI as any,
        CONTRACT_ADDRESS
      );

      let transaction;

      if (method === "transfer") {
        transaction = contract.methods.transfer(
          to,
          units.toString()
        );
      } else {
        const ownerAddress =
          (await contract.methods.owner().call()) as string;

        if (ownerAddress.toLowerCase() !== account.toLowerCase()) {
          throw new Error(
            "Только владелец может создавать токены."
          );
        }

        transaction = contract.methods.mint(
          to,
          units.toString()
        );
      }

      setStatus("Транзакция отправлена. Ожидаем подтверждения...");

      const receipt = await transaction.send({ from: account });

      const newBalance = await contract.methods
        .balanceOf(account)
        .call();

      setBalance(
        fromTokenUnits(
          BigInt(String(newBalance)),
          decimals
        )
      );

      setStatus(
        `Операция выполнена! Хэш транзакции: ${receipt.transactionHash}`
      );

      setRecipient("");
      setTransferAmount("");
      setMintRecipient("");
      setMintAmount("");
    } catch (error: any) {
      setStatus(error.message || "Транзакция не выполнена.");
    } finally {
      setLoading(false);
    }
  }

  async function addTokenToWallet() {
    try {
      if (!window.ethereum || !account) {
        throw new Error("Сначала подключите MetaMask.");
      }

      const web3 = new Web3(window.ethereum as any);

      const contract = new web3.eth.Contract(
        ABI as any,
        CONTRACT_ADDRESS
      );

      const tokenName =
        (await contract.methods.name().call()) as string;

      const tokenSymbol =
        (await contract.methods.symbol().call()) as string;

      const tokenDecimals = Number(
        await contract.methods.decimals().call()
      );

      const wasAdded = await window.ethereum.request({
        method: "wallet_watchAsset",
        params: {
          type: "ERC20",
          options: {
            address: CONTRACT_ADDRESS,
            symbol: tokenSymbol,
            decimals: tokenDecimals,
          },
        },
      });

      if (wasAdded) {
        setStatus(`${tokenName} успешно добавлен в MetaMask.`);
      } else {
        setStatus("Добавление токена отменено в MetaMask.");
      }
    } catch (error: any) {
      console.error("Ошибка добавления токена:", error);
      setStatus(error.message || "Не удалось добавить токен.");
    }
  }

  return (
    <main className="min-h-screen bg-[#09090b] text-white px-5 py-10">
      <div className="max-w-5xl mx-auto">

        <header className="text-center mb-10">
          <h1 className="text-4xl font-bold mb-4">
            KWNcoin
          </h1>

          <button
            onClick={connectWallet}
            className="bg-blue-600 hover:bg-blue-700 px-6 py-3 rounded-lg font-semibold"
          >
            {account ? "Кошелёк подключён" : "Connect MetaMask"}
          </button>

          {account && (
            <p className="text-gray-400 text-sm mt-3 break-all">
              {account}
            </p>
          )}
        </header>

        <section className="bg-[#18181b] border border-zinc-800 rounded-xl p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">
            Мой кошелёк
          </h2>

          <p className="text-gray-400 text-sm">
            Баланс токенов
          </p>

          <p className="text-3xl font-bold text-green-400 mt-2">
            {balance} {symbol}
          </p>
        </section>

        <div className="grid md:grid-cols-2 gap-6">

          <section className="bg-[#18181b] border border-zinc-800 rounded-xl p-6">
            <h2 className="text-xl font-semibold mb-5">
              Отправить токены
            </h2>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                sendTransaction(
                  "transfer",
                  recipient,
                  transferAmount
                );
              }}
              className="space-y-4"
            >
              <input
                value={recipient}
                onChange={(event) =>
                  setRecipient(event.target.value)
                }
                placeholder="Адрес получателя"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-3"
                required
              />

              <input
                type="number"
                min="0"
                step="any"
                value={transferAmount}
                onChange={(event) =>
                  setTransferAmount(event.target.value)
                }
                placeholder="Количество KWN"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-3"
                required
              />

              <button
                disabled={!account || loading}
                className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-40 p-3 rounded-lg font-semibold"
              >
                Отправить
              </button>
            </form>
          </section>

          {isOwner && (
            <section className="bg-[#18181b] border border-zinc-800 rounded-xl p-6">
              <h2 className="text-xl font-semibold mb-5">
                Чеканка токенов
              </h2>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  sendTransaction(
                    "mint",
                    mintRecipient,
                    mintAmount
                  );
                }}
                className="space-y-4"
              >
                <input
                  value={mintRecipient}
                  onChange={(event) =>
                    setMintRecipient(event.target.value)
                  }
                  placeholder="Адрес получателя"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-3"
                  required
                />

                <input
                  type="number"
                  min="0"
                  step="any"
                  value={mintAmount}
                  onChange={(event) =>
                    setMintAmount(event.target.value)
                  }
                  placeholder="Количество KWN"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-3"
                  required
                />

                <button
                  disabled={loading}
                  className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-40 p-3 rounded-lg font-semibold"
                >
                  Создать токены
                </button>
              </form>
            </section>
          )}

        </div>

        <section className="bg-[#18181b] border border-zinc-800 rounded-xl p-6 mt-6 text-center">
          <h2 className="text-xl font-semibold mb-4">
            MetaMask
          </h2>

          <button
            onClick={addTokenToWallet}
            disabled={!account || loading}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 px-6 py-3 rounded-lg font-semibold"
          >
            Добавить KWN в кошелёк
          </button>
        </section>

        <section className="mt-6 bg-[#18181b] border border-zinc-800 rounded-xl p-5">
          <h2 className="font-semibold mb-2">
            Статус
          </h2>

          <p className="text-gray-300 text-sm break-all">
            {status}
          </p>
        </section>

        <footer className="text-center text-gray-500 text-xs mt-8 break-all">
          Контракт: {CONTRACT_ADDRESS}
          <br />
          Sepolia Testnet
        </footer>

      </div>
    </main>
  );
}
