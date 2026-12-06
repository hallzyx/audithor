// HashPack (WalletConnect) payment for x402 from the browser.
// The wallet signs a TransferTransaction whose payer is the facilitator's feePayer (x402 `exact` scheme on Hedera);
// the signed bytes go back to the API in the PAYMENT-SIGNATURE header. Heavy libs load lazily, only when the user pays.

export interface Requirements {
  scheme: string;
  network: string;
  amount: string;
  asset: string;
  payTo: string;
  extra?: { feePayer?: string };
}

import { Buffer } from 'buffer/';
(globalThis as any).Buffer ??= Buffer;

let connectorPromise: Promise<any> | null = null;

async function getConnector(projectId: string, network: string) {
  if (!connectorPromise) {
    connectorPromise = (async () => {
      // Deep imports: the package root also pulls the wallet side (needs @reown/walletkit, which a dApp does not use).
      const [{ DAppConnector }, shared, { LedgerId }] = await Promise.all([
        import('@hashgraph/hedera-wallet-connect/dist/lib/dapp/index.js'),
        import('@hashgraph/hedera-wallet-connect/dist/lib/shared/index.js'),
        import('@hiero-ledger/sdk'),
      ]);
      const { HederaJsonRpcMethod, HederaSessionEvent, HederaChainId } = shared as any;
      const mainnet = network === 'mainnet';
      const connector = new DAppConnector(
        { name: 'Audithor', description: 'Trial of the Thing for AI agents on Hedera', url: location.origin, icons: [`${location.origin}/brand/logo/favicon.svg`] },
        mainnet ? LedgerId.MAINNET : LedgerId.TESTNET,
        projectId,
        [HederaJsonRpcMethod.SignTransaction],
        [HederaSessionEvent.ChainChanged, HederaSessionEvent.AccountsChanged],
        [mainnet ? HederaChainId.Mainnet : HederaChainId.Testnet],
      );
      await connector.init({ logger: 'error' });
      return connector;
    })().catch((e) => {
      connectorPromise = null;
      throw e;
    });
  }
  return connectorPromise;
}

/** Opens the wallet modal (HashPack extension / mobile / QR) and returns the first connected account (0.0.x). */
export async function connectHashPack(projectId: string, network: string): Promise<string> {
  const connector = await getConnector(projectId, network);
  if (!connector.signers?.length) await connector.openModal();
  const signer = connector.signers?.[0];
  if (!signer) throw new Error('No wallet account connected.');
  return signer.getAccountId().toString();
}

export async function disconnectHashPack() {
  if (!connectorPromise) return;
  const c = await connectorPromise;
  connectorPromise = null;
  try {
    await c.disconnectAll();
  } catch {
    /* noop */
  }
}

/** Builds the x402 transfer, has HashPack sign it and returns the base64 PAYMENT-SIGNATURE value. */
export async function signX402Payment(projectId: string, paymentRequired: any, req: Requirements, network: string): Promise<{ header: string; accountId: string }> {
  const connector = await getConnector(projectId, network);
  const signer = connector.signers?.[0];
  if (!signer) throw new Error('Connect your wallet first.');
  const { TransferTransaction, TransactionId, AccountId, Hbar, TokenId } = await import('@hiero-ledger/sdk');
  const feePayer = req.extra?.feePayer;
  if (!feePayer) throw new Error('The server did not provide a fee payer.');
  const payer = signer.getAccountId();
  const to = AccountId.fromString(req.payTo);
  const amount = BigInt(req.amount);
  const tx = new TransferTransaction();
  if (req.asset === '0.0.0') {
    tx.addHbarTransfer(payer, Hbar.fromTinybars((-amount).toString()));
    tx.addHbarTransfer(to, Hbar.fromTinybars(amount.toString()));
  } else {
    tx.addTokenTransfer(TokenId.fromString(req.asset), payer, -amount);
    tx.addTokenTransfer(TokenId.fromString(req.asset), to, amount);
  }
  tx.setTransactionId(TransactionId.generate(AccountId.fromString(feePayer)));
  tx.setNodeAccountIds([new AccountId(3)]);
  tx.freeze();
  const signed = await signer.signTransaction(tx);
  const bytes = signed.toBytes();
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const payload = { x402Version: 2, resource: paymentRequired.resource, accepted: req, payload: { transaction: btoa(bin) } };
  return { header: btoa(JSON.stringify(payload)), accountId: payer.toString() };
}
