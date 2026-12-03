// P1 · Nombre rúnico ENS (Sepolia) por agente certificado, con viem.
// Subnombre <0-0-N>.<ENS_PARENT_NAME> cuyo dueño es la wallet de Audithor (no el auditado): así el auditado
// no puede editar su calificación (RF-13, versión sin ENSv2; ver docs/ENS.md).
// Registros de texto:
//   ENSIP-26: agent-context (JSON breve), agent-endpoint[web] (informe), agent-endpoint[mcp] (consulta MCP)
//   Calificación (claves propias, prefijo audithor.*): verdict, score, third-pct, report-hash, hcs-topic, hcs-seq, hedera-account
// SIN PROBAR CON LLAVES EN ESTE ENTORNO: requiere SEPOLIA_RPC_URL, ENS_PRIVATE_KEY (con ETH de Sepolia) y ENS_PARENT_NAME.
import { createPublicClient, createWalletClient, http, encodeFunctionData, getAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { namehash, labelhash, normalize } from 'viem/ens';

export const ENS_REGISTRY = '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e'; // misma dirección en mainnet y Sepolia
export const SEPOLIA_NAME_WRAPPER = '0x0635513f179D50A207757E05759CbD106d7dFcE8'; // supuesto documentado en docs/ENS.md

const registryAbi = [
  { name: 'owner', type: 'function', stateMutability: 'view', inputs: [{ name: 'node', type: 'bytes32' }], outputs: [{ type: 'address' }] },
  { name: 'resolver', type: 'function', stateMutability: 'view', inputs: [{ name: 'node', type: 'bytes32' }], outputs: [{ type: 'address' }] },
  { name: 'setSubnodeRecord', type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'node', type: 'bytes32' }, { name: 'label', type: 'bytes32' }, { name: 'owner', type: 'address' }, { name: 'resolver', type: 'address' }, { name: 'ttl', type: 'uint64' }], outputs: [] },
];
const wrapperAbi = [
  { name: 'setSubnodeRecord', type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'parentNode', type: 'bytes32' }, { name: 'label', type: 'string' }, { name: 'owner', type: 'address' }, { name: 'resolver', type: 'address' }, { name: 'ttl', type: 'uint64' }, { name: 'fuses', type: 'uint32' }, { name: 'expiry', type: 'uint64' }], outputs: [{ type: 'bytes32' }] },
];
const resolverAbi = [
  { name: 'setText', type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'node', type: 'bytes32' }, { name: 'key', type: 'string' }, { name: 'value', type: 'string' }], outputs: [] },
  { name: 'multicall', type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'data', type: 'bytes[]' }], outputs: [{ type: 'bytes[]' }] },
  { name: 'text', type: 'function', stateMutability: 'view', inputs: [{ name: 'node', type: 'bytes32' }, { name: 'key', type: 'string' }], outputs: [{ type: 'string' }] },
];

export const labelFor = (account) => account.replaceAll('.', '-');
export const accountFromLabel = (label) => (/^0-0-\d{1,12}$/.test(label) ? label.replaceAll('-', '.') : null);
export const ensNameFor = (account, parent) => `${labelFor(account)}.${parent}`;

/** Registros de texto que se escribirán (exportado para pruebas y para el modo --dry-run). */
export function ensRecords(report, { publicUrl, cert }) {
  const hash = report.integrity.hash;
  return {
    'agent-context': JSON.stringify({
      kind: 'audithor-certificate',
      account: report.subject.account,
      network: `hedera:${report.network}`,
      verdict: report.verdict.code,
      note: 'Calificación escrita por Audithor; el agente auditado no controla este nombre.',
    }),
    'agent-endpoint[web]': `${publicUrl}/informe/${hash}`,
    'agent-endpoint[mcp]': `${publicUrl}/mcp`,
    url: `${publicUrl}/informe/${hash}`,
    description: report.verdict.summary.slice(0, 280),
    'audithor.verdict': report.verdict.code,
    'audithor.score': String(report.verdict.score ?? ''),
    'audithor.third-pct': String(report.metrics.pct.third),
    'audithor.report-hash': hash,
    'audithor.hedera-account': report.subject.account,
    'audithor.hcs-topic': cert?.topicId || '',
    'audithor.hcs-seq': cert?.sequence ? String(cert.sequence) : '',
    'audithor.issued-at': report.generatedAt,
  };
}

export class EnsRegistrar {
  constructor(cfg) {
    this.cfg = cfg;
  }
  get configured() {
    const e = this.cfg.ens;
    return Boolean(e.enabled && e.rpcUrl && e.privateKey && e.parentName);
  }
  /** Crea/actualiza el subnombre y sus registros. Devuelve {name, txs}. */
  async register(report, cert) {
    if (!this.configured) throw Object.assign(new Error('ENS sin configurar (ENS_ENABLED, SEPOLIA_RPC_URL, ENS_PRIVATE_KEY, ENS_PARENT_NAME).'), { code: 'ens_not_configured' });
    const parent = normalize(this.cfg.ens.parentName);
    const label = labelFor(report.subject.account);
    const name = `${label}.${parent}`;
    const account = privateKeyToAccount(this.cfg.ens.privateKey.startsWith('0x') ? this.cfg.ens.privateKey : `0x${this.cfg.ens.privateKey}`);
    const transport = http(this.cfg.ens.rpcUrl);
    const pub = createPublicClient({ chain: sepolia, transport });
    const wallet = createWalletClient({ chain: sepolia, transport, account });
    const parentNode = namehash(parent);
    const node = namehash(name);
    const parentOwner = getAddress(await pub.readContract({ address: ENS_REGISTRY, abi: registryAbi, functionName: 'owner', args: [parentNode] }));
    const resolver = await pub.readContract({ address: ENS_REGISTRY, abi: registryAbi, functionName: 'resolver', args: [parentNode] });
    if (/^0x0{40}$/i.test(resolver)) throw new Error(`El nombre padre ${parent} no tiene resolver configurado.`);
    const txs = [];
    const currentOwner = await pub.readContract({ address: ENS_REGISTRY, abi: registryAbi, functionName: 'owner', args: [node] });
    if (getAddress(currentOwner) !== account.address && getAddress(currentOwner) !== getAddress(SEPOLIA_NAME_WRAPPER)) {
      let hash;
      if (parentOwner === getAddress(SEPOLIA_NAME_WRAPPER)) {
        hash = await wallet.writeContract({ address: SEPOLIA_NAME_WRAPPER, abi: wrapperAbi, functionName: 'setSubnodeRecord', args: [parentNode, label, account.address, resolver, 0n, 0, 0n] });
      } else if (parentOwner === account.address) {
        hash = await wallet.writeContract({ address: ENS_REGISTRY, abi: registryAbi, functionName: 'setSubnodeRecord', args: [parentNode, labelhash(label), account.address, resolver, 0n] });
      } else throw new Error(`La wallet ${account.address} no controla ${parent} (dueño ${parentOwner}).`);
      await pub.waitForTransactionReceipt({ hash });
      txs.push(hash);
    }
    const records = ensRecords(report, { publicUrl: this.cfg.publicUrl, cert });
    const data = Object.entries(records).map(([key, value]) => encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, key, value] }));
    const h2 = await wallet.writeContract({ address: resolver, abi: resolverAbi, functionName: 'multicall', args: [data] });
    await pub.waitForTransactionReceipt({ hash: h2 });
    txs.push(h2);
    return { name, resolver, txs, etherscan: txs.map((t) => `https://sepolia.etherscan.io/tx/${t}`), app: `https://sepolia.app.ens.domains/${name}` };
  }
}
