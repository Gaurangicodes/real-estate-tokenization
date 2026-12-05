import { BrowserProvider, Contract, formatUnits } from 'ethers'

export const EXPECTED_CHAIN_ID = Number(
  import.meta.env.VITE_CHAIN_ID || '31337'
)
export const EXPECTED_CHAIN_NAME =
  import.meta.env.VITE_CHAIN_NAME || 'Hardhat Local'
export const PROPERTY_TOKEN_ADDRESS =
  import.meta.env.VITE_PROPERTY_TOKEN_ADDRESS || ''
export const DIVIDEND_CONTRACT_ADDRESS =
  import.meta.env.VITE_DIVIDEND_CONTRACT_ADDRESS || ''
export const MARKETPLACE_CONTRACT_ADDRESS =
  import.meta.env.VITE_MARKETPLACE_CONTRACT_ADDRESS || ''
export const DEMO_TOKEN_ADDRESS =
  import.meta.env.VITE_DEMO_TOKEN_ADDRESS || ''
export const BLOCK_EXPLORER_URL =
  import.meta.env.VITE_BLOCK_EXPLORER_URL || ''

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider
  }
}

export function shortenAddress(address: string): string {
  if (!address || address.length < 10) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

export function getExplorerTxUrl(txHash: string | null | undefined): string | null {
  if (!txHash || !BLOCK_EXPLORER_URL) return null
  return `${BLOCK_EXPLORER_URL.replace(/\/$/, '')}/tx/${txHash}`
}

export async function connectMetaMaskWallet() {
  if (!window.ethereum) {
    throw new Error('MetaMask extension not detected. Install MetaMask to connect a wallet.')
  }
  const provider = new BrowserProvider(window.ethereum)
  try {
    const accounts = (await provider.send('eth_requestAccounts', [])) as string[]
    if (!accounts || accounts.length === 0) {
      throw new Error('No wallet account was authorized')
    }
    const signer = await provider.getSigner()
    const network = await provider.getNetwork()
    return {
      provider,
      signer,
      address: accounts[0],
      chainId: Number(network.chainId),
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Wallet connection rejected'
    throw new Error(
      msg.includes('rejected') ? 'Wallet connection request was rejected.' : msg,
      { cause: err }
    )
  }
}

export async function switchToExpectedNetwork(chainId: number = EXPECTED_CHAIN_ID) {
  if (!window.ethereum) {
    throw new Error('MetaMask is not available')
  }
  const hexChainId = `0x${chainId.toString(16)}`
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    })
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code
    if (code === 4902 && chainId === 31337) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hexChainId,
            chainName: 'Hardhat Localhost 8545',
            rpcUrls: ['http://127.0.0.1:8545'],
            nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          },
        ],
      })
      return
    }
    throw err
  }
}

export async function signChallengeMessage(message: string): Promise<string> {
  if (!window.ethereum) {
    throw new Error('MetaMask is not available')
  }
  const provider = new BrowserProvider(window.ethereum)
  const signer = await provider.getSigner()
  return signer.signMessage(message)
}

export async function readPropertyTokenBalance(
  walletAddress: string,
  tokenId: string,
  contractAddress: string = PROPERTY_TOKEN_ADDRESS
): Promise<number> {
  if (!window.ethereum || !contractAddress) return 0
  const provider = new BrowserProvider(window.ethereum)
  const abi = ['function balanceOf(address account, uint256 id) view returns (uint256)']
  const contract = new Contract(contractAddress, abi, provider)
  const balance = await contract.balanceOf(walletAddress, BigInt(tokenId))
  return Number(formatUnits(balance, 0))
}

export async function submitDividendClaimTx(
  contractAddress: string,
  onchainDistributionId: number,
  amountPaise: number,
  proof: string[]
): Promise<string> {
  if (!window.ethereum) {
    throw new Error('MetaMask is required to submit the claim transaction')
  }
  const provider = new BrowserProvider(window.ethereum)
  const signer = await provider.getSigner()
  const abi = [
    'function claim(uint256 distributionId, uint256 amount, bytes32[] proof)',
  ]
  const contract = new Contract(contractAddress, abi, signer)
  const tx = await contract.claim(
    BigInt(onchainDistributionId),
    BigInt(amountPaise),
    proof
  )
  const receipt = await tx.wait()
  return receipt.hash as string
}

export async function submitCreateMarketplaceListingTx(
  propertyTokenAddress: string,
  marketplaceAddress: string,
  tokenId: string,
  quantity: number,
  pricePerTokenPaise: number
): Promise<string> {
  if (!window.ethereum) {
    throw new Error('MetaMask is required to list tokens on-chain')
  }
  const provider = new BrowserProvider(window.ethereum)
  const signer = await provider.getSigner()
  const account = await signer.getAddress()

  const erc1155Abi = [
    'function isApprovedForAll(address account, address operator) view returns (bool)',
    'function setApprovalForAll(address operator, bool approved)',
  ]
  const propertyContract = new Contract(propertyTokenAddress, erc1155Abi, signer)
  const approved = (await propertyContract.isApprovedForAll(
    account,
    marketplaceAddress
  )) as boolean
  if (!approved) {
    const approveTx = await propertyContract.setApprovalForAll(
      marketplaceAddress,
      true
    )
    await approveTx.wait()
  }

  const marketAbi = [
    'function createListing(uint256 tokenId, uint256 quantity, uint256 pricePerToken) returns (uint256)',
  ]
  const marketContract = new Contract(marketplaceAddress, marketAbi, signer)
  const tx = await marketContract.createListing(
    BigInt(tokenId),
    BigInt(quantity),
    BigInt(pricePerTokenPaise)
  )
  const receipt = await tx.wait()
  return receipt.hash as string
}

export async function submitBuyMarketplaceListingTx(
  demoTokenAddress: string,
  marketplaceAddress: string,
  onchainListingId: number,
  quantity: number,
  totalPricePaise: number
): Promise<string> {
  if (!window.ethereum) {
    throw new Error('MetaMask is required to purchase tokens on-chain')
  }
  const provider = new BrowserProvider(window.ethereum)
  const signer = await provider.getSigner()
  const account = await signer.getAddress()

  const erc20Abi = [
    'function allowance(address owner, address spender) view returns (uint256)',
    'function approve(address spender, uint256 value) returns (bool)',
  ]
  const tokenContract = new Contract(demoTokenAddress, erc20Abi, signer)
  const allowance = (await tokenContract.allowance(
    account,
    marketplaceAddress
  )) as bigint
  if (allowance < BigInt(totalPricePaise)) {
    const approveTx = await tokenContract.approve(
      marketplaceAddress,
      BigInt(totalPricePaise)
    )
    await approveTx.wait()
  }

  const marketAbi = [
    'function buyListing(uint256 listingId, uint256 quantity)',
  ]
  const marketContract = new Contract(marketplaceAddress, marketAbi, signer)
  const tx = await marketContract.buyListing(
    BigInt(onchainListingId),
    BigInt(quantity)
  )
  const receipt = await tx.wait()
  return receipt.hash as string
}
