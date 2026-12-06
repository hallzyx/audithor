/**
 * ENSv2 (Sepolia) rating names for certified agents, built with viem.
 *
 * Each audited agent gets the subname `<0-0-N>.<ENS_PARENT_NAME>` (e.g. `0-0-1234.customer.eth`) owned by the
 * Audithor wallet, not by the audited agent, so the agent cannot edit its own rating.
 *
 * ENSv2 flow (docs.ens.domains/ensv2):
 *  1. The parent `.eth` name lives in the ETHRegistry. If it has no subregistry yet, a `UserRegistry` proxy is
 *     deployed through the VerifiableFactory and linked with `setSubregistry`.
 *  2. A `PermissionedResolver` proxy owned by the Audithor wallet is deployed once (it holds the text records).
 *  3. The subname is minted with `register(label, owner, registry, resolver, roles, expiry)` on the UserRegistry.
 *  4. Text records are written with `setText(dnsEncodedName, key, value)` batched through `multicall`.
 *
 * Text records:
 *   ENSIP-26: agent-context (short JSON), agent-endpoint[web] (report), agent-endpoint[mcp] (MCP query)
 *   Rating (own keys, `audithor.*` prefix): verdict, score, third-pct, report-hash, hcs-topic, hcs-seq, hedera-account
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  createPublicClient, createWalletClient, http, encodeFunctionData, encodeAbiParameters, parseAbi, parseEventLogs,
  keccak256, stringToHex, toHex, getAddress, zeroAddress,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { namehash, normalize, packetToBytes } from 'viem/ens';

/** ENSv2 contract addresses on Sepolia (docs.ens.domains/learn/deployments). */
export const ENSV2 = {
  ETH_REGISTRY: '0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4',
  VERIFIABLE_FACTORY: '0xda70306c98e97ece36f997a21368e53298572991',
  USER_REGISTRY_IMPL: '0x0822d199699f0a9d378617817a1439663234a126',
  PERMISSIONED_RESOLVER_IMPL: '0x115eb53f0c60696633855f90b138178fb40b2b2c',
} as const;

const SET_SUBREGISTRY = 1n << 20n;
const SET_RESOLVER = 1n << 24n;
const CAN_TRANSFER_ADMIN = (1n << 28n) << 128n;
/** Roles the subname owner receives on its own token (same bitmap as the ENS tutorial). */
export const REGISTRATION_ROLE_BITMAP = SET_SUBREGISTRY | (SET_SUBREGISTRY << 128n) | SET_RESOLVER | (SET_RESOLVER << 128n) | CAN_TRANSFER_ADMIN;
/** Every role (and its admin variant) for the proxies owned by the Audithor wallet. */
export const ALL_ROLES = BigInt('0x' + '1'.repeat(64));

const registryAbi = parseAbi([
  'function getState(uint256 anyId) view returns ((uint8 status, uint64 expiry, address latestOwner, uint256 tokenId, uint256 resource))',
  'function getSubregistry(string label) view returns (address)',
  'function getResolver(string label) view returns (address)',
  'function setSubregistry(uint256 anyId, address registry)',
  'function register(string label, address owner, address registry, address resolver, uint256 roleBitmap, uint64 expiry) returns (uint256)',
]);
const factoryAbi = parseAbi([
  'function deployProxy(address implementation, uint256 salt, bytes data) returns (address)',
  'event ProxyDeployed(address indexed sender, address indexed proxyAddress, uint256 salt, address implementation)',
]);
const userRegistryInitAbi = parseAbi(['function initialize((address account, uint256 roleBitmap)[] grants)']);
const resolverAbi = parseAbi([
  'function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)',
  'function setText(bytes name, string key, string value)',
  'function multicall(bytes[] calls) returns (bytes[])',
]);

/** Subname label for a Hedera account: `0.0.1234` → `0-0-1234`. */
export const labelFor = (account) => account.replaceAll('.', '-');
export const accountFromLabel = (label) => (/^0-0-\d{1,12}$/.test(label) ? label.replaceAll('-', '.') : null);
export const ensNameFor = (account, parent) => `${labelFor(account)}.${parent}`;

/** Text records to be written (exported for tests and for --dry-run mode). */
export function ensRecords(report, { publicUrl, cert }) {
  const hash = report.integrity.hash;
  return {
    'agent-context': JSON.stringify({
      kind: 'audithor-certificate',
      account: report.subject.account,
      network: `hedera:${report.network}`,
      verdict: report.verdict.code,
      note: 'Rating written by Audithor; the audited agent does not control this name.',
    }),
    'agent-endpoint[web]': `${publicUrl}/report/${hash}`,
    'agent-endpoint[mcp]': `${publicUrl}/mcp`,
    url: `${publicUrl}/report/${hash}`,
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

/** Addresses of the proxies Audithor deployed, persisted so they are created only once. */
interface EnsState {
  resolver?: string;
}

/** ENSv2 registrar: creates/updates the rating subname of an audited agent. */
export class EnsRegistrar {
  cfg: any;
  constructor(cfg: any) {
    this.cfg = cfg;
  }
  get configured() {
    const e = this.cfg.ens;
    return Boolean(e.enabled && e.rpcUrl && e.privateKey && e.parentName);
  }

  private statePath() {
    return path.join(this.cfg.dataDir, 'ens-state.json');
  }
  private readState(): EnsState {
    try {
      return JSON.parse(fs.readFileSync(this.statePath(), 'utf8'));
    } catch {
      return {};
    }
  }
  private writeState(st: EnsState) {
    fs.mkdirSync(this.cfg.dataDir, { recursive: true });
    fs.writeFileSync(this.statePath(), JSON.stringify(st, null, 2));
  }

  /**
   * Creates (or refreshes) the subname and its text records.
   * @param report the audit report (provides verdict, hash, metrics)
   * @param cert HCS certificate state, if any
   * @returns the ENS name, its resolver, transaction hashes and explorer links
   */
  register(report, cert) {
    // One wallet means one nonce sequence: serialize registrations so concurrent audits don't collide.
    const run = this.queue.then(() => this.registerNow(report, cert));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private queue: Promise<unknown> = Promise.resolve();

  private async registerNow(report, cert) {
    if (!this.configured) throw Object.assign(new Error('ENS not configured (ENS_ENABLED, SEPOLIA_RPC_URL, ENS_PRIVATE_KEY, ENS_PARENT_NAME).'), { code: 'ens_not_configured' });
    const parent = normalize(this.cfg.ens.parentName);
    const parts = parent.split('.');
    if (parts.length !== 2 || parts[1] !== 'eth') throw new Error(`ENS_PARENT_NAME must be a second-level .eth name (got ${parent}).`);
    const parentLabel = parts[0];
    const label = labelFor(report.subject.account);
    const name = `${label}.${parent}`;
    const pk = this.cfg.ens.privateKey;
    const account = privateKeyToAccount(pk.startsWith('0x') ? pk : `0x${pk}`);
    const transport = http(this.cfg.ens.rpcUrl);
    const pub = createPublicClient({ chain: sepolia, transport });
    const wallet = createWalletClient({ chain: sepolia, transport, account });
    const ETH = ENSV2.ETH_REGISTRY as `0x${string}`;
    const txs: string[] = [];
    const send = async (tx: { address: `0x${string}`; abi: any; functionName: string; args: any[] }) => {
      const hash = await wallet.writeContract(tx as any);
      const rcpt = await pub.waitForTransactionReceipt({ hash });
      if (rcpt.status !== 'success') throw new Error(`Transaction ${hash} reverted (${tx.functionName}).`);
      txs.push(hash);
      return rcpt;
    };
    const deployProxy = async (implementation: string, salt: bigint, data: `0x${string}`) => {
      const rcpt = await send({ address: ENSV2.VERIFIABLE_FACTORY, abi: factoryAbi, functionName: 'deployProxy', args: [implementation, salt, data] });
      const ev = parseEventLogs({ abi: factoryAbi, logs: rcpt.logs, eventName: 'ProxyDeployed' })[0];
      if (!ev) throw new Error('ProxyDeployed event not found.');
      return getAddress((ev.args as any).proxyAddress);
    };
    const grants = [{ account: account.address, roleBitmap: ALL_ROLES }];

    // The wallet must be the registrant of the parent name in the ETHRegistry.
    const parentId = BigInt(keccak256(toHex(parentLabel)));
    const pstate: any = await pub.readContract({ address: ETH, abi: registryAbi, functionName: 'getState', args: [parentId] });
    if (pstate.status !== 2) throw new Error(`${parent} is not registered in the ENSv2 registry.`);
    if (getAddress(pstate.latestOwner) !== account.address) throw new Error(`Wallet ${account.address} does not own ${parent} in ENSv2 (owner ${pstate.latestOwner}).`);

    // 1) Subregistry of the parent name.
    let userRegistry = (await pub.readContract({ address: ETH, abi: registryAbi, functionName: 'getSubregistry', args: [parentLabel] })) as `0x${string}`;
    if (userRegistry === zeroAddress) {
      const salt = BigInt(keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }], [keccak256(stringToHex('UserRegistry')), namehash(parent), 0n])));
      userRegistry = await deployProxy(ENSV2.USER_REGISTRY_IMPL, salt, encodeFunctionData({ abi: userRegistryInitAbi, functionName: 'initialize', args: [grants] }));
      await send({ address: ETH, abi: registryAbi, functionName: 'setSubregistry', args: [parentId, userRegistry] });
    }

    // 2) Resolver owned by the Audithor wallet (deployed once, address persisted).
    const st = this.readState();
    let resolver = st.resolver as `0x${string}` | undefined;
    if (!resolver) {
      const salt = BigInt(keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }], [keccak256(stringToHex('AudithorResolver')), account.address, 0n])));
      resolver = await deployProxy(ENSV2.PERMISSIONED_RESOLVER_IMPL, salt, encodeFunctionData({ abi: resolverAbi, functionName: 'initialize', args: [grants, []] }));
      this.writeState({ ...st, resolver });
    }

    // 3) Mint the subname if it does not exist yet.
    const subId = BigInt(keccak256(toHex(label)));
    const sstate: any = await pub.readContract({ address: userRegistry, abi: registryAbi, functionName: 'getState', args: [subId] });
    if (sstate.status !== 2) {
      await send({ address: userRegistry, abi: registryAbi, functionName: 'register', args: [label, account.address, zeroAddress, resolver, REGISTRATION_ROLE_BITMAP, pstate.expiry] });
    }

    // 4) Text records, batched in a single multicall.
    const dnsName = toHex(packetToBytes(name));
    const records = ensRecords(report, { publicUrl: this.cfg.publicUrl, cert });
    const calls = Object.entries(records).map(([key, value]) => encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [dnsName, key, value as string] }));
    await send({ address: resolver, abi: resolverAbi, functionName: 'multicall', args: [calls] });

    return { name, resolver, userRegistry, txs, etherscan: txs.map((t) => `https://sepolia.etherscan.io/tx/${t}`), app: `https://sepolia.app.ens.domains/${name}` };
  }
}
