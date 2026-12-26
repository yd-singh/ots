import { BrowserRouter, Routes, Route, useNavigate, useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Share2, Copy, Check, Clock, Eye, LockKeyhole, AlertTriangle } from 'lucide-react';
import { CreateSecretPayload, CreateSecretResponse, SecretStatus, RevealResponse } from './types';

// Utility for classNames
const cn = (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' ');

function Home() {
  const [content, setContent] = useState('');
  const [validityMs, setValidityMs] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inputCode, setInputCode] = useState('');
  
  const navigate = useNavigate();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    
    setLoading(true);
    try {
      const payload: CreateSecretPayload = { content, validityMs };
      const res = await fetch('/api/secrets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data: CreateSecretResponse = await res.json();
      if (data.id) {
        setCreatedSecret(data.id);
        setContent('');
      } else {
        alert(data.error || 'Failed to create secret');
      }
    } catch (err) {
      console.error(err);
      alert('Network error');
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = createdSecret ? `${window.location.origin}/view/${createdSecret}` : '';

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleAccess = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputCode.trim()) {
      navigate(`/view/${inputCode.trim()}`);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-12">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center p-3 bg-zinc-900 rounded-full mb-2">
          <Shield className="w-8 h-8 text-emerald-400" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white">Share a Secret</h1>
        <p className="text-zinc-400 text-lg">
          Create passwords or notes that self-destruct after being viewed exactly once.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {!createdSecret ? (
          <motion.div 
            key="create-form"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-8"
          >
            <form onSubmit={handleCreate} className="space-y-6 bg-zinc-900/50 border border-zinc-800 p-6 md:p-8 rounded-2xl shadow-xl">
              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-300">Secret Content</label>
                <textarea
                  required
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste your password, private key, or confidential note here..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 transition-all resize-none font-mono text-sm"
                />
              </div>

              <div className="space-y-4">
                 <label className="text-sm font-medium text-zinc-300">Self-Destruction Timer</label>
                 <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    {[
                      { label: 'One Time Only', value: 0 },
                      { label: '10 Minutes', value: 10 * 60 * 1000 },
                      { label: '30 Minutes', value: 30 * 60 * 1000 },
                      { label: '1 Hour', value: 60 * 60 * 1000 },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setValidityMs(opt.value)}
                        className={cn(
                          "p-3 rounded-xl border transition-all flex flex-col items-center justify-center gap-2",
                          validityMs === opt.value 
                            ? "bg-emerald-500/10 border-emerald-500/50 text-emerald-400" 
                            : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-300"
                        )}
                      >
                         {opt.value === 0 ? <Eye className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                         {opt.label}
                      </button>
                    ))}
                 </div>
                 <p className="text-xs text-zinc-500 flex items-center gap-1.5 mt-2">
                   <AlertTriangle className="w-3.5 h-3.5" />
                   Regardless of the timer, the secret will permanently destroy itself after the very first view.
                 </p>
              </div>

              <button
                type="submit"
                disabled={loading || !content.trim()}
                className="w-full bg-white text-black hover:bg-zinc-200 py-3.5 rounded-xl font-medium transition-all focus:outline-none focus:ring-2 focus:ring-white/50 focus:ring-offset-2 focus:ring-offset-zinc-900 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? 'Encrypting...' : 'Generate Secret Link'}
                <LockKeyhole className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-8 border-t border-zinc-800 text-center">
               <p className="text-sm text-zinc-400 mb-4">Already have a secret code?</p>
               <form onSubmit={handleAccess} className="flex gap-2 max-w-sm mx-auto">
                 <input 
                   type="text" 
                   value={inputCode}
                   onChange={e => setInputCode(e.target.value)}
                   placeholder="Enter secret code..." 
                   className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                 />
                 <button 
                  type="submit"
                  disabled={!inputCode.trim()}
                  className="bg-zinc-800 text-white px-4 py-2 rounded-lg font-medium hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                 >
                   Open
                 </button>
               </form>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="success-view"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-6 bg-zinc-900/50 border border-zinc-800 p-8 rounded-2xl shadow-xl text-center"
          >
             <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check className="w-8 h-8" />
             </div>
             
             <h2 className="text-2xl font-semibold text-white">Ready to Share</h2>
             <p className="text-zinc-400">Share this link or code. It will only work once.</p>

             <div className="space-y-4 pt-4 text-left">
               <div className="space-y-2">
                 <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Secret URL</label>
                 <div className="flex bg-zinc-950 border border-zinc-800 rounded-lg p-1">
                   <input 
                     readOnly 
                     value={shareUrl} 
                     className="bg-transparent flex-1 px-3 text-emerald-400 text-sm font-mono focus:outline-none min-w-0"
                   />
                   <button 
                     onClick={() => copyToClipboard(shareUrl)}
                     className="bg-zinc-800 hover:bg-zinc-700 text-white px-3 py-2 rounded text-sm font-medium transition-colors flex items-center gap-2"
                   >
                     {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                     {copied ? 'Copied' : 'Copy'}
                   </button>
                 </div>
               </div>

               <div className="space-y-2">
                 <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Secret Code</label>
                 <div className="flex bg-zinc-950 border border-zinc-800 rounded-lg p-3 justify-between items-center">
                   <code className="text-emerald-400 font-mono tracking-widest text-lg font-bold">{createdSecret}</code>
                 </div>
               </div>
             </div>

             <div className="pt-6">
               <button 
                 onClick={() => setCreatedSecret(null)}
                 className="text-zinc-400 hover:text-white text-sm transition-colors decoration-zinc-500 underline underline-offset-4"
               >
                 Create another secret
               </button>
             </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ViewSecret() {
  const { id } = useParams<{ id: string }>();
  const [status, setStatus] = useState<SecretStatus | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealing, setRevealing] = useState(false);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!id) return;
    const fetchStatus = async () => {
      try {
        const res = await fetch(`/api/secrets/${id}/status`);
        const data = await res.json();
        if (data.error) {
           setError(data.error);
        } else {
           setStatus(data);
        }
      } catch (err) {
        setError('Network error checking status');
      } finally {
        setLoading(false);
      }
    };
    fetchStatus();
  }, [id]);

  const handleReveal = async () => {
    if (!id) return;
    setRevealing(true);
    try {
      const res = await fetch(`/api/secrets/${id}/reveal`, { method: 'POST' });
      const data: RevealResponse = await res.json();
      if (data.error) {
        setError(data.error);
      } else if (data.content) {
        setContent(data.content);
      }
    } catch (err) {
       setError('Failed to reveal secret');
    } finally {
       setRevealing(false);
    }
  };

  const copyToClipboard = async () => {
    if (content) {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleAcknowledge = () => {
     navigate('/');
  };

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center">
        <div className="animate-pulse flex items-center gap-3 text-zinc-400">
           <LockKeyhole className="w-5 h-5" />
           Checking secure link...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto text-center space-y-6 bg-zinc-900 border border-zinc-800 p-8 rounded-2xl">
        <div className="w-16 h-16 bg-red-500/20 text-red-500 rounded-full flex items-center justify-center mx-auto">
           <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white">Secret Unavailable</h2>
        <p className="text-zinc-400">{error}</p>
        <Link to="/" className="inline-block bg-zinc-800 hover:bg-zinc-700 text-white px-6 py-3 rounded-lg font-medium transition-colors">
          Go Back Home
        </Link>
      </div>
    );
  }

  if (content === null) {
    return (
      <div className="max-w-xl mx-auto space-y-8">
        <div className="text-center space-y-4">
           <div className="inline-flex items-center justify-center p-4 bg-orange-500/10 text-orange-500 rounded-full mb-2">
             <Eye className="w-10 h-10" />
           </div>
           <h2 className="text-3xl font-bold tracking-tight text-white">You've received a secret</h2>
           <p className="text-zinc-400 text-lg">
             This message will self-destruct. You can only view it once.
             If you refresh the page, it will be gone forever.
           </p>
        </div>

        <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-2xl text-center space-y-6 shadow-xl">
           <button 
             onClick={handleReveal}
             disabled={revealing}
             className="w-full bg-orange-500 hover:bg-orange-600 text-white py-4 rounded-xl font-bold text-lg transition-all shadow-lg shadow-orange-500/20 disabled:opacity-50"
           >
             {revealing ? 'Decrypting...' : 'Reveal Secret Now'}
           </button>
           {status?.expiresAt && (
             <p className="text-sm text-zinc-500 flex items-center justify-center gap-2">
                <Clock className="w-4 h-4" />
                Expires if not viewed by: {new Date(status.expiresAt).toLocaleTimeString()}
             </p>
           )}
        </div>
      </div>
    );
  }

  // Content revealed state
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="max-w-2xl mx-auto space-y-6"
    >
      <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
        {/* Decorative corner warning */}
        <div className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold px-3 py-1 uppercase tracking-wider rounded-bl-lg">
          Destroyed from server
        </div>
        
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
               <Shield className="w-5 h-5 text-emerald-400" />
               Confidential Content
            </h2>
            <button 
              onClick={copyToClipboard}
              className="bg-zinc-800 hover:bg-zinc-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied to clipboard' : 'Copy Content'}
            </button>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-xl overflow-x-auto">
            <pre className="text-emerald-400 font-mono text-sm whitespace-pre-wrap word-break-break-word">
              {content}
            </pre>
          </div>
          
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex gap-3 text-red-200 text-sm">
             <AlertTriangle className="w-5 h-5 shrink-0 text-red-400" />
             <p>
               This secret has been permanently deleted from the server. Once you leave or refresh this page, you will not be able to recover it.
             </p>
          </div>

          <button 
             onClick={handleAcknowledge}
             className="w-full mt-4 bg-white hover:bg-zinc-200 text-black py-4 rounded-xl font-bold transition-all"
          >
             I understand this is copied and can not be shown again
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-black text-zinc-100 font-sans selection:bg-emerald-500/30">
        <header className="border-b border-zinc-900 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
          <div className="max-w-5xl mx-auto px-6 h-16 flex items-center gap-3">
             <Shield className="w-6 h-6 text-emerald-500" />
             <Link to="/" className="font-bold text-lg tracking-tight">WhisperLink</Link>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-6 py-12 md:py-20">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/view/:id" element={<ViewSecret />} />
            <Route path="*" element={
              <div className="text-center py-20 text-zinc-500">
                Page not found
              </div>
            } />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
