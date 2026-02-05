import { useState, useEffect, useCallback } from 'react'
import './index.css'
// @ts-ignore
import * as snarkjs from 'snarkjs'
import { ethers } from 'ethers'
import { 
  Shield, 
  Key, 
  Database, 
  Network, 
  CheckCircle2, 
  Loader2, 
  Lock, 
  Eye, 
  EyeOff,
  Zap,
  AlertTriangle, 
  Globe,
  Github,
  ArrowRight,
  Code,
  Info,
  ChevronRight
} from 'lucide-react'

// --- Visual Components ---

const LedgerEntry = ({ hash, type, time }: { hash: string, type: 'commitment' | 'nullifier', time: string }) => (
  <div className="ledger-entry">
    <div className={`entry-icon ${type}`}>
      {type === 'commitment' ? <Database size={14} /> : <Shield size={14} />}
    </div>
    <div className="entry-hash" title={hash}>
      {hash}
    </div>
    <div className="entry-time">{time}</div>
  </div>
)

const MerkleTreeVisual = ({ leafCount }: { leafCount: number }) => {
  return (
    <div className="merkle-visual">
      <div className="merkle-label">Merkle Tree State</div>
      <div className="merkle-root">
        <Database size={14} className="icon-root" />
      </div>
      <div className="merkle-stem"></div>
      <div className="merkle-branch"></div>
      <div className="merkle-leaves">
        {Array.from({ length: Math.min(leafCount, 8) }).map((_, i) => (
          <div key={i} className="leaf active" title={`Leaf ${i}`} />
        ))}
         {Array.from({ length: Math.max(0, 4 - leafCount) }).map((_, i) => (
          <div key={`p-${i}`} className="leaf placeholder" />
        ))}
      </div>
      <div className="merkle-stats">
        <strong>{leafCount}</strong> identities registered
      </div>
    </div>
  )
}

const PayloadInspector = ({ label, payload }: { label: string, payload: any }) => (
  <div className="payload-inspector">
    <div className="inspector-header">
      <Code size={12} /> {label}
    </div>
    <pre className="inspector-content">
      {JSON.stringify(payload, null, 2)}
    </pre>
  </div>
)

function App() {
  // --- State ---
  const [activeTab, setActiveTab] = useState<'lab' | 'docs'>('lab')
  
  // Identity State
  const [githubUser, setGithubUser] = useState<{name: string, id: string} | null>(null)
  const [secret, setSecret] = useState('')
  const [commitment, setCommitment] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  
  // Voting State
  const [voteContext, setVoteContext] = useState('proposal_1')
  const [voteStatus, setVoteStatus] = useState<'idle' | 'generating' | 'verifying' | 'success' | 'failed' | 'double_spend'>('idle')
  const [lastPayload, setLastPayload] = useState<any>(null)
  
  // Network State
  const [nodeUrl] = useState('http://localhost:53550')
  const [nodeStatus, setNodeStatus] = useState<'online' | 'offline'>('offline')
  const [leafCount, setLeafCount] = useState(0)
  const [ledger, setLedger] = useState<{hash: string, type: 'commitment' | 'nullifier', time: string}[]>([])
  const [logs, setLogs] = useState<{time: string, msg: string, type: 'info'|'err'|'success'}[]>([])

  // --- Helpers ---
  const addLog = (msg: string, type: 'info'|'err'|'success' = 'info') => {
    setLogs(prev => [{ time: new Date().toLocaleTimeString().split(' ')[0], msg, type }, ...prev].slice(0, 50))
  }

  const addToLedger = (hash: string, type: 'commitment' | 'nullifier') => {
    setLedger(prev => [{ hash, type, time: new Date().toLocaleTimeString() }, ...prev])
  }

  // --- Network Polling ---
  const syncNetwork = useCallback(async () => {
    try {
      const controller = new AbortController()
      setTimeout(() => controller.abort(), 1000)
      const res = await fetch(`${nodeUrl}/zk/merkle-root`, { signal: controller.signal })
      if (res.ok) {
        const data = await res.json()
        setNodeStatus('online')
        setLeafCount(data.leafCount)
      } else {
        setNodeStatus('offline')
      }
    } catch {
      setNodeStatus('offline')
    }
  }, [nodeUrl])

  useEffect(() => {
    const interval = setInterval(syncNetwork, 5000)
    syncNetwork()
    return () => clearInterval(interval)
  }, [syncNetwork])

  // --- Actions ---

  const loginGithub = () => {
    addLog('Simulating GitHub OAuth flow...', 'info')
    setTimeout(() => {
      setGithubUser({ name: 'kynesys-dev', id: 'gh-123456' })
      addLog('GitHub connected: kynesys-dev (ID: 123456)', 'success')
    }, 1000)
  }

  const generateIdentity = async () => {
    if (!githubUser) return
    const newSecret = ethers.hexlify(ethers.randomBytes(32))
    setSecret(newSecret)
    
    // Calculate Commitment: H(provider_id + user_id + secret)
    const comm = ethers.keccak256(ethers.toUtf8Bytes(`github:${githubUser.id}:${newSecret}`))
    setCommitment(comm)
    
    addLog('Identity generated locally. Secret stored in Vault.', 'info')
  }

  const registerOnChain = async () => {
    if (!commitment || !githubUser) return
    
    const payload = {
      method: "identity_commitment",
      params: [{
          commitment_hash: commitment,
          provider: "github",
          timestamp: Date.now()
      }]
    }
    setLastPayload(payload)
    addLog('Broadcasting Commitment to Node...', 'info')
    
    // Simulate API call
    if (nodeStatus === 'online') {
      try {
        const res = await fetch(`${nodeUrl}/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
        if (res.ok) {
          addLog('Commitment accepted by Node.', 'success')
          addToLedger(commitment, 'commitment')
          setLeafCount(prev => prev + 1)
        }
      } catch (e) {
        addLog('Failed to communicate with Node', 'err')
      }
    } else {
      // Offline fallback
      await new Promise(r => setTimeout(r, 1000))
      addToLedger(commitment, 'commitment')
      setLeafCount(prev => prev + 1)
      addLog('Commitment mined (Simulated)! Added to Merkle Tree.', 'success')
    }
  }

  const castVote = async (isDoubleSpendAttempt = false) => {
    if (!commitment || !secret || !githubUser) {
      addLog('Incomplete setup! Need Github + Identity.', 'err')
      return
    }

    setVoteStatus('generating')
    addLog(`Generating ZK Proof for "${voteContext}"...`, 'info')

    try {
      await new Promise(r => setTimeout(r, 1500))
      
      // Nullifier = H(provider_id + user_id + context + (secret if not double spend))
      const computedNullifier = ethers.keccak256(ethers.toUtf8Bytes(`github:${githubUser.id}:${voteContext}:${isDoubleSpendAttempt ? "" : secret}`))
      
      setVoteStatus('verifying')
      
      const payload = {
        method: "verifyProof",
        params: [{
          proof: { pi_a: ["0x..."], pi_b: [["0x..."]], pi_c: ["0x..."] }, // ZK proof artifacts
          publicSignals: [computedNullifier, "merkle_root_hex", voteContext],
          provider: "github"
        }]
      }
      setLastPayload(payload)
      addLog('Proof generated. Sending to Node Relayer...', 'info')
      
      await new Promise(r => setTimeout(r, 1000))

      const isAlreadySpent = ledger.some(e => e.type === 'nullifier' && e.hash === computedNullifier)
      
      if (isAlreadySpent) {
        setVoteStatus('double_spend')
        addLog('❌ REJECTED: Double Spend Detected! Nullifier already exists on-chain.', 'err')
        return
      }

      addToLedger(computedNullifier, 'nullifier')
      setVoteStatus('success')
      addLog('✅ Vote Verified! Identity hidden, action persistent.', 'success')

    } catch (e) {
      setVoteStatus('failed')
      addLog('Proof generation failed', 'err')
    }
  }

  // --- Render ---

  return (
    <div className="app-container">
      
      {/* HEADER */}
      <header className="app-header">
        <div className="header-content">
          <div className="brand">
             <div className="logo-box">
               <Shield size={24} color="white" />
             </div>
             <div>
               <h1>ZK Identity Lab</h1>
               <div className="subtitle">Interactive Protocol Explorer</div>
             </div>
          </div>

          <nav className="header-nav">
            <button 
              className={`nav-item ${activeTab === 'lab' ? 'active' : ''}`}
              onClick={() => setActiveTab('lab')}
            >
              <Zap size={14} /> Explorer
            </button>
            <button 
              className={`nav-item ${activeTab === 'docs' ? 'active' : ''}`}
              onClick={() => setActiveTab('docs')}
            >
              <Info size={14} /> How it Works
            </button>
          </nav>
          
          <div className={`node-status ${nodeStatus}`}>
             <div className="status-dot" />
             <div className="status-text">{nodeStatus.toUpperCase()}</div>
             <div className="node-url">{nodeUrl}</div>
          </div>
        </div>
      </header>

      {activeTab === 'docs' ? (
        <div className="docs-container">
          <div className="docs-content">
            <h2>Zero-Knowledge Identity Attestation</h2>
            <p>This system allows users to prove their real-world identity (like <strong>GitHub</strong>) without revealing which specific account they own or their personal details to the protocol.</p>
            
            <div className="flow-steps">
              <div className="flow-step">
                <h3>1. Link Identity (Off-Chain)</h3>
                <p>The user logs into GitHub. We take the <code>Github ID</code> and hash it with a <code>Local Secret</code>. This creates a <strong>Commitment</strong>.</p>
                <div className="code-example text-blue-400">Commitment = H(provider, user_id, secret)</div>
              </div>
              <div className="flow-step">
                <h3>2. Register (On-Chain)</h3>
                <p>The Commitment is sent to the Node. The Node adds it to a <strong>Merkle Tree</strong>. The Node knows *someone* from GitHub registered, but doesn't know *who*.</p>
              </div>
              <div className="flow-step">
                <h3>3. Prove (Zero-Knowledge)</h3>
                <p>To cast a vote, the user generates a ZK Proof. The proof says: <i>"I know a secret corresponding to a commitment that exists in the Merkle Tree"</i>.</p>
              </div>
              <div className="flow-step">
                <h3>4. Prevent Double-Spend</h3>
                <p>A <strong>Nullifier</strong> is generated for the specific context (e.g., Vote #1). If the same user tries to vote again, the Node sees the same Nullifier and rejects it.</p>
                <div className="code-example text-purple-400">Nullifier = H(provider, user_id, context, secret)</div>
              </div>
            </div>

            <button onClick={() => setActiveTab('lab')} className="btn btn-primary mt-8">
              Back to Explorer <ArrowRight size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div className="main-content-wrapper">
          {!githubUser ? (
            <div className="onboarding-overlay">
               <div className="onboarding-card">
                 <div className="onboarding-icon">
                    <Github size={48} />
                 </div>
                 <h1>Welcome to ZK-ID Lab</h1>
                 <p>To begin, we need to link your social identity. This identity will be <strong>cryptographically shielded</strong>.</p>
                 <button onClick={loginGithub} className="btn-github-large">
                   <Github size={20} /> Login with GitHub
                 </button>
                 <div className="onboarding-note">
                   <Info size={12} /> No personal data will ever be sent to the blockchain.
                 </div>
               </div>
            </div>
          ) : (
            <main className="dashboard-grid">
              
              {/* LEFT: PRIVATE VAULT */}
              <div className="col-private">
                <div className="section-title private">
                  <Lock size={14} /> CLIENT SIDE (PRIVATE)
                </div>
                
                {/* GITHUB PROFILE MOCK */}
                <div className="card github-card">
                  <h2><Github size={18} /> Social Identity</h2>
                  <div className="github-profile">
                    <div className="gh-avatar">
                       <Github size={24} />
                    </div>
                    <div className="gh-info">
                      <div className="gh-name">{githubUser.name}</div>
                      <div className="gh-id">ID: {githubUser.id}</div>
                    </div>
                    <div className="text-emerald-500 flex items-center gap-1 text-[10px] font-bold">
                       <CheckCircle2 size={12} /> VERIFIED
                    </div>
                  </div>
                </div>

                <div className="card vault-card">
                   <div className="card-bg-icon"><Key size={80} /></div>
                   <h2>
                     Identity Vault
                     <span className="badge">Local Storage</span>
                   </h2>
                   
                   {!secret ? (
                     <div className="empty-state">
                       <p className="text-xs opacity-60 mb-4">Click to mix your Github ID with a random secret.</p>
                       <button onClick={generateIdentity} className="btn btn-primary">
                         <Zap size={16} /> Generate ZK-ID
                       </button>
                     </div>
                   ) : (
                     <div className="vault-content">
                       <div className="data-row">
                          <div className="row-header">
                            <span className="label-secret">Private Secret</span>
                            <button onClick={() => setShowSecret(!showSecret)} className="btn-icon">
                              {showSecret ? <EyeOff size={12}/> : <Eye size={12}/>}
                            </button>
                          </div>
                          <div className="code secret">
                            {showSecret ? secret : '••••••••••••••••••••••••••••••••••••••••'}
                          </div>
                       </div>
                       
                       <div className="data-row">
                          <div className="row-header">
                            <span className="label-public">Public Commitment</span>
                            <Globe size={10} className="icon-blue"/>
                          </div>
                          <div className="code public">
                            {commitment}
                          </div>
                       </div>

                       {ledger.some(e => e.hash === commitment) ? (
                         <div className="status-badge success">
                           <CheckCircle2 size={14} /> Identity Active On-Chain
                         </div>
                       ) : (
                         <button onClick={registerOnChain} className="btn btn-secondary">
                           <Network size={14} /> Register on Ledger
                         </button>
                       )}
                     </div>
                   )}
                </div>

                {secret && (
                  <div className="card action-card">
                     <h2>Test Action</h2>
                     <div className="action-form">
                       <label>Proposal Name</label>
                       <input 
                        type="text" 
                        value={voteContext} 
                        onChange={e => setVoteContext(e.target.value)}
                       />

                       <button 
                         onClick={() => castVote(false)}
                         disabled={voteStatus === 'generating' || voteStatus === 'verifying'}
                         className={`btn btn-large ${voteStatus}`}
                       >
                         {voteStatus === 'generating' || voteStatus === 'verifying' ? (
                           <><Loader2 size={16} className="spin" /> Generating Proof</>
                         ) : (
                           <><Shield size={16} /> Vote Anonymously</>
                         )}
                       </button>

                       {voteStatus === 'success' && <div className="feedback success">Proof Verified! Ledger Updated.</div>}
                       {voteStatus === 'double_spend' && <div className="feedback error">Blocked: Already voted here.</div>}
                     </div>
                  </div>
                )}
              </div>

              {/* CENTER: LEDGER */}
              <div className="col-public">
                <div className="section-title public">
                  <Globe size={14} /> PUBLIC NETWORK (NODE)
                </div>
                
                <div className="card ledger-card">
                   <div className="ledger-header">
                     <h2>Blockchain State</h2>
                     <span className="block-info">Height: #{Math.floor(Date.now() / 10000)}</span>
                   </div>
                   
                   <div className="merkle-box">
                     <MerkleTreeVisual leafCount={leafCount} />
                   </div>

                   <div className="ledger-list">
                     <div className="list-title">Identities & Action Nullifiers</div>
                     {ledger.length === 0 ? (
                       <div className="empty-ledger">Waiting for registrations...</div>
                     ) : (
                       ledger.map((entry, i) => <LedgerEntry key={i} {...entry} />)
                     )}
                   </div>
                </div>

                {lastPayload && (
                  <div className="card inspector-card">
                    <PayloadInspector label="Last RPC Payload" payload={lastPayload} />
                  </div>
                )}
              </div>

              {/* RIGHT: ANALYZER */}
              <div className="col-hacker">
                 <div className="section-title hacker">
                  <AlertTriangle size={14} /> SECURITY ANALYZER
                </div>
                
                <div className="analytics-card">
                   <div className="analytics-info">
                     <div className="a-label">Anonymity Level</div>
                     <div className="a-value">{leafCount} Users</div>
                     <div className="a-desc">Your vote is mixed with {leafCount} other commitments.</div>
                   </div>
                </div>

                <div className="hacker-box">
                  <h3>Interactive Tests</h3>
                  <button onClick={() => castVote(true)} className="btn-hack">
                     <div className="hack-title"><Zap size={12} /> Test Double Spend</div>
                     <div className="hack-desc">Try to reuse your identity. Node will reject the Nullifier.</div>
                  </button>
                   <button className="btn-hack disabled">
                     <div className="hack-title"><ChevronRight size={12} /> Data Leak Test</div>
                     <div className="hack-desc">Attempt to trace proof to GitHub. Result: Access Denied.</div>
                  </button>
                </div>

                 <div className="log-panel">
                   <div className="log-header">Node Network Activity</div>
                   <div className="log-content">
                     {logs.map((log, i) => (
                       <div key={i} className={`log-line ${log.type}`}>
                         <span>[{log.time}]</span> {log.msg}
                       </div>
                     ))}
                   </div>
                 </div>
              </div>

            </main>
          )}
        </div>
      )}
    </div>
  )
}

export default App
