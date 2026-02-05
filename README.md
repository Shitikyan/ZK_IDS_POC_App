# ZK Identity POC

This is a Proof of Concept (POC) web application demonstrating the **Zero-Knowledge Identity System**.

It allows you to:
1.  **Generate Identity**: Create a secure secret and commitment locally.
2.  **Register**: Submit the commitment to the blockchain (Node).
3.  **Prove**: Generate a ZK Proof satisfying `(secret, provider)` exists in `MerkleTree`.
4.  **Verify**: Submit the proof to the Node to verify validity and prevent double-spending (Nullifiers).

## prerequisites

- Node.js / Bun
- Running backend Node (for real interactions)

## Setup & Run

### 1. Start the Backend Node

To support real interactions, you need a running node with ZK features enabled.

```bash
# In /node-fork/node
bun install
bun run zk:setup-all  # Downloads ZK keys & compiles circuits
bun start             # Starts the Node RPC server (default: 53550)
```

### 2. Start the POC App

```bash
# In /node-fork/node/docs/zk-identity-poc
npm install
npm run dev
```

Open your browser at `http://localhost:5173`.

## Features

- **Real-time Node Status**: Checks if the node is online.
- **Merkle Tree Sync**: Fetches the current Merkle Root from the node.
- **Proof Generation**: Uses `snarkjs` (mocked in browser if WASM missing).
- **Proof Verification**: Sends generated proofs to the node for validation.

## Architecture

| Component | Role | Data |
|Wrapper| UI | Stores Secret, Generates Proof |
| Node | Consensus/Storage | Stores Commitments, Merkle Tree, Used Nullifiers |
| ZK Circuit | Logic | Proves `hash(secret) == commitment` |

## Troubleshooting

- **Node Offline**: Ensure the node is running and port 53550 is accessible.
- **CORS Errors**: The node must have CORS enabled (default in dev).
- **ZK Errors**: If real proof generation fails, the app falls back to "Mock Mode" for demonstration purposes.
